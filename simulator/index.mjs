import { lstat, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { startHost } from '../handler.mjs';
import { validateManifest } from '../manifest.mjs';


export async function simulate(folder, { watch = false, input = process.stdin, log = console.log } = {}) {
  const root = resolve(folder);
  async function project() {
    const file = join(root, 'manifest.json');
    if (!(await lstat(file)).isFile() || (await lstat(file)).size > 1048576) throw new Error('Expected a regular manifest.json');
    const manifest = JSON.parse(await readFile(file, 'utf8'));
    validateManifest(manifest);
    if (manifest.entry !== 'index.js' || !(await lstat(join(root, 'index.js'))).isFile())
      throw new Error('Expected a regular index.js');
    return manifest;
  }

  const initial = await project();
  log('Local preview. JavaScript runs in TechyPadJsHost.');
  log(initial.id, 'Actions', initial.actions.map(a => a.id).join(', '));
  log('Type press [action-id] or quit.');
  let host, previous, previousManifest;
  function reset() {
    host?.close();
    host = undefined;
  }
  const lines = createInterface({ input });
  try {
    for await (const line of lines) {
      const [command, id, extra] = line.trim().split(/\s+/);
      if (command === 'quit') break;
      if (command !== 'press' || extra) {
        log('Type press [action-id] or quit.');
        continue;
      }
      try {
        const manifest = await project();
        if (initial.id !== manifest.id) throw new Error('Project ID changed. Restart dev.');
        const actionId = id ?? manifest.actions[0].id;
        if (!manifest.actions.some(a => a.id === actionId)) {
          log('Simulation failed', 'Unknown action');
          continue;
        }
        const entry = join(root, 'index.js');
        if ((await lstat(entry)).size > 1048576) throw new Error('Handler exceeds 1 MiB');
        const source = await readFile(entry, 'utf8');
        // Directory notifications can arrive late on macOS. Compare the files already read for this press.
        const metadata = watch && JSON.stringify(manifest);
        if (!host || previous !== source || previousManifest !== metadata) {
          if (watch && host) log('Project changed. Reloading.');
          reset();
          host = startHost();
          await host.request({ source });
          previous = source;
          previousManifest = metadata;
        }
        log(actionId, await host.request({ actionId }));
      } catch (error) {
        reset();
        log('Simulation failed', error.message);
      }
    }
  } finally {
    reset();
    lines.close();
  }
}
