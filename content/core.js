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

  // ---- answer bank ----
  const STOP = new Set('the a an and or of to in for on at with your you are is do does have has this that be will would please what which how why'.split(' '));
  const toks = (s) => new Set(FF.norm(s).split(' ').filter((w) => w.length > 1 && !STOP.has(w)));
  FF.findAnswer = (label, answers) => {
    if (!label || !answers || !answers.length) return null;
    const a = toks(label);
    let best = null, bs = 0;
    for (const x of answers) {
      if (!x.q || x.a == null || x.a === '') continue;
      if (FF.norm(x.q) === FF.norm(label)) return x;
      const b = toks(x.q);
      let inter = 0;
      a.forEach((w) => b.has(w) && inter++);
      const s = inter / (a.size + b.size - inter || 1);
      if (s > bs) { bs = s; best = x; }
    }
    return bs >= 0.75 ? best : null;
  };

  // ---- option matching ----
  FF.yesNoClass = (t) => {
    t = FF.norm(t);
    if (!t) return null;
    if (/decline|prefer not|not (wish|want|like) to|choose not|rather not|do not wish|don t wish|not to (answer|disclose|say|identify|self)|not disclose|undisclosed|no answer|wish not|i don t know/.test(t)) return 'decline';
    if (/^(no|n|false)\b|\bnot\b|\bdon t\b|\bdo not\b|\bnone\b|\bnever\b|\bn a\b|not applicable/.test(t)) return 'no';
    if (/^(yes|y|true)\b|\bi am\b|\bi have\b|\bidentify as\b|\bi do\b|\bi will\b/.test(t)) return 'yes';
    return null;
  };

  const isPlaceholder = (t) => {
    const n = FF.norm(t);
    return !n || /^(select|choose|please (select|choose)|select one|select an option|pick one|none selected|select \.\.\.)$/.test(n) || /^(select|choose|please select)\b/.test(n) && n.length < 25;
  };
  FF.isPlaceholder = isPlaceholder;

  const synOf = (v) => FF.SYN.find((g) => g.some((s) => FF.norm(s) === v));
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function score(t, v) {
    if (!t || !v) return 0;
    if (t === v) return 100;
    // Never claim a narrower identity than the profile states.
    if (/\btrans/.test(t) && !/\btrans/.test(v)) return 0;
    if (/\b(east|southeast) asian\b/.test(t) && !/\beast/.test(v) && !/\bsouth asian\b/.test(t)) return 0;
    // 10th must never be answered with a 12th option.
    if (/(higher|senior) secondary|\b12th\b|\bxii\b/.test(t) && !/intermediate|secondary|12|xii|high school/.test(v)) return 0;
    const g = synOf(v);
    const names = g && g.map(FF.norm);
    // Closest alias first: "B.Tech" beats "Bachelor's Degree" for a Bachelor of Technology.
    if (names && names.includes(t)) return 92 - Math.min(10, Math.abs(names.indexOf(t) - names.indexOf(v)) / 2);
    // option is "Asian (Not Hispanic)" or "India (+91)"
    if (new RegExp(`(^|\\s)${esc(v)}(\\s|$)`).test(t)) return 80 - Math.min(15, (t.length - v.length) / 4);
    if (g && g.some((s) => FF.norm(s).length > 2 && !/^(bachelor|master)s?$/.test(FF.norm(s)) && new RegExp(`(^|\\s)${esc(FF.norm(s))}(\\s|$)`).test(t))) return 72;
    if (t.length >= 3 && new RegExp(`(^|\\s)${esc(t)}(\\s|$)`).test(v)) return 65;
    const a = new Set(t.split(' ')), b = new Set(v.split(' '));
    let inter = 0;
    a.forEach((w) => b.has(w) && inter++);
    return (inter / (a.size + b.size - inter)) * 70;
  }

  // Option whose range contains n years: "0-2 years", "Less than 5", "7+", "Fresher".
  FF.pickYears = (texts, n) => texts.findIndex((raw) => {
    if (isPlaceholder(raw)) return false;
    const t = raw.toLowerCase();
    const nums = (t.match(/\d+(\.\d+)?/g) || []).map(Number).map((x) => (/month/.test(t) && !/year/.test(t) ? x / 12 : x));
    if (!nums.length) return n === 0 && /none|fresher|no experience|entry/.test(t);
    if (/less than|under|below|<|up to|or less/.test(t)) return /up to|or less/.test(t) ? n <= nums[0] : n < nums[0];
    if (/\+|more than|or more|over|above|>/.test(t)) return n >= nums[nums.length - 1];
    return nums.length > 1 ? n >= nums[0] && n <= nums[1] : n === nums[0];
  });

  // Option for a year ('YYYY-MM'): if options name months, the month must match too.
  FF.pickYear = (texts, iso) => {
    const [y, m] = String(iso).split('-');
    return texts.findIndex((raw) => raw.toLowerCase().split(/[\/,]| or | - /).some((part, i, all) => {
      const months = FF.MONTHS.filter((x) => new RegExp('\\b' + x).test(part));
      const yr = (part.match(/\b(19|20)\d\d\b/) || all.slice(i).join(' ').match(/\b(19|20)\d\d\b/) || [])[0];
      return yr === y && (months.length ? !!m && months.includes(FF.MONTHS[+m - 1]) : !FF.MONTHS.some((x) => new RegExp('\\b' + x).test(raw.toLowerCase())));
    }));
  };

  // texts: option labels; value: string or array of candidates. Returns index or -1.
  FF.pickOption = (texts, value, kind, min = 60) => {
    if (kind === 'years') return FF.pickYears(texts, Number(value));
    if (kind === 'year') return FF.pickYear(texts, value);
    const cands = (Array.isArray(value) ? value : [value]).filter((v) => v != null && v !== '').map((v) => FF.norm(v === true ? 'yes' : v === false ? 'no' : v));
    for (const cv of cands) {
      if (['yes', 'no', 'decline'].includes(cv)) {
        const i = texts.findIndex((t) => !isPlaceholder(t) && FF.yesNoClass(t) === cv);
        if (i >= 0) return i;
        if (cv !== 'decline') continue;
      }
      let best = -1, bs = 0;
      texts.forEach((t, i) => {
        if (isPlaceholder(t)) return;
        const s = score(FF.norm(t), cv);
        if (s > bs) { bs = s; best = i; }
      });
      if (bs >= min) return best;
    }
    if (kind === 'eeo') return texts.findIndex((t) => FF.yesNoClass(t) === 'decline');
    return -1;
  };

  // ---- dates ----
  // iso: 'YYYY-MM-DD' or 'YYYY-MM'. Returns { value, sure }.
  FF.formatDate = (iso, el, labelText, defFmt) => {
    const [y, m, d] = String(iso).split('-');
    const monthOnly = !d;
    const dd = d || '01';
    if (el.type === 'date') return { value: `${y}-${m}-${dd}`, sure: true };
    if (el.type === 'month') return { value: `${y}-${m}`, sure: true };
    const spec = `${el.placeholder || ''} ${el.getAttribute('aria-label') || ''} ${el.title || ''} ${labelText || ''}`.toLowerCase();
    const tok = { dd, mm: m, yyyy: y, yy: y.slice(2), mmm: FF.MONTHS[+m - 1], mon: FF.MONTHS[+m - 1] };
    const mt = spec.match(/\b(dd|mm|yyyy|yy|mmm|mon)\s*([\/\-. ])\s*(dd|mm|yyyy|yy|mmm|mon)(?:\s*[\/\-. ]\s*(dd|mm|yyyy|yy))?\b/);
    if (mt) {
      const parts = [mt[1], mt[3], mt[4]].filter(Boolean);
      let v = parts.map((p) => tok[p]).join(mt[2]);
      if (/mmm|mon/.test(mt[0])) v = v.replace(/[a-z]+/, (s) => s[0].toUpperCase() + s.slice(1));
      return { value: v, sure: true };
    }
    if (monthOnly) return { value: `${m}/${y}`, sure: false };
    const f = defFmt || 'DD/MM/YYYY';
    const v = f.replace('DD', dd).replace('MM', m).replace('YYYY', y);
    return { value: v, sure: false };
  };

  // Candidates for one part of a date when the form uses separate day / month / year dropdowns.
  FF.datePartCands = (iso, part) => {
    const [y, m, d] = String(iso).split('-');
    if (part === 'year') return [y];
    if (part === 'month') return [FF.MONTHS_FULL[+m - 1], FF.MONTHS[+m - 1], m, String(+m)];
    return [d || '01', String(+(d || 1))];
  };
  FF.selectDatePart = (texts) => {
    const real = texts.filter((t) => !isPlaceholder(t)).map(FF.norm);
    if (real.some((t) => FF.MONTHS.some((mn) => t.startsWith(mn)))) return 'month';
    if (real.length && real.every((t) => /^\d{4}$/.test(t))) return 'year';
    if (real.length >= 28 && real.length <= 31 && real.every((t) => /^\d{1,2}$/.test(t))) return 'day';
    if (real.length === 12 && real.every((t) => /^\d{1,2}$/.test(t))) return 'month';
    return null;
  };

  // While the extension popup is open the page has no focus, and Chrome then sends it no focus events at all.
  // Many boxes only accept a value after one, so send them ourselves.
  FF.focus = (el) => {
    try { el.focus({ preventScroll: true }); } catch (_) {}
    if (document.hasFocus()) return;
    el.dispatchEvent(new FocusEvent('focus'));
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  };
  FF.blur = (el) => {
    el.blur();
    if (document.hasFocus()) return;
    el.dispatchEvent(new FocusEvent('blur'));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  };

  // The whole dropdown around a search input (the input itself is often a few pixels wide).
  FF.selectBox = (el) => {
    let box = null;
    for (let n = el.parentElement, i = 0; n && i < 7; n = n.parentElement, i++) if (/select/i.test(typeof n.className === 'string' ? n.className : '')) box = n;
    return box && box.querySelectorAll('input:not([type=hidden])').length === 1 ? box : null;
  };

  // ---- setting values like a real user would ----
  FF.setValue = (el, v) => {
    FF.focus(el);
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    FF.blur(el);
  };

  FF.typeValue = (el, v) => {
    FF.focus(el);
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, v);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: v, inputType: 'insertText' }));
  };

  FF.key = (el, key) => {
    const code = key === 'Enter' ? 13 : key === 'Escape' ? 27 : key === 'ArrowDown' ? 40 : 0;
    for (const t of ['keydown', 'keypress', 'keyup']) {
      el.dispatchEvent(new KeyboardEvent(t, { key, code: key, keyCode: code, which: code, bubbles: true, cancelable: true }));
    }
  };

  FF.realClick = (el) => {
    const o = { bubbles: true, cancelable: true, view: window };
    el.dispatchEvent(new PointerEvent('pointerdown', o));
    el.dispatchEvent(new MouseEvent('mousedown', o));
    el.dispatchEvent(new PointerEvent('pointerup', o));
    el.dispatchEvent(new MouseEvent('mouseup', o));
    el.dispatchEvent(new MouseEvent('click', o));
  };

  // A list that is fading out is closed, even if it is still on screen.
  const CLOSING = '[class*="slide-up-leave"], [class*="slide-down-leave"], [class*="zoom-big-leave"], [class*="fade-leave"], [class*="dropdown-hidden"]';
  FF.visibleOptions = () =>
    [...document.querySelectorAll('[role="option"], [data-automation-id="promptOption"], [data-automation-id="menuItem"], [class*="select-item-option"], [class*="select-option"], [class*="select__list__item"], [class*="dropdown-menu-item"], [class*="tree__node__label"], [class*="tree-node-content-wrapper"]')]
      .filter((o) => { const r = o.getBoundingClientRect(); return r.width > 2 && r.height > 2 && o.textContent.trim() && !o.querySelector('input:not([type=checkbox]):not([type=radio]), select'); })
      // Not the chips of values already chosen ("India (+91)"), and only the innermost element: that is the one that takes clicks.
      .filter((o, i, all) => FF.isVisible(o) && !isOurs(o) && !o.closest(CLOSING) && !o.closest('[data-automation-id="selectedItem"], [data-automation-id="selectedItemList"]') &&
        !all.some((x) => x !== o && o.contains(x)));

  // ---- highlighting ----
  function ensureStyle() {
    if (document.getElementById('ff-style')) return;
    const s = document.createElement('style');
    s.id = 'ff-style';
    s.textContent = `
      [data-ff="ok"]{outline:2px solid #16a34a !important;outline-offset:2px !important}
      [data-ff="check"]{outline:2px dashed #d98a00 !important;outline-offset:2px !important;background-color:rgba(255,176,32,.12) !important}
      [data-ff="miss"]{outline:3px solid #dc2646 !important;outline-offset:2px !important;background-color:rgba(220,38,70,.06) !important}`;
    (document.head || document.documentElement).appendChild(s);
  }

  // Marks are an attribute, not a class: sites rewrite their class names and would wipe them.
  // Green and yellow stay when you run Bharo again; red is worked out anew.
  FF.clearMarks = () => document.querySelectorAll('[data-ff="miss"]').forEach((n) => n.removeAttribute('data-ff'));

  FF.mark = (el, status) => {
    ensureStyle();
    let target = el;
    if (el.type === 'radio' || el.type === 'checkbox' || el.type === 'file' || !FF.isVisible(el)) {
      target = el.closest('fieldset, [role="radiogroup"], [data-automation-id^="formField"]') || el.parentElement || el;
    }
    target = target.closest('[data-automation-id="dateInputWrapper"]') || (el.tagName === 'INPUT' && el.closest('[class*="select"]') && FF.selectBox(el)) || target;
    if (status === 'ok' && target.matches('[data-ff="check"], [data-ff="miss"]')) return; // month + year share one box: keep the warning
    target.setAttribute('data-ff', status);
  };

  const CARD_CSS = `
    .card{box-sizing:border-box;width:300px;background:#fff;color:#2b2024;border:1px solid #cf5f7f;border-radius:3px;box-shadow:0 6px 22px rgba(90,20,45,.28);
      font:15px/1.4 Bahnschrift,"DIN Next","Avenir Next",Roboto,"Noto Sans",sans-serif}
    .top{display:flex;align-items:center;gap:8px;padding:7px 6px 7px 12px;background:#f8c9d5;font-weight:600;font-size:16px}
    svg{width:20px;height:20px;flex:none}
    button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;text-align:left}
    button:focus-visible{outline:3px solid #1b2f9f;outline-offset:-1px}
    .close{margin-left:auto;width:32px;height:28px;font-size:20px;line-height:1;text-align:center}
    p{margin:0;padding:9px 12px}
    .soft{color:#6b565d;font-size:13.5px}
    .count{display:flex;align-items:center;gap:9px;width:100%;padding:7px 12px}
    .count b{min-width:1em;font-weight:600}
    .count span{color:#2b2024}
    .count u{margin-left:auto;color:#1b2f9f;text-underline-offset:3px}
    .count:hover{background:#fdeef2}
    .count i{flex:none;box-sizing:border-box;width:15px;height:15px;border:2px solid;border-radius:50%}
    .ok{color:#17693a}.check{color:#8a5200}.miss{color:#b3211a}
    .ok i{background:currentColor}.check i{background:linear-gradient(90deg,currentColor 50%,transparent 50%)}
    ul{margin:2px 0 0;padding:0 12px 4px 36px;list-style:none;font-size:13.5px;max-height:150px;overflow:auto}
    li{padding:3px 0;overflow-wrap:anywhere}
    .count+.soft,ul+.soft{border-top:1px solid #f0bccb;margin-top:6px}`;
  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const logo = () => {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 96 96');
    for (const [tag, at] of [
      ['path', { fill: '#1b2f9f', d: 'M17 12h36a21 21 0 0 1 14.500 36.200A22 22 0 0 1 58 84H17z' }],
      ['circle', { cx: 50, cy: 32, r: 9, fill: '#fff' }],
      ['circle', { cx: 54, cy: 63, r: 13, fill: '#fff' }],
      ['circle', { cx: 54, cy: 63, r: 7.5, fill: '#1b2f9f' }],
    ]) {
      const n = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(at)) n.setAttribute(k, v);
      svg.append(n);
    }
    return svg;
  };

  // The message card. It lives in a closed shadow root, so the site's styles cannot touch it and Bharo never fills it.
  FF.card = (title, nodes, ms) => {
    let host = document.getElementById('ff-toast');
    if (!host || !host._root) {
      if (host) host.remove();
      host = make('div');
      host.id = 'ff-toast';
      host.style.cssText = 'all:initial;position:fixed;top:16px;right:16px;z-index:2147483647';
      host._root = host.attachShadow({ mode: 'closed' });
      document.body.appendChild(host);
    }
    const style = make('style', '', CARD_CSS);
    const card = make('div', 'card');
    card.setAttribute('role', 'status');
    const top = make('div', 'top');
    const close = make('button', 'close', '×');
    close.setAttribute('aria-label', 'Close');
    close.onclick = () => host.remove();
    top.append(logo(), title, close);
    card.append(top, ...nodes);
    host._root.replaceChildren(style, card);
    clearTimeout(host._h);
    if (ms) host._h = setTimeout(() => host.remove(), ms);
    return card;
  };

  FF.toast = (text, ms = 7000) => FF.card('Bharo', [make('p', '', text)], ms);

  // Clicking a count walks through the boxes behind it.
  const jump = (status) => {
    let at = -1;
    return () => {
      const all = [...document.querySelectorAll(`[data-ff="${status}"]`)].filter(FF.isVisible);
      if (!all.length) return;
      at = (at + 1) % all.length;
      all[at].scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      const box = all[at].matches('input, select, textarea, button') ? all[at] : all[at].querySelector('input, select, textarea, button');
      if (box) box.focus({ preventScroll: true });
    };
  };

  FF.resultCard = (s, where) => {
    const nodes = [];
    if (where) nodes.push(make('p', 'soft', where));
    if (!s.ok && !s.check && s.kept) nodes.push(make('p', '', `${s.kept} boxes were already filled, so nothing was changed.`));
    for (const [key, n, label] of [['ok', s.ok, 'filled'], ['check', s.check, 'filled, please check'], ['miss', s.miss, s.miss === 1 ? 'needs you' : 'need you']]) {
      if (!n) continue;
      const t = make('button', `count ${key}`);
      t.append(make('i'), make('b', '', n), make('span', '', label));
      if (key !== 'ok') t.append(make('u', '', 'Show'));
      t.onclick = jump(key);
      nodes.push(t);
    }
    const notes = [...s.wrong.map((w) => `Is this right? ${w}`), ...s.why];
    if (notes.length) {
      const ul = make('ul');
      ul.append(...notes.map((w) => make('li', '', w)));
      nodes.push(ul);
    }
    nodes.push(make('p', 'soft', 'Nothing was submitted. Read it through, then press Next yourself.'));
    return FF.card('Bharo', nodes, s.check || s.miss || notes.length ? 60000 : 9000);
  };

  FF.isOurs = isOurs;
})();
