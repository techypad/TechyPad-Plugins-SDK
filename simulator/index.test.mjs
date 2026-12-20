import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { startHost } from '../handler.mjs';
import { simulate } from './index.mjs';

test('a relative host cannot run from a plugin directory', () => {
  const previous = process.env.TECHYPAD_JS_HOST;
  try {
    process.env.TECHYPAD_JS_HOST = './TechyPadJsHost.exe';
    assert.throws(startHost, /absolute path/);
  } finally {
    if (previous === undefined) delete process.env.TECHYPAD_JS_HOST;
    else process.env.TECHYPAD_JS_HOST = previous;
  }
});

test('only explicit valid presses execute the selected action and keep module state', { skip: !process.env.TECHYPAD_JS_HOST && 'Set TECHYPAD_JS_HOST for integration' }, async t => {
  const folder = await mkdtemp(join(tmpdir(), 'techypad-simulator-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const manifest = {
    schemaVersion: 2, id: 'com.example.counter', name: 'Counter', version: '1.0.0',
    entry: 'index.js', permissions: [], actions: [{ id: 'count', name: 'Count' }]
  };
  await writeFile(join(folder, 'manifest.json'), JSON.stringify(manifest));
  await writeFile(join(folder, 'package.json'), '{"type":"module"}');
  await writeFile(join(folder, 'index.js'), `
    let presses = 0;
    export function onPress(context) {
      context.setTitle(context.actionId.toUpperCase() + (++presses * 2));
    }`);
  const output = [];
  await simulate(folder, {
    watch: true, input: Readable.from(['press\npress missing\npress count\nquit\npress\n']),
    log: (...args) => output.push(args.join(' '))
  });
  assert.deepEqual(output.slice(3), ['count COUNT2', 'Simulation failed Unknown action', 'count COUNT4']);
  const edits = new Readable({ read() {} });
  const titles = [];
  edits.push('press\n');
  await simulate(folder, {
    watch: true, input: edits,
    log: (id, title) => {
      if (id === 'Simulation failed') return edits.push(null);
      if (id !== 'count') return;
      titles.push(title);
      if (titles.length === 3) return edits.push(null);
      if (titles.length === 2) manifest.name = 'New name';
      writeFileSync(join(folder, 'manifest.json'), JSON.stringify(manifest));
      edits.push('press\n');
    }
  });
  assert.deepEqual(titles, ['COUNT2', 'COUNT4', 'COUNT2']);
  await writeFile(join(folder, 'manifest.json'), JSON.stringify({ ...manifest, entry: '../index.js' }));
  await assert.rejects(simulate(folder));
});

const integration = { skip: !process.env.TECHYPAD_JS_HOST && 'Set TECHYPAD_JS_HOST for integration' };

test('worker exposes no Node, browser network or Qt bridges', integration, async t => {
  const host = startHost();
  t.after(host.close);
  await host.request({source: `
    export function onPress(context) {
      const blocked = [typeof process, typeof require, typeof Qt, typeof fetch,
        typeof XMLHttpRequest, typeof WebSocket, typeof console, typeof print];
      context.setTitle(blocked.every(v => v === 'undefined') ? 'isolated' : 'exposed');
    }`});
  assert.equal(await host.request({actionId:'count'}), 'isolated');
  await assert.rejects(host.request({actionId:'../invalid'}), /Invalid actionId/);
});

test('a stuck plugin is killed and a fresh host can still run', integration, async t => {
  const stuck = startHost();
  t.after(stuck.close);
  await assert.rejects(stuck.request({source:'while(true) {} export function onPress(c) {}'}), /timed out/);
  const fresh = startHost();
  t.after(fresh.close);
  await fresh.request({source:'export function onPress(c) { c.setTitle("Recovered") }'});
  assert.equal(await fresh.request({actionId:'test'}), 'Recovered');
});
