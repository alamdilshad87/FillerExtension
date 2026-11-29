// Calendar popups: opens one, finds the year and month (and day) in it and clicks them like a person would.
(() => {
  const FF = (window.FF = window.FF || {});

  const enabled = (n) => !n.closest('[disabled], [aria-disabled="true"], [class*="disabled"]');
  const yearOf = (t) => (t.trim().match(/^((?:19|20)\d\d)\s*年?$/) || [])[1];
  const monthOf = (t) => {
    t = t.trim().toLowerCase();
    const n = t.match(/^(\d{1,2})\s*月?$/);
    if (n) return +n[1] >= 1 && +n[1] <= 12 ? +n[1] : 0;
    return (FF.MONTHS.indexOf(t) + 1) || (FF.MONTHS_FULL.indexOf(t) + 1);
  };
  const shows = (el, y, m) => {
    const v = String(el.value || '').toLowerCase();
    if (!v.includes(y)) return false;
    const rest = v.replace(y, ' ');
    return new RegExp(`(^|\\D)0?${+m}(\\D|$)`).test(rest) || rest.includes(FF.MONTHS[+m - 1]);
  };

  FF.pickDate = async (el, iso) => {
    const [y, m, d] = iso.split('-');
    const done = () => shows(el, y, m);
    el.scrollIntoView({ block: 'center' });
    const before = new Set([...document.querySelectorAll('body *')].filter(FF.isVisible));
    FF.focus(el);
    FF.realClick(el);

    // The popup is whatever became visible after the click and contains dates.
    const popup = () => {
      const fresh = [...document.querySelectorAll('body *')].filter((n) => !before.has(n) && n !== el && !n.contains(el) && !FF.isOurs(n) && FF.isVisible(n));
      const cells = new Set(fresh.flatMap((n) => (n.children.length ? [] : [n])));
      return [...cells].filter((n) => n.textContent.trim().length < 20);
    };
    let cells = [];
    for (let t = 0; t < 12 && cells.length < 8; t++) { await FF.sleep(120); cells = popup(); }
    if (cells.length < 8) return false;

    const click = async (n) => { FF.realClick(n); await FF.sleep(180); cells = popup(); };
    const monthCells = () => {
      const c = cells.filter((n) => monthOf(n.textContent) && enabled(n));
      const named = c.filter((n) => !/^\d+$/.test(n.textContent.trim()));
      if (new Set(named.map((n) => monthOf(n.textContent))).size >= 6) return named;
      // Plain numbers are months only when there are no days (13 and up) around.
      return cells.some((n) => /^(1[3-9]|2\d|3[01])$/.test(n.textContent.trim())) ? [] : c;
    };
    const nav = (dir, unit) => {
      const word = dir < 0 ? /(prev|last)/i : /next/i;
      const all = [...document.querySelectorAll('button, a, span, i, div')].filter((n) => !before.has(n) && FF.isVisible(n));
      const desc = (n) => `${typeof n.className === 'string' ? n.className : ''} ${n.title || ''} ${n.getAttribute('aria-label') || ''}`;
      const hits = all.filter((n) => word.test(desc(n)) && enabled(n) && n.textContent.trim().length < 4 && !/\d/.test(n.textContent));
      const yearish = hits.filter((n) => /year|super/i.test(desc(n)));
      return unit === 'year' ? yearish[0] || hits[0] : hits.find((n) => /month/i.test(desc(n))) || hits.find((n) => !yearish.includes(n));
    };

    // Year first: a list of years to click, or a header with arrows.
    for (let step = 0; step < 60; step++) {
      const years = cells.filter((n) => yearOf(n.textContent));
      if (new Set(years.map((n) => n.textContent.trim())).size >= 3) {
        const hit = years.find((n) => yearOf(n.textContent) === y && enabled(n));
        if (!hit) break;
        await click(hit);
        break;
      }
      const head = cells.map((n) => (n.textContent.match(/\b(19|20)\d\d\b/) || [])[0]).find(Boolean);
      if (!head || head === y) break;
      const b = nav(Number(y) < Number(head) ? -1 : 1, 'year');
      if (!b) break;
      await click(b);
    }
    const mc = monthCells().find((n) => monthOf(n.textContent) === +m);
    if (mc) await click(mc);
    else {
      // A day calendar: move to the right month, then click the day.
      for (let step = 0; step < 13; step++) {
        const names = cells.map((n) => (n.textContent.toLowerCase().match(/[a-z]{3,}/) || [''])[0]).map((t) => monthOf(t) || 0).find(Boolean)
          || cells.map((n) => +(n.textContent.match(/(\d{1,2})\s*月/) || [])[1]).find(Boolean);
        if (!names || names === +m) break;
        const b = nav(+m < names ? -1 : 1, 'month');
        if (!b) break;
        await click(b);
      }
    }
    if (!done()) {
      const day = cells.filter((n) => n.textContent.trim() === String(+(d || 1)) && enabled(n) && !n.closest('[class*="last-month"], [class*="next-month"], [class*="outside"]'));
      if (day.length && cells.some((n) => n.textContent.trim() === '20')) await click(day[0]);
    }
    for (let t = 0; t < 5 && !done(); t++) await FF.sleep(100);
    if (!done()) {
      const ok = cells.find((n) => /^(ok|confirm|done|确定)$/i.test(n.textContent.trim()));
      if (ok) await click(ok);
    }
    if (popup().length) { FF.key(el, 'Escape'); FF.blur(el); await FF.sleep(120); if (popup().length) FF.realClick(document.body); await FF.sleep(120); }
    return done();
  };
})();
