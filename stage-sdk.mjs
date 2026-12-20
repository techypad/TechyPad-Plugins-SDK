import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const output = process.argv[2]
if (!output) throw new Error('Usage: node stage-sdk.mjs <new-directory>')
const { version, engines, license, author, homepage, repository, bugs, publishConfig } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)))
const files = ['index.mjs', 'index.d.mts', 'manifest.mjs', 'handler.mjs',
  'simulator/index.mjs', 'simulator/index.d.mts']
mkdirSync(output)
mkdirSync(join(output, 'simulator'))
for (const file of [...files, 'README.md', 'LICENSE'])
  copyFileSync(new URL(file, import.meta.url), join(output, file))
writeFileSync(join(output, 'package.json'), JSON.stringify({
  name: '@techypad/sdk', version, private: true, type: 'module', engines,
  license, author, homepage, repository, bugs, publishConfig, keywords: ['techypad', 'plugin', 'sdk'],
  description: 'TechyPad plugin manifest validation, press types and local simulation',
  types: './index.d.mts', exports: { '.': { types: './index.d.mts', import: './index.mjs' } },
  files
}, null, 2) + '\n')
