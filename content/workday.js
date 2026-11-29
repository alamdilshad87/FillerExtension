// Workday adapter: detects Workday and adds Work Experience / Education blocks before filling.
(() => {
  const FF = (window.FF = window.FF || {});

  FF.isWorkday = () =>
    /myworkdayjobs\.com|myworkday\.com|workday/i.test(location.hostname) ||
    !!document.querySelector('[data-automation-id="applyFlowPage"], [data-automation-id^="formField-"], [data-automation-id="progressBar"]');

  const ADD_RE = /^(add|add another|add more)$|^add (work experience|education|another)/;

  const SECTION = /^(work experience|education|certifications?|languages?|websites?|skills|social network urls|resume ?\/? ?cv)$/;

  function findSection(titleRe) {
    const heads = [...document.querySelectorAll('h2, h3, h4, h5, legend, [role="heading"]')].filter(FF.isVisible);
    const isOther = (h) => { const t = FF.norm(h.innerText); return SECTION.test(t) && !titleRe.test(t); };
    for (const h of heads.filter((x) => titleRe.test(FF.norm(x.innerText)))) {
      let node = h.parentElement;
      for (let i = 0; i < 6 && node && node !== document.body; i++, node = node.parentElement) {
        if (heads.some((x) => node.contains(x) && isOther(x))) break; // reached a wider area: its Add button is not ours
        const btn = [...node.querySelectorAll('button')].find((b) =>
          FF.isVisible(b) && (ADD_RE.test(FF.norm(b.innerText)) || ADD_RE.test(FF.norm(b.getAttribute('aria-label'))) ||
            /^add/i.test(b.getAttribute('data-automation-id') || '')));
        if (btn) return { node, btn };
      }
    }
    return null;
  }

  const countEntries = (type) => new Set(FF.collectControls().map((c) => FF.blockOf(c.el)).filter((b) => b && b.type === type).map((b) => b.key)).size;

  async function ensureEntries(titleRe, type, wanted) {
    for (let have = countEntries(type); have < wanted; have++) {
      const sec = findSection(titleRe);
      if (!sec) return;
      FF.realClick(sec.btn);
      let t = 0;
      for (; t < 30 && countEntries(type) <= have; t++) await FF.sleep(100);
      if (t === 30) return; // nothing appeared: never keep clicking
      await FF.sleep(300);
    }
  }

  // Other sites: open the empty sections with their own "+ Add": jobs, internships, projects, languages, self introduction...
  const ADD_TEXT = /^\+? ?add( (another|more|new|an?|work|job|employment|education|school|degree|internship|projects?|languages?|awards?|honou?rs?|experience|links?|url|social|sample|profile|entry|item))*$/;
  const follows = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const addButton = (type) => {
    const titles = FF.sectionTitles();
    const i = titles.findIndex((t) => t.type === type);
    if (i < 0) return null;
    const next = titles.slice(i + 1).find((t) => t.type !== type);
    const adds = [...document.querySelectorAll('button, a, [role="button"], span, div')].filter((n) => ADD_TEXT.test(FF.norm(n.innerText)) && FF.isVisible(n) &&
      follows(titles[i].el, n) && (!next || follows(n, next.el)) && !(n.tagName === 'A' && /^https?:|^\//.test(n.getAttribute('href') || '')));
    // Wrappers have the same text: click the innermost one, the click travels outwards.
    return adds.find((n) => !adds.some((x) => x !== n && n.contains(x))) || null;
  };
  FF.genericPrepare = async (profile) => {
    FF.hasInternships = FF.sectionTitles().some((t) => t.type === 'internship');
    for (const type of ['education', 'work', 'internship', 'project', 'sample', 'award', 'language', 'intro', 'social']) {
      const look = () => {
        const all = FF.findBlocks(FF.collectControls());
        const mine = all.filter((b) => (b.pool || b.type) === type);
        return { all, count: mine.length, empty: mine.filter((b) => !b.lead || !FF.currentText(b.lead)).length };
      };
      for (let turn = 0; turn < 10; turn++) {
        const now = look();
        if (FF.missingEntries(profile, type, now.all).length <= now.empty) break;
        const add = addButton(type);
        if (!add) break;
        add.scrollIntoView({ block: 'center' });
        FF.realClick(add);
        let t = 0;
        for (; t < 30 && look().count <= now.count; t++) await FF.sleep(100);
        if (t === 30) break; // nothing appeared: never keep clicking
        await FF.sleep(150);
      }
    }
  };

  FF.workdayPrepare = async (profile) => {
    const n = (type, max) => Math.min(max, FF.entryList(profile, type).length);
    await ensureEntries(/^work experience$/, 'work', n('work', 6));
    await ensureEntries(/^education$/, 'education', n('education', 4));
    await ensureEntries(/^languages?$/, 'language', n('language', 4));
    await ensureEntries(/^websites?$/, 'website', n('website', 3));
  };
})();
