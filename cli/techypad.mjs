#!/usr/bin/env node
import { mkdirSync, lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { validateManifest } from '../manifest.mjs'
import { archive } from './archive.mjs'

async function wizard(yes, configure) {
  const rl = yes ? null : createInterface({ input: process.stdin, output: process.stdout })
  const lines = rl?.[Symbol.asyncIterator]()
  async function ask(label, fallback) {
    if (!rl) return fallback
    process.stdout.write(label + ' [' + fallback + '] ')
    const { value, done } = await lines.next()
    if (done) throw new Error('Creation cancelled. Use --yes to accept defaults.')
    return value.trim() || fallback
  }
  try {
    return await configure(ask)
  } finally {
    rl?.close()
  }
}

async function create(folder, options) {
  console.log('TechyPad plugin wizard')
  return wizard(options.yes, async ask => {
    folder ??= await ask('Project folder', 'counter')
    const name = options.name ?? await ask('Plugin name', 'Counter')
    const id = options.id ?? await ask('Permanent plugin ID', 'com.example.counter')
    const manifest = { schemaVersion: 2, id, version: '1.0.0', name, entry: 'index.js',
      permissions: [], actions: [{ id: 'count', name: 'Count' }] }
    validateManifest(manifest)
    mkdirSync(folder)
    const write = (file, contents) => writeFileSync(join(folder, file), contents, { flag: 'wx' })
    write('manifest.json', JSON.stringify(manifest, null, 2) + '\n')
    write('package.json', '{"private":true,"type":"module"}\n')
    write('index.js', readFileSync(new URL('../example/index.js', import.meta.url)))
    console.log('Created', resolve(folder))
    console.log('In this folder, run techypad validate, then techypad dev for the local simulator.')
    console.log('In TechyPad, open Settings > Developer, enable Developer Mode and choose Link project.')
  })
}

function check(folder) {
  function read(file) {
    const path = join(folder, file)
    const stat = lstatSync(path)
    if (!stat.isFile() || !stat.size || stat.size > 1024 * 1024)
      throw new Error('Expected a nonempty regular file up to 1 MiB: ' + file)
    return readFileSync(path)
  }
  const metadata = read('manifest.json')
  const manifest = JSON.parse(metadata)
  validateManifest(manifest)
  if (manifest.entry !== 'index.js') throw new Error('Only index.js is supported')
  const code = read('index.js')
  const result = spawnSync(process.execPath, ['--check', '--input-type=module'], {
    input: code, encoding: 'utf8', timeout: 5000, windowsHide: true
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || 'JavaScript syntax check failed')
  return { manifest, files: { 'manifest.json': metadata, 'index.js': code } }
}

const help = `TechyPad plugin CLI

  techypad create [folder] [--name NAME] [--id ID] [--yes]
  techypad validate [folder]
  techypad dev [folder]
  techypad pack [folder] [--zip]
  techypad icon create [folder] [--name NAME --author AUTHOR --id ID --background black|transparent --yes]
  techypad icon validate|preview|optimize [folder]
  techypad icon pack [folder] [--zip]

Run create for the guided wizard. Use --yes for unattended setup.
Use dev only with trusted local code. Pack creates an unsigned file offline.`

async function run() {
  const [command, ...args] = process.argv.slice(2)
  if (!command || ['help', '--help', '-h'].includes(command) || args.includes('--help') || args.includes('-h'))
    return console.log(help)
  if (command === '--version' || command === '-v')
    return console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version)
  if (command === 'icon') {
    const { iconCommand } = await import('./icons.mjs')
    return iconCommand(args, wizard)
  }
  const { values, positionals } = parseArgs({ args, allowPositionals: true,
    options: command === 'create' ? { name: { type: 'string' }, id: { type: 'string' }, yes: { type: 'boolean' } } :
      command === 'pack' ? { zip: { type: 'boolean' } } : {} })
  if (positionals.length > 1) throw new Error('Expected one project directory')
  if (command === 'create') return create(positionals[0], values)
  const folder = resolve(positionals[0] ?? '.')
  if (command === 'dev') {
    const { simulate } = await import('../simulator/index.mjs')
    return simulate(folder, { watch: true })
  }
  if (command === 'validate' || command === 'pack') {
    const { manifest, files } = check(folder)
    if (command === 'validate') return console.log('Manifest and JavaScript syntax valid')
    const output = join(folder, manifest.id + '-' + manifest.version + (values.zip ? '.zip' : '.techypadplugin'))
    const data = archive(files)
    writeFileSync(output, data, { flag: 'wx' })
    console.log('Unsigned local package', output)
    console.log('SHA-256', createHash('sha256').update(data).digest('hex'))
    return
  }
  throw new Error(help)
}

run().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
