// Entry point called by the background worker: FF.run('fill') or FF.run('collect').
(() => {
  const FF = (window.FF = window.FF || {});

  FF.getProfile = async () => {
    if (window.__FF_TEST_PROFILE__) return window.__FF_TEST_PROFILE__; // local test page only
    const { profile } = await chrome.storage.local.get('profile');
    return profile;
  };

  // Big frames from other sites, which may hold the actual form.
  const foreignFrames = () => [...document.querySelectorAll('iframe[src]')].flatMap((f) => {
    const r = f.getBoundingClientRect();
    let u;
    try { u = new URL(f.src); } catch (_) { return []; }
    const skip = /captcha|recaptcha|youtube|vimeo|doubleclick|googletagmanager|facebook|google\.com$|gstatic/i.test(u.hostname);
    return u.protocol === 'https:' && u.origin !== location.origin && r.width >= 280 && r.height >= 200 && !skip ? [u.origin] : [];
  });

  FF.run = async (cmd, arg) => {
    if (FF._busy) return { error: 'Still filling. Wait a moment.' };
    FF._busy = true;
    try {
      const profile = await FF.getProfile();
      if (cmd === 'insert') return FF.insertDraft(arg);
      if (cmd === 'questions') return { questions: FF.openQuestions(profile || {}) };
      if (cmd === 'collect') return { answers: FF.collectAnswers() };

      if (!profile || !profile.personal) {
        if (window === window.top) FF.toast('Set up your profile first: click the Bharo icon.');
        return { error: 'Set up your profile first.' };
      }
      profile.personal = profile.personal || {};
      profile.address = profile.address || {};
      profile.permanent = profile.permanent || {};
      profile.screening = profile.screening || {};
      profile.links = profile.links || {};
      profile.eeo = profile.eeo || {};
      profile.other = profile.other || {};
      profile.india = profile.india || {};

      FF.clearMarks();
      FF.place = FF.jobPlace();
      if (FF.collectControls().length) FF.toast('Filling. Please don\'t click until it finishes.', 120000);
      if (FF.isWorkday()) await FF.workdayPrepare(profile);
      else await FF.genericPrepare(profile);

      // Two passes: picking a country or adding a block often re-renders part of the form.
      const s1 = await FF.fillPage(profile, { countMiss: false });
      await FF.sleep(900);
      const s2 = await FF.fillPage(profile, { countMiss: true });
      const s = { ok: s1.ok + s2.ok, check: s1.check + s2.check, miss: s2.miss, kept: Math.max(0, s2.kept - s1.ok - s1.check), wrong: s2.wrong, why: s2.why };

      s.frames = foreignFrames();
      const mode = (FF.place && FF.place.mode) || profile.activePreset || 'india';
      if (s.ok + s.check + s.miss + s.kept + s.wrong.length > 0) {
        FF.resultCard(s, `${mode === 'india' ? 'India' : 'Abroad'} answers${FF.place ? `, because the job is in ${FF.place.name}` : ''}`);
      } else if (document.getElementById('ff-toast')) FF.toast('Nothing to fill on this page.');
      return s;
    } finally {
      FF._busy = false;
    }
  };
})();
