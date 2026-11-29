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

})();
