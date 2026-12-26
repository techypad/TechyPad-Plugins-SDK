import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { unzipSync } from 'fflate'

test('icon wizard, validation, previews, optimized output and archive agree', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'tp-icons-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (...args) => execFileSync(process.execPath,
    [join(import.meta.dirname, 'techypad.mjs'), 'icon', ...args], { cwd, stdio: 'pipe', input: '' })
  const folder = join(cwd, 'demo')
  const read = name => readFileSync(join(folder, name))
  run('create', 'demo', '--yes', '--author', 'Demo')
  assert.throws(() => run('create', 'demo', '--yes'))
  for (const cmd of ['validate', 'preview', 'optimize', 'pack']) run(cmd, 'demo')
  for (const target of ['desktop', 'device']) assert.ok(read('previews/' + target + '.png').length)
  const files = unzipSync(read('com.example.midnight-1.0.0.techypadiconpack'))
  assert.deepEqual(Object.keys(files), ['manifest.json', 'icons/mute.png', 'icons/unmute.png'])
  for (const [name, data] of Object.entries(files))
    assert.deepEqual(Buffer.from(data), read('optimized/' + name))
  const m = JSON.parse(read('manifest.json'))
  assert.equal(m.author, 'Demo')
  assert.throws(() => run('pack', 'demo'))
  run('pack', 'demo', '--zip')
  assert.deepEqual(read('com.example.midnight-1.0.0.zip'), read('com.example.midnight-1.0.0.techypadiconpack'))
  writeFileSync(join(folder, 'manifest.json'), JSON.stringify({...m, version:'1.0.1000000'}))
  assert.throws(() => run('validate', 'demo'), /Check id/)
  m.states.sound[1] = 'missing.png'
  writeFileSync(join(folder, 'manifest.json'), JSON.stringify(m))
  assert.throws(() => run('validate', 'demo'), /distinct output PNG/)
  writeFileSync(join(folder, 'icons/mute.png'), read('optimized/icons/mute.png'))
  assert.throws(() => run('pack', 'demo'), /Duplicate icon/)
})
