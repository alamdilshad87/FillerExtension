const $ = (id) => document.getElementById(id);
const node = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
const status = (text, cls) => $('status').replaceChildren(...(text ? [node('div', text, cls)] : []));

const openProfile = () => { chrome.runtime.openOptionsPage(); window.close(); };
for (const id of ['edit', 'start', 'progress']) $(id).addEventListener('click', openProfile);

(async () => {
  const { profile, consent } = await chrome.storage.local.get(['profile', 'consent']);
  const ready = !!(profile && consent);
  $('setup').hidden = ready;
  $('ready').hidden = !ready;
  if (!ready) return;
  const mode = profile.activePreset || 'india';
  document.querySelector(`[name="preset"][value="${mode}"]`).checked = true;
  const { left } = profileProgress(profile);
  $('progress').hidden = !left.length;
  $('progress').textContent = left.length === 1 ? `Add your ${left[0][1].toLowerCase()} to fill more` : `${left.length} common details are still empty`;
  const key = (await chrome.commands.getAll()).find((c) => c.name === 'fill-page');
  $('key').textContent = key && key.shortcut ? key.shortcut : '';
})();

$('preset').addEventListener('change', async (e) => {
  const { profile } = await chrome.storage.local.get('profile');
  profile.activePreset = e.target.value;
  await chrome.storage.local.set({ profile });
});

let tabId;
async function send(cmd) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:|^file:/.test(tab.url || '') || /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/.test(tab.url)) {
    status('Bharo cannot run on this page. Open a job application and try again.', 'miss');
    return null;
  }
  tabId = tab.id;
  return chrome.runtime.sendMessage({ cmd, tabId });
}

function showResult(r) {
  if (r.ok + r.check + r.miss + r.kept === 0) return status(r.blocked.length ? '' : 'No form boxes found on this page.');
  const tally = node('ul', null, 'tally');
  for (const [n, text, cls, mark] of [[r.ok, 'filled', 'ok', 'full'], [r.check, 'filled, please check', 'check', 'half'], [r.miss, r.miss === 1 ? 'needs you' : 'need you', 'miss', 'empty']]) {
    if (!n) continue;
    const row = node('li', null, cls);
    row.append(node('span', null, `bubble ${mark}`), node('b', n), node('span', text));
    tally.append(row);
  }
  const parts = [tally];
  if (!r.ok && !r.check && r.kept) parts.unshift(node('p', `${r.kept} boxes were already filled, so nothing was changed.`));
  if (r.why.length) {
    const ul = node('ul', null, 'why');
    ul.append(...r.why.map((w) => node('li', w)));
    parts.push(ul);
  }
  $('status').replaceChildren(...parts);
}

$('fill').addEventListener('click', async () => {
  $('frame').hidden = true;
  $('fill').disabled = true;
  $('fillText').textContent = 'Filling…';
  status('');
  const r = await send('fill');
  $('fill').disabled = false;
  $('fillText').textContent = 'Fill this page';
  if (!r) return;
  if (r.error) return status(r.error, 'miss');
  showResult(r);
  if (r.blocked.length) {
    const hosts = r.blocked.map((o) => new URL(o).host);
    $('frameText').textContent = `Part of this page comes from ${hosts.join(' and ')}. Chrome needs your OK before Bharo can fill it.`;
    $('allow').onclick = () => { // Chrome may close this popup while it asks; the background worker carries on.
      chrome.runtime.sendMessage({ cmd: 'fill-when-allowed', tabId });
      chrome.permissions.request({ origins: r.blocked.map((o) => `${o}/*`) }).catch((e) => status(e.message, 'miss'));
      $('frame').hidden = true;
    };
    $('frame').hidden = false;
  }
});

$('learn').addEventListener('click', async () => {
  status('Saving…');
  const r = await send('collect');
  if (!r) return;
  if (r.error) return status(r.error, 'miss');
  status(r.saved ? `Saved ${r.saved} ${r.saved === 1 ? 'answer' : 'answers'} for next time.` : 'No new answers found on this page.', r.saved ? 'ok' : '');
});

// The window id is read up front: the side panel only opens directly from a click.
let windowId;
chrome.windows.getCurrent().then((w) => { windowId = w.id; });
$('ai').addEventListener('click', () => {
  if (!chrome.sidePanel) return status('This browser has no side panel. Use Google Chrome.', 'miss');
  chrome.sidePanel.open({ windowId }).then(() => window.close(), (e) => status(e.message, 'miss'));
});
