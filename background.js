// Bharo background service worker.
// Scripts are injected only when you ask (popup button / Alt+Shift+F), never on every page.

importScripts('shared/starter.js'); // loadProfile()

const FILES = [
  'content/dictionary.js',
  'content/core.js',
  'content/dates.js',
  'content/fill.js',
  'content/workday.js',
  'content/main.js',
];

async function inject(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: FILES });
    return true;
  } catch (e) {
    // Some sub-frame could not be injected; fall back to the main frame only.
    await chrome.scripting.executeScript({ target: { tabId }, files: FILES });
    return false;
  }
}

async function runInTab(tabId, cmd, arg = null, frameId = null) {
  const { consent } = await chrome.storage.local.get('consent');
  if (!consent) { chrome.runtime.openOptionsPage(); return { error: 'Set up your profile first.' }; }
  if (cmd === 'insert') { // scripts are already there from the 'questions' step
    const [r] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      func: (a) => (window.FF && window.FF.run ? window.FF.run('insert', a) : null),
      args: [arg],
    });
    return (r && r.result) || { error: 'The page changed. Find the questions again.' };
  }
  await loadProfile(); // saved details are in place even if the profile page was never opened
  const allFrames = await inject(tabId);
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames },
    func: (c) => (window.FF && window.FF.run ? window.FF.run(c) : null),
    args: [cmd],
  });
  if (cmd === 'questions') {
    return { questions: results.flatMap((r) => ((r.result && r.result.questions) || []).map((q) => ({ ...q, frameId: r.frameId }))) };
  }

  const vals = results.map((r) => r.result).filter(Boolean);

  if (cmd === 'collect') {
    const answers = vals.flatMap((v) => v.answers || []);
    const saved = await mergeAnswers(answers);
    return { saved };
  }

  const total = { ok: 0, check: 0, miss: 0, kept: 0, why: [], blocked: [] };
  let error = null;
  for (const v of vals) {
    if (v.error) error = v.error;
    total.ok += v.ok || 0;
    total.check += v.check || 0;
    total.miss += v.miss || 0;
    total.kept += v.kept || 0;
    total.why.push(...(v.wrong || []), ...(v.why || []));
    total.blocked.push(...(v.frames || []));
  }
  total.blocked = await notAllowed(total.blocked);
  if (error && total.ok + total.check + total.miss === 0) return { error };
  return total;
}

// Forms embedded from another site (often Greenhouse or Lever) need the user's OK for that site.
async function notAllowed(origins) {
  const out = [];
  for (const o of new Set(origins)) if (!(await chrome.permissions.contains({ origins: [`${o}/*`] }))) out.push(o);
  return out;
}

const normQ = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function mergeAnswers(answers) {
  if (!answers.length) return 0;
  const { profile } = await chrome.storage.local.get('profile');
  if (!profile) return 0;
  profile.answers = profile.answers || [];
  let n = 0;
  for (const a of answers) {
    const ex = profile.answers.find((x) => normQ(x.q) === normQ(a.q));
    if (ex) {
      if (ex.a !== a.a) { ex.a = a.a; n++; }
    } else {
      profile.answers.push({ q: a.q, a: a.a });
      n++;
    }
  }
  await chrome.storage.local.set({ profile });
  return n;
}

// Access to a page comes from clicking the icon on it (activeTab) and ends when the tab moves to another site.
const friendly = (e) => {
  const text = (e && e.message) || String(e);
  return /cannot access|cannot be scripted|must request permission/i.test(text) ? 'Click the Bharo icon on this page first, then try again.' : text;
};

chrome.permissions.onAdded.addListener(async () => {
  const { waitingTab } = await chrome.storage.session.get('waitingTab');
  if (waitingTab == null) return;
  await chrome.storage.session.remove('waitingTab');
  runInTab(waitingTab, 'fill').catch(() => {});
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.cmd) return;
  if (msg.cmd === 'fill-when-allowed') { chrome.storage.session.set({ waitingTab: msg.tabId }); return; }
  runInTab(msg.tabId, msg.cmd, msg.arg, msg.frameId)
    .then(sendResponse)
    .catch((e) => sendResponse({ error: friendly(e) }));
  return true; // async response
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'fill-page') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  const r = await runInTab(tab.id, 'fill').catch(() => null);
  if (r && r.blocked && r.blocked.length) {
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (host) => window.FF.toast(`Part of this form comes from ${host}. Click the Bharo icon and press Fill to allow it.`, 15000),
      args: [new URL(r.blocked[0]).host],
    }).catch(() => {});
  }
});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
