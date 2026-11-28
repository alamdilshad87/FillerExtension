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

})();
