// Entry point called by the background worker: FF.run('fill') or FF.run('collect').
(() => {
  const FF = (window.FF = window.FF || {});

  FF.getProfile = async () => {
    if (window.__FF_TEST_PROFILE__) return window.__FF_TEST_PROFILE__; // local test page only
    const { profile } = await chrome.storage.local.get('profile');
    return profile;
  };

  FF.run = async (cmd, arg) => {
    if (FF._busy) return { error: 'busy' };
    FF._busy = true;
    try {
      const profile = await FF.getProfile();
      if (cmd === 'insert') return FF.insertDraft(arg);
      if (cmd === 'questions') return { questions: FF.openQuestions(profile || {}) };
      if (cmd === 'collect') return { answers: FF.collectAnswers() };

      if (!profile || !profile.personal) {
        if (window === window.top) FF.toast('<b>Filler:</b> set up your profile first (extension menu → Options).');
        return { error: 'no-profile' };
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
      if (FF.collectControls().length) FF.toast('<b>Filler</b> is working. Please don\'t click until it finishes.', 120000);
      if (FF.isWorkday()) await FF.workdayPrepare(profile);
      else await FF.genericPrepare(profile);

      // Two passes: picking a country or adding a block often re-renders part of the form.
      const s1 = await FF.fillPage(profile, { countMiss: false });
      await FF.sleep(900);
      const s2 = await FF.fillPage(profile, { countMiss: true });
      const s = { ok: s1.ok + s2.ok, check: s1.check + s2.check, miss: s2.miss, kept: Math.max(0, s2.kept - s1.ok - s1.check), wrong: s2.wrong, why: s2.why };

      let version = '';
      try { version = ' ' + chrome.runtime.getManifest().version; } catch (_) { /* test page */ }
      const safe = (t) => t.replace(/[<>&]/g, (c) => `&#${c.charCodeAt(0)};`);
      const mode = (FF.place && FF.place.mode) || profile.activePreset || 'india';
      if (s.ok + s.check + s.miss + s.kept + s.wrong.length > 0) {
        FF.toast(
          `<b>Filler${version}</b> (${mode === 'india' ? 'India' : 'Abroad'} mode${FF.place ? `, job in ${safe(FF.place.name)}` : ''})<br>` +
          (s.ok + s.check === 0 && s.kept ? `Already filled: ${s.kept} boxes. I changed nothing.<br>` : '') +
          `<span class="g">● ${s.ok} filled</span> &nbsp; <span class="y">● ${s.check} check these</span> &nbsp; <span class="r">● ${s.miss} need you</span>` +
          s.wrong.map((w) => `<br><span class="r">Wrong?</span> ${safe(w)}`).join('') +
          s.why.slice(0, 6).map((w) => `<br><small><span class="r">●</span> ${safe(w)}</small>`).join('') +
          `<br><small>Nothing was submitted. Review, then click Next yourself.</small>`, s.wrong.length + s.why.length ? 20000 : 7000
        );
      }
      else if (document.getElementById('ff-toast')) FF.toast('<b>Filler:</b> nothing to fill on this page.');
      return s;
    } finally {
      FF._busy = false;
    }
  };
})();
