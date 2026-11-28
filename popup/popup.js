const $ = (id) => document.getElementById(id);
const status = (html) => { $('status').innerHTML = html; };

$('version').textContent = chrome.runtime.getManifest().version;

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

(async () => {
  const { profile } = await chrome.storage.local.get('profile');
  if (!profile) status('<span class="r">No profile yet.</span> Click "Edit my profile" first.');
  else $('preset').value = profile.activePreset || 'india';
})();

$('preset').addEventListener('change', async () => {
  const { profile } = await chrome.storage.local.get('profile');
  if (!profile) return;
  profile.activePreset = $('preset').value;
  await chrome.storage.local.set({ profile });
  status(`Mode: <b>${$('preset').value === 'india' ? 'India' : 'Abroad'}</b>`);
});

async function send(cmd) {
  const tab = await activeTab();
  if (!tab || !/^https?:|^file:/.test(tab.url || '')) {
    status('<span class="r">Filler cannot run on this page.</span>');
    return null;
  }
  return chrome.runtime.sendMessage({ cmd, tabId: tab.id });
}

$('fill').addEventListener('click', async () => {
  status('Filling…');
  const r = await send('fill');
  if (!r) return;
  if (r.error === 'no-profile') return status('<span class="r">Set up your profile first.</span>');
  if (r.error) return status(`<span class="r">${r.error}</span>`);
  if (!r.ok && !r.check && r.kept) return status(`Already filled: <b>${r.kept}</b> boxes. Nothing was changed. <span class="r">● ${r.miss}</span> need you`);
  status(`<span class="g">● ${r.ok}</span> filled · <span class="y">● ${r.check}</span> check · <span class="r">● ${r.miss}</span> need you`);
});

$('learn').addEventListener('click', async () => {
  status('Saving…');
  const r = await send('collect');
  if (!r) return;
  if (r.error) return status(`<span class="r">${r.error}</span>`);
  status(r.saved ? `Saved <b>${r.saved}</b> answer(s) to your answer bank.` : 'No new answers found on this page.');
});

$('edit').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

// The window id is read up front: the side panel only opens directly from a click.
let windowId;
chrome.windows.getCurrent().then((w) => { windowId = w.id; });
$('ai').addEventListener('click', () => {
  if (!chrome.sidePanel) return status('<span class="r">This browser has no side panel. Use Chrome.</span>');
  chrome.sidePanel.open({ windowId }).then(() => window.close(), (e) => status(`<span class="r">${e.message}</span>`));
});
