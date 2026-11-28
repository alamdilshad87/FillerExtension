// Core helpers: label detection, matching, safe value setting, highlighting.
(() => {
  const FF = (window.FF = window.FF || {});

  FF.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  FF.norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/&/g, ' and ').replace(/\bc#/g, 'c sharp').replace(/[^a-z0-9+]+/g, ' ').trim();
  const cleanLabel = (s) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .replace(/\*/g, '')
      .replace(/\b(required|optional)\b/gi, '')
      .replace(/\bselect one\b/gi, '')
      .trim()
      .slice(0, 300);

  FF.isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') return false;
    return el.getClientRects().length > 0;
  };

  const follows = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); // b comes after a
  const isOurs = (el) => !!el.closest('#ff-toast');
  const CONTROL_SEL = 'input:not([type=hidden]),select,textarea,button[aria-haspopup]';

  // Text of the nearest preceding sibling (walking up a few levels) that has no form control in it.
  const HELP = /^(if|please|e\.?g|example|note|enter|max|you can)\b.{25,}/i;
  function precedingText(start) {
    let node = start, help = '';
    for (let lvl = 0; lvl < 12 && node && node !== document.body; lvl++) {
      let sib = node.previousElementSibling;
      while (sib) {
        if (sib.matches(CONTROL_SEL) || sib.querySelector(CONTROL_SEL)) return help;
        const t = (sib.innerText || sib.textContent || '').trim();
        if (HELP.test(t)) help = help || t; // a hint under the question: keep looking for the question itself
        else if (t && !/^[-–—~*:]+$/.test(t)) return t.length < 250 ? t : help;
        sib = sib.previousElementSibling;
      }
      node = node.parentElement;
      if (node && node.querySelectorAll(CONTROL_SEL).length > 3) break;
    }
    return help;
  }
  FF.precedingText = precedingText;

  const PHONE = /^(mobile|phone|cell|cell ?phone|telephone|contact|whatsapp)( phone)?( (number|no))?\.?$/i;
  const isList = (x) => x.matches('select, button, [role="combobox"], [readonly]');
  const RANGE = /\b(start|from)\b.*\b(end|to)\b/i; // one question over two boxes

  // Nearest <label>/<legend> before this control, in the smallest container around it. Form kits nest these deeply.
  function containerLabel(el) {
    let node = el.parentElement;
    for (let lvl = 0; lvl < 10 && node && node !== document.body; lvl++, node = node.parentElement) {
      // Stop once the container holds other fields: its labels belong to them, not to us.
      const controls = [...node.querySelectorAll(CONTROL_SEL)];
      if (controls.length > 3) break;
      const labs = [...node.querySelectorAll('label, legend')].filter((lab) => {
        const f = lab.getAttribute('for');
        return !(f && f !== el.id) && !lab.querySelector(CONTROL_SEL) && follows(lab, el) && (lab.innerText || lab.textContent).trim();
      });
      const lab = labs.pop();
      if (!lab) continue;
      const t = lab.innerText || lab.textContent;
      // Another control in between means the label is that one's, unless it is a "Start & end date" pair.
      const between = controls.filter((x) => x !== el && follows(lab, x) && follows(x, el));
      const phonePair = between.length === 1 && isList(between[0]) && PHONE.test(cleanLabel(t)); // "Mobile [+91] [number]"
      if (between.length && !RANGE.test(t) && !phonePair) return '';
      const star = lab.parentElement && lab.parentElement.childElementCount < 4 && /\*\s*$/.test(lab.parentElement.textContent);
      return star ? `${t} *` : t;
    }
    return '';
  }
  // Second box of a pair whose question is not a <label>.
  function rangeText(el) {
    let node = el.parentElement;
    for (let i = 0; i < 5 && node; i++, node = node.parentElement) {
      const n = node.querySelectorAll(CONTROL_SEL).length;
      if (n > 2) return '';
      if (n === 2) { const t = precedingText(node); return RANGE.test(t) ? t : ''; }
    }
    return '';
  }

  FF.dateSegment = (el) => {
    const s = `${el.getAttribute('data-automation-id') || ''} ${el.id || ''} ${el.getAttribute('aria-label') || ''} ${el.placeholder || ''}`.toLowerCase();
    if (/datesectionmonth|^\s*mm\s*$/.test(s) || /\bmonth\b/.test(s) && el.tagName === 'INPUT' && (el.maxLength === 2 || /datesection/.test(s))) return 'month';
    if (/datesectionday/.test(s)) return 'day';
    if (/datesectionyear/.test(s)) return 'year';
    const ph = (el.placeholder || '').trim().toLowerCase();
    if (ph === 'mm') return 'month';
    if (ph === 'dd') return 'day';
    if (ph === 'yyyy') return 'year';
    return null;
  };

  const humanize = (s) => String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.\[\]]+/g, ' ').replace(/\d+/g, ' ');

  // Returns { text (lowercase), raw (display), hint (from name/id) }
  FF.labelOf = (el) => {
    const seg = FF.dateSegment(el);
    const textOf = (n) => (n ? n.innerText || n.textContent : '');
    // Best source first. One that cleans down to nothing ("Select One Required") does not count.
    const sources = [
      () => !seg && (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
        .map((id) => document.getElementById(id)).filter((n) => n && n !== el).map(textOf).join(' '),
      () => !seg && el.id && textOf(document.querySelector(`label[for="${CSS.escape(el.id)}"]`)),
      () => {
        const anc = !seg && el.closest('label');
        if (!anc) return '';
        const clone = anc.cloneNode(true);
        clone.querySelectorAll('select,option,input,textarea').forEach((n) => n.remove());
        return textOf(clone);
      },
      () => !seg && el.getAttribute('aria-label'),
      () => containerLabel(el),
      () => {
        const box = el.closest('[data-automation-id^="formField"]');
        return box && textOf(box.querySelector('legend, label, [data-automation-id="richText"], [data-automation-id="formLabel"]'));
      },
      () => precedingText((el.tagName === 'INPUT' && FF.selectBox(el)) || el), // the chosen answer inside a dropdown is not its question
      () => rangeText(el),
      () => !seg && (el.placeholder || el.title),
    ];
    let raw = '', starred = false;
    for (const get of sources) {
      const t = get();
      if ((raw = cleanLabel(t))) { starred = /\*/.test(t); break; }
    }
    const hint = cleanLabel(humanize(`${el.name || ''} ${el.id || ''} ${el.getAttribute('data-automation-id') || ''}`));
    let text = raw.toLowerCase();
    // One question over two boxes: "Start & end date".
    if (text.length < 40 && /\b(start|from)\b.*\b(end|to)\b/.test(text)) {
      let box = el.parentElement, all = [];
      for (let i = 0; i < 5 && box; i++, box = box.parentElement) if ((all = [...box.querySelectorAll('input:not([type=hidden]), select')]).length > 1) break;
      if (all.length === 2 || all.length === 4) text = all.indexOf(el) < all.length / 2 ? 'start date' : 'end date';
    }
    // One question over a country code list and a number box: "Mobile [+91] [98765...]".
    if (PHONE.test(text)) {
      let box = el.parentElement, all = [];
      for (let i = 0; i < 8 && box; i++, box = box.parentElement) if ((all = [...box.querySelectorAll(CONTROL_SEL)]).length > 1) break;
      if (all.length === 2 && isList(all[0]) && !isList(all[1])) text = all[0] === el ? 'country code' : 'phone number';
    }
    return { raw, text, starred, hint: hint.toLowerCase(), wd: FF.workdayName(el) };
  };

  // Workday's own name for a field ("startDate", "fieldOfStudy"...): the same on every company's site and in every language.
  FF.workdayName = (el) => {
    const m = (el.id || '').match(/--([A-Za-z]+)/);
    if (m) return m[1];
    const box = el.closest('[data-automation-id^="formField-"]');
    return box ? box.getAttribute('data-automation-id').slice(10) : '';
  };

  FF.isRequired = (el, label) =>
    !!(el.required || el.getAttribute('aria-required') === 'true' ||
      (el.closest('[data-automation-id^="formField"]') || el.parentElement || el).querySelector('abbr[title="required"], .required') ||
      /\*/.test(label || ''));


  const PERMANENT = /permanent.*address|permanent (city|state|pin|zip|postal|country|district)|native (place|address)/;

  // Repeating blocks. Workday numbers them internally ("Work Experience 1" can be workExperience-4),
  // so the number only identifies a block; resolveEntry() decides which job / degree belongs in it.
  const BLOCKS = [
    ['work', /workExperience-(\d+)/i, /(?:work experience|experience|employment|employer)\s*(\d+)/],
    ['education', /education-(\d+)/i, /education\s*(\d+)/],
    ['language', /(?:^|\s)languages?-(\d+)/i, /^languages?\s*(\d+)$/],
    ['website', /(?:^|\s)(?:webAddress|websites?)-(\d+)/i, /^websites?\s*(\d+)$/],
  ];
  FF.blockOf = (el) => {
    for (let node = el, lvl = 0; node && node !== document.body && lvl < 12; node = node.parentElement, lvl++) {
      const ids = `${node.id || ''} ${node.getAttribute('data-automation-id') || ''}`;
      for (const [type, idRe] of BLOCKS) {
        const m = ids.match(idRe);
        if (m) return { type, key: `${type}#${m[1]}` };
      }
      if (lvl === 0) continue;
      let head = '';
      const lb = node.getAttribute('aria-labelledby');
      if (lb) { const n = document.getElementById(lb.split(' ')[0]); if (n) head = n.innerText || ''; }
      if (!head) {
        const h = node.querySelector(':scope > h2, :scope > h3, :scope > h4, :scope > h5, :scope > legend, :scope > div > h3, :scope > div > h4, :scope > div > h5');
        if (h) head = h.innerText || '';
      }
      head = FF.norm(head);
      if (!head) continue;
      for (const [type, idRe, headRe] of BLOCKS) {
        const m = head.match(headRe);
        if (!m) continue;
        // Use the same key as this block's other fields that do carry an id.
        for (const x of node.querySelectorAll('[id]')) {
          const im = x.id.match(idRe);
          if (im) return { type, key: `${type}#${im[1]}` };
        }
        return { type, key: `${type}@${m[1]}` };
      }
    }
    return null;
  };

  // ---- sections without numbered blocks: "Education" beside or above a plain group of fields ----
  const TITLES = [
    ['education', /^education(al)?( (experience|background|history|details|qualifications?|information))?$/],
    ['internship', /^internships?( experiences?| details)?$/],
    ['work', /^(work|professional|employment|job)( (experiences?|history|details))$|^employment$|^experiences?$/],
    ['project', /^((personal|academic|key|side) )?projects?( (experiences?|details|history))?$/],
    ['sample', /^work samples?$|^portfolio$/],
    ['award', /^(awards?|honou?rs?)( and (awards?|honou?rs?|achievements?))?$/],
    ['language', /^languages$|^languages? (skills?|proficiency|abilit(y|ies))$/],
    ['intro', /^self (introduction|evaluation)$|^about (me|yourself)$/],
    ['social', /^sns$|^social( media| networks?)?( (links|profiles?|accounts?))?$/],
    ['other', /^(certifications?|certificates?|language|skills|demographic (survey|information)|work authori[sz]ation|others?|application (information|questions)|publications?|campus experience|personal (information|details)|basic info(rmation)?|contact( information| details)?|additional information|attachments?|references|resume|resume cv)$/],
  ];
  const ownText = (n) => [...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.data).join(' ').trim();
  FF.sectionTitles = () => {
    const out = [];
    for (const n of document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"],div,span,p,strong,b')) {
      const isHead = /^H[1-4]$/.test(n.tagName);
      if (n.textContent.length > 60 || isOurs(n)) continue;
      const own = ownText(n) || (isHead ? n.textContent : '');
      if (!own.trim()) continue;
      const t = FF.norm(own);
      const hit = TITLES.find(([, re]) => re.test(t));
      if (!hit && !isHead) continue;
      if (n.closest('label, button, a, nav, li, option, legend, [role="option"], [role="tab"], [role="listbox"]') || !FF.isVisible(n)) continue;
      out.push({ el: n, type: hit ? hit[0] : 'other' });
    }
    return out;
  };
  // The part of the page that holds one title and its own fields; null when titles and fields are simply listed in a row.
  const sectionBox = (t, titles) => {
    let box = t.el;
    while (box && box !== document.body && !box.querySelector(CONTROL_SEL)) box = box.parentElement;
    return !box || box === document.body || titles.some((x) => x !== t && !t.el.contains(x.el) && !x.el.contains(t.el) && box.contains(x.el)) ? null : box;
  };
  let sectionMap = new WeakMap();
  FF.mapSections = (controls) => {
    sectionMap = new WeakMap();
    const titles = FF.sectionTitles();
    const groups = new Map();
    for (const { el } of controls) {
      sectionMap.set(el, null);
      let t = null;
      for (const x of titles) { if (!follows(x.el, el)) break; t = x; }
      if (!t || t.type === 'other') continue;
      if (t.box === undefined) t.box = sectionBox(t, titles);
      if (t.box && !t.box.contains(el)) continue; // the next part of the form, under a title we don't know
      if (!groups.has(t)) groups.set(t, []);
      groups.get(t).push(el);
    }
    for (const [t, els] of groups) {
      const type = t.type === 'internship' ? 'work' : t.type;
      const keys = els.map((el) => (FF.matchField(FF.labelOf(el), { type }) || {}).key);
      if (!keys.includes(LEAD[type])) continue; // only fields that really describe a school / a job
      let n = 1, seen = false;
      els.forEach((el, i) => {
        if (keys[i] === LEAD[type]) { if (seen) n++; seen = true; } // the next "School name" starts the next entry
        sectionMap.set(el, { type, pool: t.type, region: true, key: `${t.type}~${n}` });
      });
    }
  };
  const regionOf = (el) => {
    if (!sectionMap.has(el)) { FF.mapSections(FF.collectControls()); if (!sectionMap.has(el)) sectionMap.set(el, null); }
    const b = sectionMap.get(el);
    return b ? { ...b } : null;
  };

  FF.entryContext = (el) => {
    const block = FF.blockOf(el) || regionOf(el);
    if (block) return block;
    // Nearest heading above the field says "Permanent address"?
    let last = null;
    for (const h of document.querySelectorAll('h1, h2, h3, h4, h5, h6, legend, [role="heading"]')) {
      if (!(h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
      if (FF.isVisible(h)) last = h;
    }
    return last && PERMANENT.test(last.innerText.toLowerCase()) ? { type: 'permanent' } : null;
  };

  const TEXTY = new Set(['text', 'email', 'phone', 'number', 'skills', 'date', 'month', 'year']);

  // "If you are not an Indian national, ..." / "If yes, ...": follow-ups that only apply to some people. Yours to answer.
  const FOLLOW_UP = /^if (yes|no|not|so|other|applicable|previously|you (are not|were|answered|selected|have (previously |ever )?(been|worked)|are a (former|current|previous)))\b/;

  FF.matchField = (label, entry) => {
    if (FOLLOW_UP.test(label.text)) return FF.FIELDS.find((f) => f.key === 'ignore');
    if (PERMANENT.test(label.text)) entry = { type: 'permanent' };
    const known = label.wd && (FF.WORKDAY_FIELDS[(entry && entry.type) || 'page'] || {})[label.wd];
    if (known) return FF.FIELDS.find((f) => f.key === known);
    // Overall questions can sit in the same section: those are not about one entry.
    if (entry && entry.region && (/10th|12th|\bssc\b|\bhsc\b|\bx(ii)?\b|secondary|matric|intermediate|total|notice|\bctc\b|salary/.test(label.text) ||
      (/current|present/.test(label.text) && !/work here|currently work|till|^present$/.test(label.text)))) entry = null;
    const tryText = (t) => {
      if (!t) return null;
      for (const f of FF.FIELDS) {
        if (f.ctx && (!entry || entry.type !== f.ctx)) continue;
        if (!f.ctx && entry && f.key !== 'ignore' && f.key !== 'consent' && /^(curCompany|curTitle|college|degree|field|cgpa|gradYear|city|location)$/.test(f.key)) continue;
        if (TEXTY.has(f.kind) && t.length > 60) continue; // long free-text questions are not simple fields
        if (/^(college|degree|field|city|state)$/.test(f.key) && t.length > 75) continue;
        if (f.re.test(t)) return f;
      }
      return null;
    };
    return tryText(label.text) || (label.text.length < 3 ? tryText(label.hint) : null);
  };

  // What the profile can put into each kind of block.
  FF.entryList = (p, type) => {
    if (type === 'work' || type === 'internship') {
      // A page with its own Internship section gets internships and traineeships there, not under jobs.
      const isIntern = (w) => /intern|trainee|apprentice|fellow/i.test(w.title || '');
      const all = p.work || [];
      if (type === 'internship') return all.filter(isIntern);
      return FF.hasInternships ? all.filter((w) => !isIntern(w)) : all;
    }
    if (type === 'education') return p.education || [];
    if (type === 'project') return (p.projects || []).filter((x) => x.name).slice(0, Number((p.other || {}).maxProjects) || 3);
    if (type === 'award') return (p.awards || []).filter((x) => x.name);
    if (type === 'intro') return p.screening && p.screening.intro ? [{ name: p.screening.intro }] : [];
    if (type === 'sample') return p.links && p.links.portfolio ? [{ name: p.links.portfolio, url: p.links.portfolio, description: (p.links.portfolioAbout || '') }] : [];
    if (type === 'social') return [['LinkedIn', 'linkedin'], ['Github', 'github']].filter(([, k]) => p.links && p.links[k]).map(([name, k]) => ({ name, url: p.links[k] }));
    if (type === 'language') return String((p.screening && p.screening.languages) || '').split(',').map((s) => s.trim()).filter(Boolean);
    const l = p.links || {};
    return [l.portfolio, l.github, l.linkedin].filter(Boolean);
  };
  const LEAD = { work: 'w.company', education: 'e.school', language: 'l.name', website: 's.url', project: 'pr.name', award: 'aw.title', intro: 'in.text', sample: 'sm.url', social: 'so.platform' };
  // The name an entry goes by on the page: company, school, project...
  const nameOf = (x) => (typeof x === 'string' ? x : x.company || x.school || x.name || '');
  const GENERIC = new Set('the of and for institute institution university college school modern public international science technology technologies engineering private pvt ltd limited inc llp solutions services labs india'.split(' '));
  const sameName = (a, b) => {
    a = FF.norm(a); b = FF.norm(b);
    if (!a || !b) return false;
    if (a === b || (Math.min(a.length, b.length) > 3 && (a.includes(b) || b.includes(a)))) return true;
    const key = (s) => s.split(' ').filter((w) => w.length > 2 && !GENERIC.has(w));
    const kb = key(b);
    return key(a).some((w) => kb.includes(w));
  };

  // Profile entries of one section that the page does not show yet. blocks = all blocks on the page.
  FF.missingEntries = (profile, type, blocks) => {
    const names = (f) => blocks.filter(f).map((b) => (b.lead ? FF.currentText(b.lead) : '')).filter(Boolean);
    const pool = (b) => b.pool || b.type;
    const here = names((b) => pool(b) === type);
    let list = FF.entryList(profile, type);
    if (type === 'education') list = list.slice(0, 1);
    // The site took these from the resume made for this job: leave its choice alone.
    if (['education', 'project', 'sample', 'award', 'intro'].includes(type) && here.length) return [];
    // A job already listed under Work is not repeated under Internships, and the other way round.
    const shown = type === 'work' || type === 'internship' ? names((b) => b.type === 'work') : here;
    return list.filter((x) => !shown.some((n) => sameName(n, nameOf(x))));
  };

  // All blocks on the page, with the control that says which job / school / language each one is about.
  FF.findBlocks = (controls) => {
    const map = new Map();
    FF.mapSections(controls);
    for (const ctl of controls) {
      if (!ctl.el || ctl.type === 'file') continue;
      const b = FF.blockOf(ctl.el) || regionOf(ctl.el);
      if (!b) continue;
      if (!map.has(b.key)) map.set(b.key, { ...b, lead: null });
      const rec = map.get(b.key);
      if (!rec.lead && ctl.type !== 'radio') {
        const f = FF.matchField(FF.labelOf(ctl.el), b);
        if (f && f.key === LEAD[b.type]) rec.lead = ctl;
      }
    }
    return [...map.values()];
  };

  // Which profile entry goes into this block? A block already naming a company / school gets that one's
  // details; empty blocks take the remaining entries in order; a block about something else gets none (-1).
  const ANY_JOB = 1000; // indexes from here on count through all jobs, whatever section they belong to
  FF.resolveEntry = (entry, profile, blocks) => {
    const pool = entry.pool || entry.type;
    const list = FF.entryList(profile, pool);
    const used = new Set(), result = new Map(), empty = [];
    for (const b of blocks.filter((x) => (x.pool || x.type) === pool)) {
      const now = b.lead ? FF.currentText(b.lead) : '';
      if (!now) { empty.push(b); continue; }
      const i = list.findIndex((x, k) => !used.has(k) && (entry.type === 'website' ? FF.norm(now) === FF.norm(x) : sameName(now, nameOf(x))));
      if (i >= 0) used.add(i);
      // The site may have put an internship under Work (or the reverse): the name decides, not the section.
      const other = i < 0 && entry.type === 'work' ? (profile.work || []).findIndex((x) => sameName(now, nameOf(x))) : -1;
      result.set(b.key, other >= 0 ? ANY_JOB + other : i);
    }
    let next = 0;
    for (const b of empty) {
      while (used.has(next)) next++;
      result.set(b.key, next < list.length ? next : -1);
      used.add(next);
    }
    return result.has(entry.key) ? result.get(entry.key) : -1;
  };

  FF.buildCtx = (p, entry) => {
    const work = p.work || [];
    const edu = p.education || [];
    const job = work.find((w) => w.current) || work[0];
    return {
      job,
      edu0: edu[0],
      work: (entry && entry.type === 'work' && entry.index >= ANY_JOB && work[entry.index - ANY_JOB]) || (entry && entry.type === 'work' && FF.entryList(p, entry.pool || 'work')[entry.index]) || null,
      edu: (entry && entry.type === 'education' && edu[entry.index]) || null,
      language: (entry && entry.type === 'language' && FF.entryList(p, 'language')[entry.index]) || null,
      item: (entry && /^(project|award|intro|sample|social)$/.test(entry.type) && FF.entryList(p, entry.type)[entry.index]) || null,
      site: (entry && entry.type === 'website' && FF.entryList(p, 'website')[entry.index]) || null,
    };
  };

})();
