// node tools/build.mjs && node tests/e2e.mjs
// Loads the built package into a throwaway Chrome, clicks the real toolbar icon, and checks what a new user would go through.
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { launch, sleep } from '../tools/chrome.mjs';

const root = new URL('..', import.meta.url);
const demo = JSON.parse(readFileSync(new URL('store/demo-profile.json', root)));
const form = readFileSync(new URL('store/demo-form.html', root), 'utf8');
const server = createServer((q, r) => {
  r.setHeader('content-type', 'text/html');
  r.end(q.url === '/embedded' ? `<title>Careers</title><h1>Careers</h1><iframe src="https://jobs.example.test/form" width="800" height="600"></iframe>` : form);
}).listen(0);
await new Promise((r) => server.on('listening', r));
const site = `http://localhost:${server.address().port}`;

let failed = 0;
const check = (name, ok, got) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok ? '' : `  got: ${JSON.stringify(got)}`}`); if (!ok) failed++; };
const until = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) { const v = await f(); if (v) return v; } return null; };

mkdirSync(new URL('dist/shots', root), { recursive: true });
const save = (name, png) => writeFileSync(new URL(`dist/shots/${name}.png`, root), png);
const c = await launch();
const guard = setTimeout(() => { console.log('FAIL  timed out'); process.exit(1); }, 110000);
const id = await c.load(new URL('dist/bharo', root).pathname.replace(/^\/(\w:)/, '$1'));
const at = (p) => `chrome-extension://${id}/${p}`;
const findPage = (p) => until(async () => (await c.targets()).find((t) => t.url.startsWith(at(p))));

// 1. First run
const first = await findPage('profile/profile.html');
check('the profile page opens by itself after installing', !!first);
const prof = await c.attach(first.targetId);
await prof.size(1280, 800);
check('it explains the data use and asks first', await until(() => prof.run('!!document.querySelector("#welcome[open]")')));
save('welcome', await prof.shot());
const blank = await prof.run('chrome.storage.local.get("profile").then((r) => r.profile)');
check('nothing sensitive is assumed', !blank.personal.nationality && Object.values(blank.eeo).every((v) => v === '') && Object.values(blank.presets.india).every((v) => v === ''), blank.eeo);
check('before agreeing, filling is refused', /profile first/.test((await prof.run('chrome.runtime.sendMessage({cmd:"fill",tabId:1})')).error));
await prof.run('document.getElementById("agree").click()');
await sleep(300);
await prof.run(`(() => { const e = document.querySelector('[data-path="personal.firstName"]'); e.value = 'Typed'; e.dispatchEvent(new Event('input')); })()`);
check('typing saves by itself', await until(() => prof.run('chrome.storage.local.get("profile").then((r) => r.profile.personal.firstName === "Typed")')));

// 2. A change from outside shows up on the open profile page
await prof.run(`chrome.storage.local.set({ profile: ${JSON.stringify(demo)} })`);
const sync = async (expr) => until(() => prof.run(expr), 3000);
check('own writes keep the page as it is', await prof.run('document.querySelector(`[data-path="personal.firstName"]`) != null'));
const other = await c.open(at('ai/panel.html'));
await other.run('chrome.storage.local.get("profile").then(({profile}) => { profile.activePreset = "abroad"; profile.personal.lastName = "Outside"; return chrome.storage.local.set({ profile }); })');
check('the open profile page picks up outside changes', await sync('document.querySelector(`[data-path="personal.lastName"]`).value === "Outside"'));
await other.run(`chrome.storage.local.set({ profile: ${JSON.stringify(demo)} })`);
await sleep(300);
await prof.front();
save('profile', await prof.shot());

