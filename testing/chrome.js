// Starts the app and a Chrome for one test file, and always lets that file exit.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export async function open() {
  const server = spawn(process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
  const [line] = await once(server.stdout, 'data');
  // launchServer, unlike launch, gives the browser's process, so it can be killed if it will not close.
  const host = await chromium.launchServer({ channel: 'chrome' });
  const browser = await chromium.connect(host.wsEndpoint());
  return { server, host, browser, url: String(line).match(/http\S+/)[0] };
}

/** Chrome can hang while closing next to other browsers. Ask politely, then kill. Test results are already in. */
export async function close(app) {
  if (!app) return;
  const within = (promise, ms) => {
    let timer;
    return Promise.race([
      promise.then(() => true, () => false),
      new Promise((resolve) => { timer = setTimeout(resolve, ms, false); }),
    ]).finally(() => clearTimeout(timer));
  };
  await within(app.browser.close(), 2_000);
  if (!await within(app.host.close(), 3_000)) {
    const chrome = app.host.process();
    chrome.kill('SIGKILL');
    for (const stream of chrome.stdio ?? []) stream?.destroy();
    chrome.unref();
  }
  app.server.kill('SIGKILL');
  app.server.stdout.destroy();
  app.server.unref();
}
