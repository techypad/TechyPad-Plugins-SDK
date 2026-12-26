import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { zipSync } from 'fflate'
import { optimizeIcon, previewIcons } from './icon-images.mjs'

const stem = /^[a-z][a-z0-9_-]{0,63}$/
const limit = 15 * 1024 * 1024
function check(m) {
  if (!m || typeof m.id !== 'string' || m.id.length > 128 ||
      !/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*){2,}$/.test(m.id) ||
      typeof m.version !== 'string' || !/^(0|[1-9]\d{0,5})(\.(0|[1-9]\d{0,5})){2}$/.test(m.version) ||
      ![m.name, m.author].every(x => typeof x === 'string' && x.trim() && x.length <= 80 && !/[\x00-\x1f<>]/.test(x)) ||
      !['black', 'transparent'].includes(m.background) || !m.states || typeof m.states !== 'object' ||
      Array.isArray(m.states) || Object.keys(m).length !== 6)
    throw new Error('Check id, version, name, author, background and states in manifest.json')
}

function read(path, max) {
  const stat = lstatSync(path)
  if (!stat.isFile() || !stat.size || stat.size > max) throw new Error('Invalid file or size: ' + path)
  return readFileSync(path)
}

function save(path, bytes) {
  writeFileSync(path, bytes, { flag: 'wx' })
}

export async function iconCommand([action, ...args], wizard) {
  const string = { type: 'string' }
  const { values, positionals } = parseArgs({ args, allowPositionals: true,
    options: action === 'create' ? { yes: { type: 'boolean' }, name: string, id: string, author: string, background: string } :
      action === 'pack' ? { zip: { type: 'boolean' } } : {} })
  if (positionals.length > 1) throw new Error('Expected one icon pack folder')
  if (action === 'create') return wizard(values.yes, async ask => {
    console.log('TechyPad icon pack wizard')
    const folder = positionals[0] ?? await ask('Project folder', 'midnight')
    const m = {
      name: values.name ?? await ask('Pack name', 'Midnight'),
      author: values.author ?? await ask('Author', 'Example'),
      id: values.id ?? await ask('Permanent pack ID', 'com.example.midnight'),
      version: '1.0.0',
      background: values.background ?? await ask('Background (black or transparent)', 'black'),
      states: { sound: ['mute.png', 'unmute.png'] }
    }
    const paired = (await ask('Use two-state icons (yes/no)', 'yes')).toLowerCase()
    if (!['yes', 'no'].includes(paired)) throw new Error('Expected yes or no')
    if (paired === 'no') m.states = {}
    check(m)
    mkdirSync(folder)
    mkdirSync(join(folder, 'icons'))
    save(join(folder, 'manifest.json'), JSON.stringify(m, null, 2) + '\n')
    for (const [name, path] of [['mute', 'M16 9l6 6m0-6-6 6'], ['unmute', 'M16 9q3 3 0 6 M19 6q6 6 0 12']]) {
      save(join(folder, 'icons', name + '.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="white" stroke-width="1.6" d="M2 9h5l6-5v16l-6-5H2z ' + path + '"/></svg>\n')
    }
    console.log('Created', folder, 'with example sound icons. Run techypad icon preview in the folder.')
  })
  if (!['validate', 'preview', 'optimize', 'pack'].includes(action))
    throw new Error('Use techypad icon create|validate|preview|optimize|pack [folder]')
  const folder = positionals[0] ?? '.'
  const m = JSON.parse(read(join(folder, 'manifest.json'), 65536))
  check(m)
  const dir = join(folder, 'icons')
  if (!lstatSync(dir).isDirectory()) throw new Error('Expected an icons directory')
  const names = readdirSync(dir).sort()
  if (!names.length || names.length > 200) throw new Error('Expected 1-200 icons')
  const icons = new Map()
  let size = 0
  for (const file of names) {
    const key = file.slice(0, file.lastIndexOf('.'))
    if (!stem.test(key) || !/\.(png|jpe?g|svg)$/i.test(file) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(key))
      throw new Error('Invalid icon filename: ' + file)
    const name = key + '.png'
    if (icons.has(name)) throw new Error('Duplicate icon: ' + name)
    const data = await optimizeIcon(read(join(dir, file), 4194304), m.background)
    size += data.length
    if (size > limit) throw new Error('Icon pack exceeds 15 MiB')
    icons.set(name, data)
  }
  for (const [key, pair] of Object.entries(m.states)) {
    if (!stem.test(key) || !Array.isArray(pair) || pair.length !== 2 ||
        pair[0] === pair[1] || !pair.every(name => icons.has(name)))
      throw new Error('Expected two distinct output PNG names for state ' + key)
  }
  const manifest = Buffer.from(JSON.stringify(m) + '\n')
  if (manifest.length > 65536) throw new Error('Manifest exceeds 64 KiB')
  const files = { 'manifest.json': manifest }
  for (const [name, data] of icons) files['icons/' + name] = data
  const bytes = zipSync(files, { level: 0, mtime: new Date(2000, 0, 1) })
  if (bytes.length > limit) throw new Error('Icon pack exceeds 15 MiB')
  if (action === 'validate') return console.log('Valid pack:', icons.size, 'icons')
  if (action === 'pack') {
    const path = join(folder, m.id + '-' + m.version + (values.zip ? '.zip' : '.techypadiconpack'))
    save(path, bytes)
    return console.log('Unsigned pack', path, 'SHA-256', createHash('sha256').update(bytes).digest('hex'))
  }
  const output = join(folder, action === 'preview' ? 'previews' : 'optimized')
  mkdirSync(output)
  if (action === 'preview') {
    for (const target of ['desktop', 'device'])
      save(join(output, target + '.png'), await previewIcons([...icons.values()].slice(0, 9), target))
  } else {
    mkdirSync(join(output, 'icons'))
    for (const [name, data] of Object.entries(files)) save(join(output, name), data)
  }
  console.log('Saved', output)
}
