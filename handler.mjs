import { spawn } from 'node:child_process';
import { dirname, isAbsolute } from 'node:path';
import { createInterface } from 'node:readline';

export function startHost() {
  const executable = process.env.TECHYPAD_JS_HOST;
  if (!executable || !isAbsolute(executable))
    throw new Error('Set TECHYPAD_JS_HOST to the absolute path of the built TechyPadJsHost executable');
  const env = { QV4_FORCE_INTERPRETER: '1' };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const child = spawn(executable, [], {
    cwd: dirname(executable), env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
  });
  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let failure;
  function close() {
    child.kill();
  }
  function fail(error) {
    failure ??= error;
    close();
  }
  child.on('error', fail);
  child.stdin.on('error', fail);

  async function request(message) {
    const timer = setTimeout(() => fail(new Error('JavaScript host timed out')), 3000);
    try {
      child.stdin.write(JSON.stringify(message) + '\n');
      const { value, done } = await replies.next();
      if (failure) throw failure;
      if (done) throw new Error('JavaScript host stopped');
      const reply = JSON.parse(value);
      if (typeof reply.error === 'string') throw new Error(reply.error);
      if ('source' in message ? reply.ok !== true : typeof reply.title !== 'string')
        throw new Error('Invalid JavaScript host response');
      return reply.title;
    } finally {
      clearTimeout(timer);
    }
  }
  return { request, close };
}
