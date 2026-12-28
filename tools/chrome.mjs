// Starts a separate, throwaway Chrome (never your own profile) and talks to it over DevTools.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch(flags = []) {
  const dir = mkdtempSync(join(tmpdir(), 'bharo-chrome-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${dir}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps', '--disable-component-extensions-with-background-pages', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--window-size=1280,800', ...flags, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const gone = new Promise((r) => proc.on('exit', r));
  let id = 0, buf = '';
  const waiting = new Map(), listeners = [];
  proc.stdio[4].on('data', (d) => {
    buf += d;
    for (let i; (i = buf.indexOf('\0')) >= 0;) {
      const m = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.no(new Error(`${w.method}: ${m.error.message}`)) : w.ok(m.result); }
      else listeners.forEach((f) => f(m));
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    waiting.set(++id, { ok, no, method });
    setTimeout(() => no(new Error(`${method} got no answer: ${(params.expression || '').slice(0, 90)}`)), 25000).unref();
    proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
  const targets = async () => (await send('Target.getTargets', { filter: [{}] })).targetInfos.filter((t) => t.type !== 'tab');
  const clickIcon = async (id, url) => {
    const tab = (await send('Target.getTargets', { filter: [{ type: 'tab' }] })).targetInfos.find((t) => t.url === url);
    await send('Extensions.triggerAction', { id, targetId: tab.targetId });
  };
  const attach = async (targetId) => {
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (m, p) => send(m, p, sessionId);
    const page = {
      targetId, call, errors: [],
      run: async (expression) => {
        const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      size: (width, height, scale = 1) => call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false }),
      front: () => send('Target.activateTarget', { targetId }),
      shot: async (clip, transparent) => {
        if (transparent) await call('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
        return Buffer.from((await call('Page.captureScreenshot', { format: 'png', ...(clip && { clip: { x: 0, y: 0, scale: 1, ...clip } }) })).data, 'base64');
      },
      go: async (url) => {
        await call('Page.navigate', { url });
        for (let i = 0; i < 100; i++) { await sleep(60); if (await page.run('document.readyState === "complete" && location.href !== "about:blank"').catch(() => false)) return; }
        throw new Error(`Page did not load: ${url}`);
      },
    };
    listeners.push((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') page.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') page.errors.push(`${m.params.entry.text} ${m.params.entry.url || ''}`);
    });
    await call('Runtime.enable');
    await call('Log.enable').catch(() => {});
    return page;
  };
  const open = async (url) => {
    const page = await attach((await send('Target.createTarget', { url: 'about:blank' })).targetId);
    if (url) await page.go(url);
    return page;
  };
  const close = async () => {
    send('Browser.close').catch(() => {});
    await Promise.race([gone, sleep(4000)]);
    proc.kill();
    for (let i = 0; i < 10; i++) { try { rmSync(dir, { recursive: true, force: true }); break; } catch { await sleep(300); } }
  };
  return { send, targets, clickIcon, attach, open, close, load: async (path) => (await send('Extensions.loadUnpacked', { path })).id };
}
