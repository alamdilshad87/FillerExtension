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

})();
