# TechyPad JavaScript SDK

Build a key that counts presses, try it without hardware and package it locally.
This preview uses schema 2. Existing native and script plugins keep their original format. See the [legacy guide](https://github.com/techypad/TechyPad-Plugins-SDK/blob/main/LEGACY.md).

## Get the preview

The CLI creates and packages projects. The optional SDK provides validation,
simulation and TypeScript declarations. Both use Node.js 22 or newer. Use Node.js
24 to reproduce the checks below.

From the root of the [SDK repository](https://github.com/techypad/TechyPad-Plugins-SDK),
build both local archives without publishing. Start with a fresh checkout.

~~~sh
npm ci --ignore-scripts
npm test
node stage-sdk.mjs .sdk-preview
npm pack --offline --ignore-scripts
npm pack ./.sdk-preview --offline --ignore-scripts
~~~

The simulator tests skip when the desktop helper is unavailable. Copy the two
archives into a new directory and use the commands below. For plugin commands only, install the published 0.1.0 packages with
`npm install --save-dev @techypad/cli@beta @techypad/sdk@beta`.

## Create your first plugin

Use Node.js 24 and the two local preview archives in an empty directory.
The first install needs npm access for image dependencies. The CLI works without the optional SDK library.

~~~sh
npm install --ignore-scripts --no-audit --no-fund ./techypad-cli-0.2.0-beta.0.tgz ./techypad-sdk-0.2.0-beta.0.tgz
npx --offline techypad create
~~~

Accept the defaults for a project named `counter`. For a script or AI assistant,
use this command instead of the wizard. Choose a new directory for each project.

~~~sh
npx --offline techypad create counter --yes --name Counter --id com.example.counter
npx --offline techypad validate counter
~~~

## Try a press

Set `TECHYPAD_JS_HOST` to the absolute path of the trusted TechyPadJsHost
executable from your desktop build. Windows uses TechyPadJsHost.exe.
Only the simulator needs this variable.

~~~sh
npx --offline techypad dev counter
~~~

Enter `press count` twice. Expect `count1 (odd)` then `count2 (even)`.
Edit `counter/index.js`, save and press again to reload. Enter `quit` to exit.
If you change the plugin ID, restart the simulator.

To try a different label, replace the contents of `index.js` with this handler.

~~~js
export function onPress(context) {
  context.setTitle("Hello " + context.actionId)
}
~~~

The handler receives the selected action ID and sets the key title.
Keep it self-contained. The host provides no Node.js modules or browser APIs.
Runtime state resets on reload.

## Link the desktop app

1. Enable Developer Mode under **Settings > Developer**. Only run projects you trust.
   The preview does not provide a complete operating system sandbox.
2. Choose **Link project** and select the counter folder. Authorize one project per session.
3. In a spare profile, assign **Plugins > [Dev] Counter > Count** to a single press.
   Save and press the key. With the edited handler the desktop title becomes **Hello count**.
4. Unlink and disable Developer Mode when finished. The source stays on disk.
   Existing assignments need the project linked again after exit.

## Manifest reference

~~~json
{
  "schemaVersion": 2,
  "id": "com.example.counter",
  "version": "1.0.0",
  "name": "Counter",
  "entry": "index.js",
  "permissions": [],
  "actions": [
    {
      "id": "count",
      "name": "Count"
    }
  ]
}
~~~

Use exactly these fields. Keep the permanent plugin ID stable and choose your own
lowercase reverse-domain name with at least three parts. Use numeric major.minor.patch
versions. Each of the 1–100 actions needs a unique ID starting with a lowercase
letter followed by lowercase letters, digits, underscores or hyphens (64 characters
maximum). Names must be nonblank and at most 80 characters. Leave permissions empty.

## Use the library in development tools

Run this from a separate Node.js module alongside the counter directory.
Keep SDK imports outside the plugin handler.

~~~js
import { readFileSync } from 'node:fs'
import { validateManifest, simulate } from '@techypad/sdk'

const manifest = JSON.parse(readFileSync('counter/manifest.json', 'utf8'))
validateManifest(manifest)
await simulate('counter', { watch: true })
~~~

Validation throws for an invalid manifest. TypeScript consumers can use
`PluginManifest`, `PluginAction`, `PressContext` and `PressHandler`.

## Package a version

~~~sh
npx --offline techypad validate counter
npx --offline techypad pack counter
npx --offline techypad pack counter --zip
~~~

Validation checks the manifest and JavaScript syntax without running the handler.
Test behavior separately. Both archives contain only `manifest.json` and `index.js`.
The default output is `counter/com.example.counter-1.0.0.techypadplugin`.
Use the ZIP variant for a review form that accepts ZIP files. The CLI refuses to
overwrite files. Increment the version before packaging a changed release.

The printed SHA-256 identifies the archive. Both files are unsigned.
Use Developer Mode for testing. Packaging never uploads, signs or publishes a plugin.

## Icon packs (source preview)

These commands require the local CLI preview. The published 0.1.0 CLI only
supports plugins. From a checkout of the preview, use Node.js 24 and run
`npm ci --ignore-scripts` in the directory containing the CLI package.json.

~~~sh
node cli/techypad.mjs icon create midnight --yes --author "Studio" --id com.example.midnight
node cli/techypad.mjs icon validate midnight
node cli/techypad.mjs icon preview midnight
node cli/techypad.mjs icon optimize midnight
node cli/techypad.mjs icon pack midnight
node cli/techypad.mjs icon pack midnight --zip
~~~

Run `node cli/techypad.mjs icon create` for prompts. Choose a permanent ID
you own. The example has two white outline icons. Replace the files in
`icons/` with 1-200 PNG, JPEG or simple SVG images. Use unique lowercase
stems starting with a letter, followed by letters, digits, - or _ (64 characters
total). Avoid reserved Windows names. Maximum 4 MiB and 16 megapixels per
image. SVG is limited to 256 KiB of simple ASCII geometry without scripts,
references, styles or transforms.

Set `background` to `black` or `transparent` in manifest.json. Name state
pairs using the converted filenames, for example
`"states": {"sound": ["mute.png", "unmute.png"]}`. For static icons use
`"states": {}`. Pairs describe two images. Existing apps may require manual
assignment of each state.

- Preview renders the first nine icons in filename order as approximate
  desktop and device sheets in `previews/`.
- Optimize centers images on 256 x 256 PNG canvases in `optimized/`.
- Pack converts directly from source and writes an unsigned
  `.techypadiconpack` archive up to 15 MiB with its SHA-256 printed separately.
  Use --zip for marketplace submission. Both formats contain the same manifest and optimized icons. Each version component has at most six digits.

Source files stay intact. Move existing output folders before regenerating.
Increment the manifest version before packing a changed release. No account,
upload, signing key or connected device is required.
