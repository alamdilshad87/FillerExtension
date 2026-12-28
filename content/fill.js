// Filling engine: works on any site; Workday-style widgets (listbox buttons, prompts, date segments) included.
(() => {
  const FF = (window.FF = window.FF || {});

  const TEXT_TYPES = new Set(['', 'text', 'email', 'tel', 'number', 'url', 'date', 'month']);

  const isPicker = (el) => !!el.closest('[class*="picker" i], [class*="calendar" i]') || (el.readOnly && !!el.closest('[class*="date" i]')) ||
    (el.readOnly && /\bdate\b/.test(FF.labelOf(el).text));

  // Collect controls in document order. Radios are grouped.
  FF.collectControls = () => {
    const out = [];
    const radioGroups = new Map();
    const sel = 'input, select, textarea, button[aria-haspopup="listbox"], [role="combobox"]:not(input)';
    for (const el of document.querySelectorAll(sel)) {
      if (FF.isOurs(el) || el.disabled) continue;
      const tag = el.tagName;
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (tag === 'INPUT' && type === 'file') { out.push({ type: 'file', el }); continue; }
      if (!FF.isVisible(el) && !(tag === 'INPUT' && (type === 'radio' || type === 'checkbox'))) continue;
      if (tag === 'INPUT') {
        if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'image' || type === 'reset' || type === 'password') continue;
        const inSelect = !!el.closest('[role="combobox"], [class*="select__"], [class*="select-selector"], [class*="select-selection"]');
        if (type === 'search' && !inSelect && el.getAttribute('role') !== 'combobox') continue; // a site search box
        const isDate = isPicker(el);
        if (el.readOnly && !el.getAttribute('aria-haspopup') && !inSelect && !isDate) continue;
        if (type === 'radio') {
          const key = el.name || (el.closest('fieldset, [role="radiogroup"]') || el.parentElement.parentElement);
          if (!radioGroups.has(key)) { const g = { type: 'radio', els: [] }; radioGroups.set(key, g); out.push(g); }
          radioGroups.get(key).els.push(el);
          continue;
        }
        if (type === 'checkbox') { out.push({ type: 'checkbox', el }); continue; }
        if (!TEXT_TYPES.has(type) && type !== 'search') continue;
        const combo = el.getAttribute('role') === 'combobox' || el.getAttribute('data-uxi-widget-type') === 'selectinput' || el.getAttribute('aria-autocomplete') === 'list' || (inSelect && !isDate);
        out.push({ type: combo ? 'combo' : 'text', el });
      } else if (tag === 'TEXTAREA') {
        if (!el.readOnly) out.push({ type: 'text', el });
      } else if (tag === 'SELECT') {
        out.push({ type: 'select', el });
      } else {
        if ([...el.querySelectorAll('input, select')].some((x) => FF.isVisible(x) && x.type !== 'hidden')) continue; // the inner input is handled instead
        out.push({ type: 'listbox', el });
      }
    }
    for (const g of radioGroups.values()) g.el = g.els[0];
    return out;
  };

  // Question text of a radio group, and labels of its options.
  function radioInfo(els) {
    const optLabel = (r) => {
      if (r.id) { const l = document.querySelector(`label[for="${CSS.escape(r.id)}"]`); if (l) return l.innerText; }
      const pl = r.closest('label'); if (pl) return pl.innerText;
      if (r.getAttribute('aria-label')) return r.getAttribute('aria-label');
      const n = r.nextElementSibling; if (n) return n.innerText || n.textContent;
      return r.value;
    };
    const options = els.map((r) => (optLabel(r) || r.value || '').trim());
    let anc = els[0].parentElement;
    while (anc && !els.every((r) => anc.contains(r))) anc = anc.parentElement;
    let q = '';
    const box = els[0].closest('fieldset, [role="radiogroup"]');
    if (box) {
      const lg = box.querySelector('legend');
      if (lg) q = lg.innerText;
      else if (box.getAttribute('aria-labelledby')) {
        const n = document.getElementById(box.getAttribute('aria-labelledby').split(' ')[0]);
        if (n) q = n.innerText;
      } else if (box.getAttribute('aria-label')) q = box.getAttribute('aria-label');
    }
    if (!q && anc) q = FF.precedingText(anc);
    if (!q && anc && anc.parentElement) {
      const lab = anc.parentElement.querySelector(':scope > label, :scope > legend');
      if (lab && !els.some((r) => lab.contains(r))) q = lab.innerText;
    }
    if (!q && anc) {
      const optSet = new Set(options.map(FF.norm));
      q = (anc.innerText || '').split('\n').map((s) => s.trim()).find((s) => s && !optSet.has(FF.norm(s))) || '';
    }
    const raw = q.replace(/\s+/g, ' ').replace(/\*/g, '').trim();
    return { label: { raw, text: raw.toLowerCase(), hint: FF.norm(els[0].name || '') }, options };
  }

  // Chips of chosen values: Workday prompts and react-select show them beside an empty input.
  const chips = (el) => {
    const box = el.closest('[data-automation-id="multiSelectContainer"], [data-automation-id^="formField"], [class*="control"], [class*="select__selector"], [class*="select-selector"], [class*="select-selection"]');
    return box ? [...box.querySelectorAll('[class*="single-value"], [class*="singleValue"], [class*="multi-value"], [class*="multiValue"], [class*="selection-item"], [class*="selected-value"], [data-automation-id="selectedItem"]')] : [];
  };
  // Workday search prompt: only a picked option counts, typed text is thrown away.
  const isPrompt = (el) => el.getAttribute('data-uxi-widget-type') === 'selectinput' || !!el.closest('[data-automation-id="multiSelectContainer"]');

  // What a dropdown shows as chosen, not counting text typed into it.
  const chosen = (el) => {
    const c = chips(el)[0];
    if (c) return (c.innerText || c.textContent).trim();
    const box = FF.selectBox(el);
    if (!box) return '';
    const copy = box.cloneNode(true);
    copy.querySelectorAll('[class*="placeholder"], [class*="dropdown"], [class*="list"], [aria-hidden="true"], svg, style').forEach((n) => n.remove());
    return FF.isPlaceholder(copy.textContent) ? '' : copy.textContent.trim();
  };

  // What the control shows now ('' = nothing chosen yet).
  FF.currentText = (ctl) => {
    const el = ctl.el.isConnected ? ctl.el : document.getElementById(ctl.el.id) || ctl.el;
    const real = (t) => (FF.isPlaceholder(t) ? '' : String(t).trim());
    if (ctl.type === 'combo') return chosen(el) || String(el.value || '').trim();
    if (ctl.type === 'select') { const o = el.options[el.selectedIndex]; return o && el.value ? real(o.text) : ''; }
    if (ctl.type === 'listbox') return real(el.innerText || el.textContent || el.getAttribute('aria-label'));
    if (FF.dateSegment(el)) return partValue(el);
    return String(el.value || '').trim();
  };
  const isEmpty = (ctl) => {
    if (ctl.type === 'radio') return !ctl.els.some((r) => r.checked);
    if (ctl.type === 'checkbox' || ctl.type === 'file') return true;
    return !FF.currentText(ctl);
  };

  // ---- Workday date parts: <input role="spinbutton"> for month, day, year ----
  function partValue(el) {
    const v = String(el.value || '').trim() || el.getAttribute('aria-valuenow') || '';
    return Number(v) > 0 ? v : '';
  }
  async function setDatePart(el, v) {
    const done = () => Number(partValue(el)) === Number(v);
    FF.setValue(el, v);
    await FF.sleep(60);
    if (done()) return true;
    // Some versions ignore a set value and only listen to typing.
    FF.focus(el);
    el.select();
    document.execCommand('insertText', false, v);
    await FF.sleep(60);
    FF.blur(el);
    await FF.sleep(60);
    return done();
  }

  // Date boxes with a calendar that also accept typing: type, confirm with Enter, leave, and see if it stayed.
  async function typeDate(el, iso) {
    const v = el.placeholder && /[ymd]{2}/i.test(el.placeholder) ? FF.formatDate(iso, el, '').value : iso;
    FF.typeValue(el, v);
    await FF.sleep(80);
    FF.key(el, 'Enter');
    await FF.sleep(120);
    FF.blur(el);
    await FF.sleep(200);
    return el.value === v;
  }

  // ---- popup lists ----
  // Options of this dropdown only, when the page says which list belongs to it.
  // Options that were already on screen before this dropdown was opened belong to another question: never pick those.
  const foreign = new WeakMap();
  async function beforeOpen(el) {
    foreign.delete(el);
    if (!FF.visibleOptions().length) return;
    FF.realClick(document.body);
    for (let t = 0; t < 4 && FF.visibleOptions().length; t++) await FF.sleep(100);
    foreign.set(el, new Set(FF.visibleOptions()));
  }
  const optionsFor = (el) => {
    const id = el.getAttribute('aria-controls') || el.getAttribute('aria-owns');
    const list = id && document.getElementById(id);
    const not = foreign.get(el);
    const all = FF.visibleOptions().filter((o) => !not || !not.has(o));
    const own = list ? all.filter((o) => list.contains(o)) : [];
    const shown = list && list.getBoundingClientRect().height > 2; // some sites keep an invisible copy of the list
    return own.length || (shown && list.getAttribute('role') === 'listbox') ? own : all;
  };
  const textOf = (o) => o.getAttribute('data-automation-label') || o.innerText || o.textContent;
  // Lists load from the server: wait until options are there and have stopped changing.
  async function waitOptions(el, ms, stop) {
    let last = '';
    for (let t = 0; t < ms; t += 120) {
      await FF.sleep(120);
      if (stop && stop()) return [];
      const opts = optionsFor(el);
      const sig = opts.map(textOf).join('|');
      if (opts.length && sig === last) return opts;
      last = sig;
    }
    return optionsFor(el);
  }
  // Workday versions differ in what opens a dropdown: a click, a full mouse press, or a key.
  async function openList(el) {
    el.scrollIntoView({ block: 'center' });
    const ways = [() => el.click(), () => FF.realClick(el), () => FF.key(el, 'ArrowDown'), () => FF.key(el, 'Enter')];
    for (const open of ways) {
      FF.focus(el);
      open();
      let opts = await waitOptions(el, 1200);
      if (!opts.length && el.getAttribute('aria-expanded') === 'true') opts = await waitOptions(el, 2500); // open, still loading
      if (opts.length) return opts;
    }
    return [];
  }
  async function chooseOption(opt, done) {
    const row = opt.closest('[role="option"]') || opt;
    const ways = [() => opt.click(), () => FF.realClick(opt), () => FF.realClick(row), () => { row.focus(); FF.key(row, 'Enter'); }];
    for (const pick of ways) {
      if (!opt.isConnected) break;
      pick();
      for (let t = 0; t < 8; t++) { if (done()) return true; await FF.sleep(100); }
    }
    return done();
  }
  // Long lists only draw the rows in view: scroll through them until the answer shows up.
  async function scrollFind(el, value, kind) {
    const first = optionsFor(el)[0];
    let box = first && first.parentElement;
    while (box && box !== document.body && box.scrollHeight <= box.clientHeight + 8) box = box.parentElement;
    if (!box || box === document.body) return null;
    for (let n = 0; n < 60; n++) {
      const was = box.scrollTop;
      box.scrollTop = was + Math.max(40, box.clientHeight * 0.7);
      box.dispatchEvent(new Event('scroll'));
      await FF.sleep(90);
      const opts = optionsFor(el);
      const i = FF.pickOption(opts.map(textOf), value, kind);
      if (i >= 0) return opts[i];
      if (box.scrollTop <= was) return null; // the end
    }
    return null;
  }
  async function closeList(el) {
    if (!optionsFor(el).length) return;
    FF.key(el, 'Escape');
    FF.blur(el);
    await FF.sleep(150);
    if (optionsFor(el).length) { FF.realClick(document.body); await FF.sleep(150); }
  }

  // Search prompt: type, Enter, pick. Tries the profile's wording first, then its known other names.
  const notFound = new WeakMap(); // the second pass does not repeat a search that found nothing
  async function searchPrompt(el, value) {
    if (notFound.get(el) === String(value)) return false;
    const before = chips(el).length;
    const picked = () => chips(el).length > before;
    const first = String((Array.isArray(value) ? value : [value]).filter(Boolean)[0]);
    const group = FF.SYN.find((g) => g.some((s) => FF.norm(s) === FF.norm(first))) || [];
    const terms = [...new Set([first, ...(Array.isArray(value) ? value : []), ...group.filter((s) => s.length > 3)])].slice(0, 5);
    for (const term of terms) {
      FF.realClick(el);
      FF.typeValue(el, term);
      await FF.sleep(150);
      const stale = new Set(optionsFor(el));
      FF.key(el, 'Enter');
      await FF.sleep(400);
      // A single hit is chosen by Workday itself. Old options may still be shown while it searches.
      let opts = await waitOptions(el, 1800, picked);
      if (opts.length && opts.every((o) => stale.has(o))) { await FF.sleep(500); opts = optionsFor(el); }
      if (picked()) return true;
      const i = FF.pickOption(opts.map(textOf), [first, term], 'choice', 70);
      if (i >= 0) {
        FF.realClick(opts[i]);
        for (let t = 0; t < 10 && !picked(); t++) await FF.sleep(100);
        if (picked()) { await closeList(el); return true; }
      }
    }
    FF.typeValue(el, '');
    await closeList(el);
    notFound.set(el, String(value));
    return false;
  }

  // Value for a field definition, adapted to the kind of control.
  async function applyValue(ctl, field, value, label, profile, entry) {
    const el = ctl.el;
    const kind = field.kind;
    let sure = !field.check;

    // ---- dates ----
    if (kind === 'date' || kind === 'month' || kind === 'year') {
      const iso = String(value);
      if (ctl.type === 'text') {
        const seg = FF.dateSegment(el);
        const [y, m, d] = iso.split('-');
        if (seg) {
          return { ok: await setDatePart(el, seg === 'month' ? m : seg === 'day' ? (d || '01') : y), sure };
        }
        if (isPicker(el) && el.type !== 'date' && el.type !== 'month') {
          if (!el.readOnly && await typeDate(el, iso)) return { ok: true, sure };
          if (await FF.pickDate(el, iso)) return { ok: true, sure };
          if (el.readOnly) return { ok: false, why: 'pick this date by hand' };
        }
        if ((kind === 'year' && !/\bdate\b/.test(label.text)) || /^\s*yyyy\s*$/i.test(el.placeholder || '') || el.maxLength === 4) {
          FF.setValue(el, y);
          return { ok: true, sure };
        }
        const f = FF.formatDate(iso, el, label.text, profile.other && profile.other.dateFormat);
        FF.setValue(el, f.value);
        return { ok: true, sure: sure && f.sure };
      }
      if (ctl.type === 'select') {
        const texts = [...el.options].map((o) => o.text);
        const idx = kind === 'year' ? FF.pickYear(texts, iso)
          : FF.pickOption(texts, FF.datePartCands(iso, FF.selectDatePart(texts) || 'year'), 'choice');
        if (idx < 0) return { ok: false };
        FF.setValue(el, el.options[idx].value);
        return { ok: true, sure };
      }
      value = iso;
    }

    // ---- free text ----
    if (ctl.type === 'text') {
      let v = value;
      if (Array.isArray(v)) v = v[0];
      if (el.type === 'date' && !/^\d{4}-\d\d-\d\d$/.test(v)) return { ok: false }; // e.g. "Immediate" in a date picker
      if (kind === 'skills' && Array.isArray(profile.other.skills)) v = profile.other.skills.join(', ');
      if (el.type === 'number') {
        v = String(v).replace(/[^0-9.]/g, '');
        if (!v) return { ok: false }; // e.g. "Negotiable" in a numbers-only box
      }
      if (kind === 'eeo' && v === 'decline') v = 'Prefer not to say';
      if (kind === 'long' && el.maxLength > 0 && String(v).length > el.maxLength) return { ok: false };
      if (kind === 'yesno' || kind === 'eeo') v = String(v).replace(/^./, (c) => c.toUpperCase());
      FF.setValue(el, String(v));
      return { ok: !!el.value, sure };
    }

    // ---- native dropdown ----
    if (ctl.type === 'select') {
      const texts = [...el.options].map((o) => o.text);
      const idx = FF.pickOption(texts, value, kind);
      if (idx < 0) return { ok: false };
      FF.setValue(el, el.options[idx].value);
      return { ok: true, sure };
    }

    // ---- radio buttons ----
    if (ctl.type === 'radio') {
      const idx = FF.pickOption(ctl.options, value, kind);
      if (idx < 0) return { ok: false };
      const r = ctl.els[idx];
      r.click();
      if (!r.checked) FF.realClick(r.closest('label') || r);
      return { ok: true, sure };
    }

    // ---- checkbox (only "I currently work here"-type booleans) ----
    if (ctl.type === 'checkbox') {
      if (kind !== 'bool') return { ok: false };
      if (!!value === el.checked) return { ok: false, skip: true }; // already right, nothing to report
      el.click();
      return { ok: el.checked === !!value, sure };
    }

    if (ctl.type === 'listbox' || ctl.type === 'combo') await beforeOpen(el);

    // ---- custom dropdown (Workday "Select One" buttons, ARIA comboboxes) ----
    if (ctl.type === 'listbox') {
      const opts = await openList(el);
      if (!opts.length) return { ok: false, why: 'the list did not open' };
      const idx = FF.pickOption(opts.map(textOf), value, kind);
      if (idx < 0) { FF.key(document.activeElement || el, 'Escape'); await closeList(el); return { ok: false, why: `no option fits your answer (${opts.map(textOf).filter((t) => !FF.isPlaceholder(t)).slice(0, 4).join(' / ')})` }; }
      if (await chooseOption(opts[idx], () => !isEmpty(ctl))) return { ok: true, sure };
      await closeList(el);
      return { ok: false, why: 'the option could not be clicked' };
    }

    // ---- type-ahead / searchable prompt (Workday school, field of study, skills, react-select) ----
    if (ctl.type === 'combo') {
      if (isPrompt(el) && !['skills', 'yesno', 'eeo', 'years', 'year', 'long'].includes(kind)) {
        if (await searchPrompt(el, value)) return { ok: true, sure };
        return { ok: false };
      }
      if (kind !== 'skills') {
        // Look at the full list first: typing "male" would also leave "Female" in a filtered list.
        FF.realClick(el);
        FF.focus(el);
        await FF.sleep(300);
        if (!optionsFor(el).length) { FF.key(el, 'ArrowDown'); await FF.sleep(300); }
        const all = optionsFor(el);
        const i = FF.pickOption(all.map((o) => o.innerText || o.textContent), value, kind);
        const hit = i >= 0 ? all[i] : el.readOnly ? await scrollFind(el, value, kind) : null;
        if (hit) {
          if (await chooseOption(hit, () => !isEmpty(ctl))) { await closeList(el); return { ok: true, sure }; } // lists for several answers stay open
          await closeList(el);
          return { ok: false, why: 'the option could not be clicked' };
        }
        if (el.readOnly) {
          await closeList(el);
          return { ok: false, why: all.length ? `no option fits your answer (${all.map(textOf).slice(0, 4).join(' / ')})` : 'the list did not open' };
        }
        // Fixed answers are never typed in: leave the question for you.
        if (['yesno', 'eeo', 'years', 'year', 'long'].includes(kind)) { FF.key(el, 'Escape'); FF.blur(el); return { ok: false }; }
      }
      const vals = kind === 'skills'
        ? (Array.isArray(value) ? value : String(value).split(',')).map((s) => s.trim()).filter(Boolean).slice(0, 10)
        : (Array.isArray(value) ? value : [value]).filter(Boolean).slice(0, 4);
      let any = false;
      if (isPrompt(el)) {
        for (const v of vals) any = (await searchPrompt(el, v)) || any;
        return { ok: any, sure: false };
      }
      for (const v of vals) {
        FF.typeValue(el, String(v));
        await FF.sleep(250);
        // Enter starts a Workday search, but in other lists it would pick the first option blindly.
        if (!optionsFor(el).length) FF.key(el, 'Enter');
        await FF.sleep(900);
        const opts = optionsFor(el);
        const idx = FF.pickOption(opts.map((o) => o.innerText || o.textContent), v, 'choice');
        if (idx >= 0) {
          const box = FF.selectBox(el), before = chosen(el);
          FF.realClick(opts[idx]);
          await FF.sleep(400);
          // Believe it only when the box shows a choice.
          for (let t = 0; box && kind !== 'skills' && t < 8 && chosen(el) === before; t++) await FF.sleep(100);
          if (!box || kind === 'skills' || chosen(el) !== before) any = true;
          if (any && kind !== 'skills') break; // one answer is enough, the others are second choices
        }
        else if (kind === 'skills') { FF.typeValue(el, ''); }
      }
      if (kind === 'skills') return { ok: any, sure: false };
      if (any) { await closeList(el); return { ok: true, sure }; }
      await closeList(el);
      FF.blur(el);
      await FF.sleep(200);
      // Boxes that accept free text keep it; real dropdowns drop it again.
      if (el.type === 'search' && FF.selectBox(el) && !chosen(el) && el.value) FF.typeValue(el, ''); // typed text only, nothing chosen
      return isEmpty(ctl) ? { ok: false, why: 'your answer is not in the list' } : { ok: true, sure: false };
    }

    return { ok: false };
  }

  // ---- resume upload ----
  const uploaded = new WeakSet();
  async function uploadResume(el, profile) {
    const r = profile.resume;
    if (!profile.other || profile.other.attachResume !== 'yes') return null; // you upload the version made for each job
    if (!r || !r.dataUrl || uploaded.has(el) || (el.files && el.files.length)) return null;
    const near = `${FF.labelOf(el).text} ${(el.closest('[data-automation-id^="formField"], section, fieldset') || el.parentElement || {}).innerText || ''} ${el.accept || ''}`.toLowerCase();
    if (/cover letter|photo|picture|image|transcript|certificate|signature/.test(near) && !/resume|cv/.test(near)) return null;
    const isWorkday = !!document.querySelector('[data-automation-id="file-upload-input-ref"]');
    if (!/resume|cv|curriculum|pdf|upload|attach/.test(near) && !isWorkday) return null;
    // A file name is already shown on the page: leave that resume alone.
    if (document.querySelector('[data-automation-id="file-upload-item"]') || /[\w)\]-]\.(pdf|docx?)\b/i.test(document.body.innerText)) return null;
    const blob = await (await fetch(r.dataUrl)).blob();
    const file = new File([blob], r.name || 'resume.pdf', { type: r.type || blob.type || 'application/pdf' });
    const dt = new DataTransfer();
    dt.items.add(file);
    el.files = dt.files;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    uploaded.add(el);
    return true;
  }

  // Workday reads your resume and sometimes guesses wrong (M.Tech for B.Tech). Degree and dates only.
  function disagrees(ctl, field, entry, profile, label) {
    if (!/^(e\.(degree|from|to)|w\.(from|to)|phoneCode)$/.test(field.key)) return null;
    const want = field.get(profile, FF.buildCtx(profile, entry), ctl.el, label);
    const now = FF.currentText(ctl);
    if (!want || !String(want)) return null;
    if (field.key === 'e.degree') return FF.pickOption([now], want, 'choice') < 0 ? `Degree says "${now}", your profile says "${want[0]}"` : null;
    if (field.key === 'phoneCode') {
      const digits = (s) => String(s).replace(/\D/g, '');
      return digits(now) && digits(want[0]) && digits(now) !== digits(want[0]) ? `Country code is ${now}, your profile says ${want[0]}` : null;
    }
    const seg = FF.dateSegment(ctl.el);
    const [y, m] = String(want).split('-');
    const part = seg === 'year' ? y : seg === 'month' ? m : null;
    return part && Number(part) !== Number(now) ? `${label.raw || 'Date'}: ${seg} is ${now}, your profile says ${part}` : null;
  }

  // Main pass over the page.
  FF.fillPage = async (profile, { countMiss = true } = {}) => {
    const stats = { ok: 0, check: 0, miss: 0, kept: 0, wrong: [], why: [] };
    const controls = FF.collectControls();
    FF.hasInternships = FF.sectionTitles().some((t) => t.type === 'internship');
    const blocks = FF.findBlocks(controls);
    let resumeDone = false;

    for (const ctl of controls) {
      try {
        if (!ctl.el.isConnected) continue;

        if (ctl.type === 'file') {
          if (resumeDone) continue;
          const r = await uploadResume(ctl.el, profile);
          if (r) { resumeDone = true; stats.check++; FF.mark(ctl.el, 'check'); }
          continue;
        }

        let label;
        if (ctl.type === 'radio') {
          const info = radioInfo(ctl.els);
          label = info.label;
          ctl.options = info.options;
        } else {
          label = FF.labelOf(ctl.el);
        }
        const entry = FF.entryContext(ctl.el);
        if (entry && entry.key) entry.index = FF.resolveEntry(entry, profile, blocks);
        const required = label.starred || FF.isRequired(ctl.el, label.raw);
        let field = FF.matchField(label, entry);
        let value;

        if (field && field.kind === 'skip') continue;
        if (field && field.kind === 'flag') {
          if (ctl.type === 'checkbox' && !ctl.el.checked) FF.mark(ctl.el, 'check');
          continue;
        }
        if (ctl.type === 'checkbox' && (!field || field.kind !== 'bool')) continue;
        if (!isEmpty(ctl)) { // never overwrite what's already there, but say so if your profile disagrees
          if (field && ctl.type !== 'checkbox') stats.kept++;
          const w = countMiss && field && disagrees(ctl, field, entry, profile, label);
          if (w) { stats.wrong.push(w); FF.mark(ctl.el, 'miss'); }
          continue;
        }

        if (field) {
          const c = FF.buildCtx(profile, entry);
          value = field.get(profile, c, ctl.el, label);
        }
        if (!field || value == null || value === '' || (Array.isArray(value) && !value.filter(Boolean).length)) {
          const ans = FF.findAnswer(label.raw, profile.answers);
          if (ans) {
            field = { key: 'answer', kind: ctl.type === 'text' ? 'text' : 'choice', check: true };
            value = ans.a;
          } else {
            if (countMiss && required && ctl.type !== 'checkbox') { stats.miss++; stats.why.push(`${label.raw.slice(0, 60) || '(no question text found)'}: ${field ? 'empty in your profile, add it there' : 'new question, type this one yourself'}`); FF.mark(ctl.el, 'miss'); }
            continue;
          }
        }

        const res = await applyValue(ctl, field, value, label, profile, entry);
        if (res.ok) {
          const st = res.sure ? 'ok' : 'check';
          stats[st]++;
          FF.mark(ctl.el, st);
        } else if (!res.skip && countMiss && required) {
          stats.miss++;
          stats.why.push(`${label.raw.slice(0, 60)}: ${res.why || 'could not be filled'}`);
          FF.mark(ctl.el, 'miss');
        }
      } catch (e) {
        console.warn('[Bharo] field error', e);
      }
    }
    return stats;
  };

  // ---- AI drafts: long questions nothing else can answer ----
  // Facts about you must come from your profile or from you, never from the AI.
  const NO_AI = /salary|\bctc\b|compensation|\bpay\b|visa|sponsor|authori[sz]|permit|citizen|nationalit|passport|disab|medical|health|accommodat|adjustment|veteran|military|gender|\brace\b|ethnic|religio|\bcaste\b|orientation|pronoun|criminal|convict|arrest|lawsuit|relative|family|\bage\b|birth|notice period|signature|full name|reference|how many|years of|number of|if (yes|other|you (selected|answered))|government|agreement|password/;
  const drafts = new Map();
  let nextId = 1;
  FF.openQuestions = (profile) => {
    drafts.clear();
    const out = [];
    for (const ctl of FF.collectControls()) {
      if (ctl.type !== 'text' || !['', 'text', 'textarea'].includes(ctl.el.getAttribute('type') || (ctl.el.tagName === 'TEXTAREA' ? 'textarea' : ''))) continue;
      if (!isEmpty(ctl)) continue;
      const label = FF.labelOf(ctl.el);
      if (label.raw.length < 15 || NO_AI.test(label.text)) continue;
      if (ctl.el.tagName !== 'TEXTAREA' && !/\?|^(describe|tell|explain|share|why|what|how)\b/.test(label.text)) continue;
      if (FF.matchField(label, FF.entryContext(ctl.el)) || FF.findAnswer(label.raw, profile.answers)) continue;
      const id = nextId++;
      drafts.set(id, { el: ctl.el, last: '' });
      out.push({ id, q: label.raw, max: ctl.el.maxLength > 0 ? ctl.el.maxLength : 0 });
    }
    return out;
  };
  FF.insertDraft = ({ id, text }) => {
    const d = drafts.get(id);
    if (!d || !d.el.isConnected) return { error: 'The page changed. Find the questions again.' };
    if (d.el.value.trim() && d.el.value !== d.last) return { error: 'That box already has your own text, so I left it alone.' };
    if (d.el.maxLength > 0 && text.length > d.el.maxLength) return { error: `Too long: this box allows ${d.el.maxLength} characters.` };
    FF.setValue(d.el, text);
    d.last = d.el.value;
    FF.mark(d.el, 'check');
    d.el.scrollIntoView({ block: 'center' });
    return { ok: true };
  };

  // Collect answers you typed for questions the profile doesn't cover (for the answer bank).
  FF.collectAnswers = () => {
    const out = [];
    for (const ctl of FF.collectControls()) {
      if (ctl.type === 'file' || ctl.type === 'checkbox') continue;
      let label, val = '';
      if (ctl.type === 'radio') {
        const info = radioInfo(ctl.els);
        label = info.label;
        const i = ctl.els.findIndex((r) => r.checked);
        if (i >= 0) val = info.options[i];
      } else {
        label = FF.labelOf(ctl.el);
        if (ctl.type === 'select') { const o = ctl.el.options[ctl.el.selectedIndex]; val = o && !FF.isPlaceholder(o.text) ? o.text : ''; }
        else if (ctl.type === 'listbox') { const t = (ctl.el.innerText || '').trim(); val = FF.isPlaceholder(t) ? '' : t; }
        else val = ctl.el.value;
      }
      val = String(val || '').trim();
      if (!val || label.raw.length < 4) continue;
      if (FF.dateSegment(ctl.el)) continue;
      const f = FF.matchField(label, FF.entryContext(ctl.el));
      if (f && !f.ask) continue; // already covered by your profile
      out.push({ q: label.raw, a: val });
    }
    return out;
  };
})();