// 3. Lists: reorder, remove, undo
const jobs = () => prof.run("[...document.querySelectorAll('#work .item')].map((x) => x.querySelector('input').value).join()");
const press = (n, text) => prof.run(`[...document.querySelectorAll('#work .item')][${n}].querySelectorAll('button').forEach((b) => b.textContent === '${text}' && b.click())`);
await prof.run(`document.querySelector('[data-list="work"]').click(); (() => { const e = document.activeElement; e.value = 'Second'; e.dispatchEvent(new Event('input')); })()`);
check('a new job is added and ready to type in', (await jobs()) === 'Example Software,Second', await jobs());
await press(1, 'Move up');
check('move up changes the order', (await jobs()) === 'Second,Example Software', await jobs());
await press(0, 'Remove');
const gone = await jobs();
await prof.run("document.querySelector('#saved button').click()");
check('remove can be undone', gone === 'Example Software' && (await jobs()) === 'Second,Example Software', [gone, await jobs()]);
await press(0, 'Remove');
await sleep(600);
check('a filled section shows a full bubble', await prof.run("[...document.querySelectorAll('#nav a')].find((a) => a.textContent === 'Personal').querySelector('.bubble').classList.contains('full')"));

// 4. Click the icon on a real page, then Fill
async function popupOn(url) {
  const page = await c.open(url);
  await page.size(1280, 800);
  await c.send('Target.activateTarget', { targetId: page.targetId });
  await c.clickIcon(id, url);
  const t = await findPage('popup/popup.html');
  const pop = await c.attach(t.targetId);
  await until(() => pop.run('!document.getElementById("ready").hidden'));
  return { page, pop, shut: () => c.send('Target.closeTarget', { targetId: t.targetId }).catch(() => {}) };
}
const a = await popupOn(`${site}/`);
save('popup', await a.pop.shot());
await a.pop.run('document.getElementById("fill").click()');
const said = await until(() => a.pop.run('!document.getElementById("fill").disabled && document.getElementById("status").innerText'));
const v = await a.page.run('Object.fromEntries(new FormData(document.forms[0]))');
console.log('      popup said:', JSON.stringify(said));
check('the form is filled', v.fn === 'Aarav' && v.ln === 'Sharma' && v.em === 'aarav.sharma@example.com' && v.co === 'India' && v.np === '30 days' && v.vs === 'n' && v.rl === 'y', v);
check('the unknown question is left alone', v.pj === '', v.pj);
check('nothing was submitted', !(await a.page.run('window.submitted')));
check('the card is on the page', await a.page.run('!!document.getElementById("ff-toast")'));
await sleep(400);
save('popup-done', await a.pop.shot());
save('form', await a.page.shot());

// 5. A form embedded from another site needs permission
await a.shut();
const b = await popupOn(`${site}/embedded`);
await b.pop.run('document.getElementById("fill").click()');
check('an embedded form asks for that one site', await until(() => b.pop.run('!document.getElementById("frame").hidden && document.getElementById("frameText").textContent.includes("jobs.example.test")')));
save('popup-frame', await b.pop.shot());
await b.shut();

// 6. AI panel: finds the open question
const tab = await a.page.run('1') && await other.run(`chrome.tabs.query({}).then((ts) => ts.map((t) => t.id))`);
let qs;
for (const t of tab) { const r = await other.run(`chrome.runtime.sendMessage({ cmd: 'questions', tabId: ${t} })`); if (r.questions && r.questions.length) qs = r.questions; }
check('AI drafts finds the long question', qs && /project you are proud of/.test(qs[0].q), qs);
const lost = await other.run(`chrome.tabs.create({ url: '${site}/', active: false }).then(async (t) => { await new Promise((r) => setTimeout(r, 1200)); return chrome.runtime.sendMessage({ cmd: 'fill', tabId: t.id }); })`);
check('a page you did not click on cannot be read', /Click the Bharo icon/.test(lost.error || ''), lost);

// 7. Delete everything
await prof.front();
await prof.run('window.confirm = () => true; document.getElementById("wipe").click()');
await sleep(1200);
const left = await prof.run('chrome.storage.local.get(null)');
check('delete removes the profile and the agreement', !left.consent && !left.profile.personal.firstName, left);
check('and the welcome screen is back', await until(() => prof.run('!!document.querySelector("#welcome[open]")')));

for (const [n, p] of Object.entries({ profile: prof, panel: other, popup: a.pop, form: a.page })) check(`no errors in the ${n}`, !p.errors.length, p.errors);
clearTimeout(guard);
server.close();
await c.close();
console.log(failed ? `${failed} FAILED` : 'All passed');
process.exit(failed ? 1 : 0);
