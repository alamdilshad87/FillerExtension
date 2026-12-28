// node tools/build.mjs && node tools/store-images.mjs  →  store/images/*.png
// Real screenshots of the built package with a made-up person, set on the store's required sizes.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { launch, sleep } from './chrome.mjs';
const root = new URL('..', import.meta.url), read = (p) => readFileSync(new URL(p, root));
const raw = {};
const server = createServer((q, r) => {
  const n = q.url.slice(1);
  if (raw[n]) { r.setHeader('content-type', 'image/png'); return r.end(raw[n]); }
  r.setHeader('content-type', n === 'logo.svg' ? 'image/svg+xml' : 'text/html');
  r.end(n === 'logo.svg' ? read('icons/logo.svg') : n === 'blank' ? '<!doctype html><title>x</title>' : read('store/demo-form.html'));
}).listen(0);
await new Promise((r) => server.on('listening', r));
const site = `http://localhost:${server.address().port}`;
setTimeout(() => { console.log('timed out'); process.exit(1); }, 110000).unref();

const c = await launch();
const id = await c.load(new URL('dist/bharo', root).pathname.replace(/^\/(\w:)/, '$1'));
const find = async (p) => { for (let i = 0; i < 200; i++) { const t = (await c.targets()).find((x) => x.url.includes(p)); if (t) return t; await sleep(100); } throw new Error(`no ${p}`); };
const light = (p) => p.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });

const prof = await c.attach((await find('profile/profile.html')).targetId);
await light(prof);
await sleep(500);
await prof.run(`chrome.storage.local.set({ consent: { version: 1 }, profile: ${read('store/demo-profile.json')} })`);
await prof.go(`chrome-extension://${id}/profile/profile.html`);
await prof.size(1180, 760, 2);
await prof.front();
await sleep(2300);
raw['profile.png'] = await prof.shot();

const page = await c.open(`${site}/`);
await page.size(1180, 860, 2);
await page.front();
await c.clickIcon(id, `${site}/`);
const pop = await c.attach((await find('popup/popup.html')).targetId);
await light(pop);
await sleep(700);
await pop.run('document.getElementById("fill").click()');
for (let i = 0; i < 150 && await pop.run('document.getElementById("fill").disabled || !document.querySelector(".tally")'); i++) await sleep(100);
const result = await pop.run('document.getElementById("status").innerHTML');
await sleep(400);
raw['form.png'] = await page.shot();
// A popup window cannot be photographed whole, so the same page is opened in a tab with the result it just showed.
const copy = await c.open(`chrome-extension://${id}/popup/popup.html`);
await light(copy);
await copy.front();
await copy.size(340, 700, 2);
await sleep(500);
await copy.run(`document.getElementById('status').innerHTML = ${JSON.stringify(result)}`);
const height = await copy.run('Math.ceil(document.body.getBoundingClientRect().height)');
await copy.size(340, height, 2);
console.log('popup height', height);
raw['popup-done.png'] = await copy.shot();

const css = `*{box-sizing:border-box;margin:0}body{width:100vw;height:100vh;overflow:hidden;position:relative;background:#f8b9c9;color:#2b2024;font-family:Bahnschrift,sans-serif}
h1{position:absolute;font-size:62px;line-height:1.05;font-weight:600;font-stretch:88%;letter-spacing:-.01em}img{position:absolute;display:block}.win{border:1px solid #cf5f7f}.pen{background:#1b2f9f;color:#fff}.pen .win{border-color:#1b2f9f}`;
const scenes = {
  'screenshot-1': [1280, 800, '', `<h1 style="left:56px;top:50px;white-space:nowrap">Fill job forms in one click</h1><img class="win" src="/form.png" style="left:56px;top:152px;width:1168px">`],
  'screenshot-2': [1280, 800, 'pen', `<h1 style="left:64px;top:240px;width:600px">Different visa and salary answers for India and abroad</h1><img class="win" src="/popup-done.png" style="right:110px;top:50%;transform:translateY(-50%);width:470px">`],
  'screenshot-3': [1280, 800, '', `<h1 style="left:56px;top:50px;white-space:nowrap">See what is filled, and what needs you</h1><img class="win" src="/form.png" style="left:56px;top:-295px;width:1500px;clip-path:inset(447px 0 0 0)">`],
  'screenshot-4': [1280, 800, 'pen', `<h1 style="left:56px;top:50px;white-space:nowrap">Write it once. It stays in your browser.</h1><img class="win" src="/profile.png" style="left:56px;top:152px;width:1168px">`],
  'promo-small-440x280': [440, 280, 'pen', `<img src="/logo.svg" style="left:34px;top:34px;width:92px"><h1 style="left:144px;top:51px;font-size:56px">Bharo</h1><h1 style="left:34px;top:158px;font-size:36px;width:300px">Fill job forms in one click</h1>`],
  'promo-marquee-1400x560': [1400, 560, 'pen', `<img src="/logo.svg" style="left:80px;top:78px;width:120px"><h1 style="left:226px;top:100px;font-size:76px">Bharo</h1><h1 style="left:80px;top:262px;font-size:68px;width:560px">Fill job forms in one click</h1><img class="win" src="/form.png" style="left:720px;top:70px;width:960px">`],
};
mkdirSync(new URL('store/images/', root), { recursive: true });
const art = await c.open(`${site}/blank`);
await art.front();
for (const [name, [w, h, cls, html]] of Object.entries(scenes)) {
  await art.size(w, h);
  await art.run(`document.head.innerHTML = ${JSON.stringify(`<style>${css}</style>`)}; document.body.className = '${cls}'; document.body.innerHTML = ${JSON.stringify(html)}; Promise.all([...document.images].map((i) => i.decode()))`);
  await sleep(120);
  writeFileSync(new URL(`store/images/${name}.png`, root), await art.shot());
}
await c.close();
console.log('6 images in store/images');
process.exit(0);
