import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import {validateManifest} from './manifest.mjs'

test('preview rejects unsafe identifiers, mixed formats and undeclared capabilities', () => {
  const action = {id: 'count', name: 'Count'}
  const valid = {schemaVersion: 2, id: 'com.example.counter', version: '1.0.0',
    name: 'Counter', entry: 'index.js', permissions: [], actions: [action]}
  validateManifest(valid)
  for (const patch of [{schemaVersion: 1}, {id: '../out'}, {version: '1.00.1'},
    {entry: '../index.js'}, {type: 'native'}, {permissions: ['shell']},
    {actions: [action, action]}, {actions: []}, {actions: [null]}])
    assert.throws(() => validateManifest({...valid, ...patch}))
})

test('standalone SDK exposes the typed preview API without the CLI', async t => {
  const root = mkdtempSync(join(tmpdir(), 'techypad-sdk-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const stage = fileURLToPath(new URL('./stage-sdk.mjs', import.meta.url))
  const dest = join(root, 'sdk')
  execFileSync(process.execPath, [stage, dest])
  assert.throws(() => execFileSync(process.execPath, [stage, dest], { stdio: 'ignore' }))
  const pkg = JSON.parse(readFileSync(join(dest, 'package.json')))
  assert.equal(pkg.name, '@techypad/sdk')
  const cli = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)))
  for (const item of [cli, pkg]) {
    assert.equal(item.private, true)
    assert.equal(item.license, 'MIT')
    assert.deepEqual(item.publishConfig, { access: 'public', tag: 'beta' })
    assert.equal(item.repository.url, 'git+https://github.com/techypad/TechyPad-Plugins-SDK.git')
  }
  assert.deepEqual(readFileSync(join(dest, 'LICENSE')), readFileSync(new URL('./LICENSE', import.meta.url)))
  for (const file of pkg.files) assert.ok(existsSync(join(dest, file)))
  const api = await import(pathToFileURL(join(dest, pkg.exports['.'].import)).href)
  api.validateManifest(JSON.parse(readFileSync(new URL('./example/manifest.json', import.meta.url))))
  assert.throws(() => api.validateManifest({}))
  assert.equal(typeof api.simulate, 'function')
})
