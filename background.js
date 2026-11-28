// Filler background service worker.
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

  const total = { ok: 0, check: 0, miss: 0, kept: 0 };
  let error = null;
  for (const v of vals) {
    if (v.error) error = v.error;
    total.ok += v.ok || 0;
    total.check += v.check || 0;
    total.miss += v.miss || 0;
    total.kept += v.kept || 0;
  }
  if (error && total.ok + total.check + total.miss === 0) return { error };
  return total;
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

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.cmd) return;
  runInTab(msg.tabId, msg.cmd, msg.arg, msg.frameId)
    .then(sendResponse)
    .catch((e) => sendResponse({ error: e.message || String(e) }));
  return true; // async response
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'fill-page') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) runInTab(tab.id, 'fill').catch(() => {});
});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
