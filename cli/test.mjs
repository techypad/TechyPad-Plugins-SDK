import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('create, validate, pack an allowlisted project without executing it', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'techypad-cli-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  const file = name => join(cwd, 'project', name)
  function run(command, expected, ...args) {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'techypad.mjs'), command, 'project', ...args],
      { cwd, encoding: 'utf8' })
    assert.equal(result.status, expected, result.stderr)
    return result.stdout
  }
  run('create', 1, '--yes', '--id', '../unsafe')
  run('create', 0, '--yes')
  run('create', 1, '--yes')
  writeFileSync(file('private.pem'), 'never include me')
  writeFileSync(file('index.js'), 'throw new Error("never run"); export function onPress() {}')

  run('validate', 0)
  assert.match(run('pack', 0), /SHA-256 [0-9a-f]{64}/)
  run('pack', 1)
  const zip = readFileSync(file('com.example.counter-1.0.0.techypadplugin'))
  run('pack', 0, '--zip')
  assert.deepEqual(readFileSync(file('com.example.counter-1.0.0.zip')), zip)
  run('pack', 1, '--zip')
  assert.equal(zip.readUInt16LE(zip.length - 12), 2)
  assert.ok(!zip.includes('never include me'))
  for (const name of ['manifest.json', 'index.js']) assert.ok(zip.includes(readFileSync(file(name))))
  writeFileSync(file('index.js'), 'function invalid(')
  run('validate', 1)
  run('pack', 1)
})

test('CLI help, version, cancelled and completed wizard', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'techypad-wizard-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  function run(command, input = '', expected = 0) {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'techypad.mjs'), command],
      { cwd, input, encoding: 'utf8', timeout: 5000 })
    assert.equal(result.status, expected, result.stderr)
    return result.stdout
  }
  assert.match(run('--help'), /techypad create/)
  assert.equal(run('--version').trim(), JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version)
  run('create', 'counter demo\n', 1)
  assert.match(run('create', 'counter demo\nMy Counter\norg.example.counter\n'), /Link project/)
  const manifest = JSON.parse(readFileSync(join(cwd, 'counter demo', 'manifest.json')))
  assert.equal(manifest.id, 'org.example.counter')
  assert.equal(manifest.name, 'My Counter')
})
