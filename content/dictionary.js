// Field dictionary: maps a field's label text to a value from your profile.
// Order matters: more specific patterns come first.
// ask: true -> never answered from the profile; only from your answer bank, else left for you.
// kind: long | years | text | email | phone | date | month | year | number | yesno | eeo | choice | bool | skills | skip | flag
// check: true  -> filled but highlighted yellow so you double-check it.
// ctx: 'work' | 'education' -> only used inside a "Work Experience N" / "Education N" block.
(() => {
  const FF = (window.FF = window.FF || {});

  // The job's own country, when the page shows it, beats the India / Abroad switch.
  const preset = (p) => (p.presets && p.presets[(FF.place && FF.place.mode) || p.activePreset || 'india']) || {};
  const yn = (v) => (v === true ? 'yes' : v === false ? 'no' : v);
  const ageFrom = (dob) => {
    if (!dob) return '';
    const b = new Date(dob), n = new Date();
    let a = n.getFullYear() - b.getFullYear();
    if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
    return String(a);
  };
  const fullName = (p) =>
    [p.personal.firstName, p.personal.middleName, p.personal.lastName].filter(Boolean).join(' ');
  const noticeCands = (p, c0, el, label) => {
    const d = p.india && p.india.noticePeriodDays;
    if (d === '' || d == null) return '';
    const n = Number(d);
    // A box that asks for days wants a bare number.
    if (el && (el.type === 'number' || (isPlainText(el) && /\bdays\b/.test((label && label.text) || '')))) return String(n);
    const c = [];
    if (n === 0) c.push('Immediate', 'Immediately', '0 days', 'Less than 15 days', '15 days or less', 'Less than 30');
    c.push(`${n} days`, `${n} day`);
    if (n % 30 === 0 && n > 0) c.push(`${n / 30} month`, `${n / 30} months`);
    if (n <= 15 && n > 0) c.push('15 days or less', 'Less than 15 days');
    c.push(String(n));
    return c;
  };

  // One big address box gets the whole address; separate boxes get line 1 only.
  const addr = (a, el) => {
    if (!a) return '';
    if (!el || el.tagName !== 'TEXTAREA') return a.line1;
    return [a.line1, a.line2, a.city, [a.state, a.pincode].filter(Boolean).join(' '), a.country].filter(Boolean).join(', ');
  };
  const isPlainText = (el) => !!el && (el.tagName === 'TEXTAREA' ||
    (el.tagName === 'INPUT' && el.type !== 'radio' && el.getAttribute('role') !== 'combobox' && el.getAttribute('aria-autocomplete') !== 'list'));

  // Work-permit answers depend on the country in the question, then on the India / Abroad mode.
  const ABROAD = /united states|(in|for|within) (the )?(us|u\.s\.?|usa|uk|u\.k\.?|eu|uae)\b|\busa\b|united kingdom|canada|europe|germany|france|netherlands|ireland|spain|poland|sweden|switzerland|singapore|australia|new zealand|japan|malaysia|dubai|emirates/;
  const FOREIGN_CITY = /\b(abu dhabi|doha|riyadh|jeddah|london|manchester|dublin|paris|berlin|munich|amsterdam|stockholm|zurich|madrid|barcelona|warsaw|new york|san jose|san francisco|seattle|los angeles|austin|boston|chicago|mountain view|toronto|vancouver|sydney|melbourne|tokyo|seoul|shanghai|beijing|shenzhen|hangzhou|hong kong|kuala lumpur|jakarta|bangkok|manila|ho chi minh|hanoi|sao paulo|mexico city|tel aviv|qatar|saudi arabia|china|korea|indonesia|thailand|vietnam|philippines|brazil|mexico|israel)\b/;
  const INDIAN_CITY = /\b(india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|navi mumbai|delhi|new delhi|gurgaon|gurugram|noida|kolkata|ahmedabad|kochi|coimbatore|jaipur|indore|chandigarh|thiruvananthapuram|trivandrum)\b/;
  FF.placeMode = (text) => {
    const t = String(text || '').toLowerCase();
    const out = ABROAD.test(t) || FOREIGN_CITY.test(t), home = INDIAN_CITY.test(t);
    return out === home ? null : out ? 'abroad' : 'india';
  };
  // "Location: Dubai" written on the page (not a box to fill in).
  FF.jobPlace = () => {
    for (const n of document.querySelectorAll('label, dt, th, span, div, p, strong, b')) {
      if (n.childElementCount || !/^(preferred city|job location|work location|office location|location|city)\s*[:*]?$/i.test(n.textContent.trim()) || !FF.isVisible(n)) continue;
      const name = n.textContent.trim();
      for (let box = n.parentElement, i = 0; box && i < 5; box = box.parentElement, i++) {
        if (box.querySelector('input, select, textarea')) break;
        const rest = (box.innerText || '').replace(name, '').replace(/[*:]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!rest) continue;
        const mode = rest.length < 80 && FF.placeMode(rest);
        if (mode) return { mode, name: rest };
        break;
      }
    }
    return null;
  };
  const permit = (p, label) => {
    const t = (label && label.text) || '';
    if (/\bindia\b/.test(t)) return p.presets.india;
    return ABROAD.test(t) ? p.presets.abroad : preset(p);
  };
  const scr = (p) => p.screening || {};
  const isNative = (p, lang) => scr(p).nativeLanguages && scr(p).nativeLanguages.toLowerCase().split(',').some((x) => x.trim() === String(lang).toLowerCase());
  const LANGS = 'english hindi urdu bengali tamil telugu kannada malayalam marathi gujarati punjabi french german dutch spanish italian portuguese japanese korean mandarin cantonese chinese arabic russian polish turkish hebrew swedish danish norwegian finnish'.split(' ');
  const salary = (v, label) => {
    const t = (label && label.text) || '';
    if (/month/.test(t)) return ''; // yearly figures only
    return /\blpa\b|lakh/.test(t) && Number(v) ? String(Number(v) / 100000) : v;
  };
  // "Current company" is only true while a job is marked current; "most recent" always is.
  const jobField = (key) => (p, c, el, label) => {
    const t = (label && label.text) || '';
    if (c.job && !c.job.current && /current|present/.test(t) && !/previous|recent|last|latest|past/.test(t)) return 'Not currently employed';
    return c.job && c.job[key];
  };

  FF.FIELDS = [
    // ---- never touch ----
    { key: 'ignore', kind: 'skip',
      re: /captcha|password|\botp\b|verification code|one.?time|coupon|promo code|^search|security (question|answer)|cover letter|(?<!\b(per|on|in|with)( your| the)? )aadha?ar|\bssn\b|social security|passport (no|number)|bank|ifsc|account (no|number)|referr(er|al) (name|email|code)|employee id/ },

    // ---- inside a Work Experience block ----
    { key: 'w.current', ctx: 'work', kind: 'bool', re: /currently (work|employed)|i currently|current(ly)? (job|role|position|employer)|till date|^present$|ongoing/,
      get: (p, c) => (c.work ? !!c.work.current : '') },
    { key: 'w.desc', ctx: 'work', kind: 'text', re: /description|responsibilit|summary|duties|achievements/,
      get: (p, c) => c.work && c.work.description },
    { key: 'w.from', ctx: 'work', kind: 'month', re: /\bfrom\b|start|joining date|date (started|joined)/,
      get: (p, c) => c.work && c.work.start },
    { key: 'w.to', ctx: 'work', kind: 'month', re: /\bto\b|\bend\b|leaving|relieving|date (ended|left)/,
      get: (p, c) => (c.work && !c.work.current ? c.work.end : '') },
    { key: 'w.title', ctx: 'work', kind: 'text', re: /title|designation|position|role/,
      get: (p, c) => c.work && c.work.title },
    { key: 'w.company', ctx: 'work', kind: 'text', re: /company|employer|organi[sz]ation/,
      get: (p, c) => c.work && c.work.company },
    { key: 'w.location', ctx: 'work', kind: 'text', re: /location|city/,
      get: (p, c) => c.work && c.work.location },

    // ---- inside Project / Work sample / Award / Social / Self introduction sections ----
    { key: 'pr.url', ctx: 'project', kind: 'text', re: /\burl\b|link|website|github|repository/, get: (p, c) => c.item && (c.item.url || c.item.github) },
    { key: 'pr.name', ctx: 'project', kind: 'text', re: /project (name|title)|^(name|project)$/, get: (p, c) => c.item && c.item.name },
    { key: 'pr.role', ctx: 'project', kind: 'text', check: true, re: /^(title|position)$|\brole\b/, get: (p, c) => c.item && c.item.role },
    { key: 'pr.from', ctx: 'project', kind: 'month', check: true, re: /\bfrom\b|start/, get: (p, c) => c.item && c.item.start },
    { key: 'pr.to', ctx: 'project', kind: 'month', check: true, re: /\bto\b|\bend\b|complet/, get: (p, c) => c.item && c.item.end },
    { key: 'pr.desc', ctx: 'project', kind: 'text', re: /description|summary|details|responsibilit/, get: (p, c) => c.item && c.item.description },
    { key: 'sm.url', ctx: 'sample', kind: 'text', re: /\burl\b|link|website/, get: (p, c) => c.item && c.item.url },
    { key: 'sm.desc', ctx: 'sample', kind: 'text', check: true, re: /description|summary|details/, get: (p, c) => c.item && c.item.description },
    { key: 'aw.date', ctx: 'award', kind: 'year', check: true, re: /\bdate\b|\byear\b|\btime\b/, get: (p, c) => c.item && c.item.date },
    { key: 'aw.desc', ctx: 'award', kind: 'text', re: /description|summary|details/, get: (p, c) => c.item && c.item.description },
    { key: 'aw.title', ctx: 'award', kind: 'text', re: /^(title|name)$|award|honou?r/, get: (p, c) => c.item && c.item.name },
    { key: 'so.platform', ctx: 'social', kind: 'choice', re: /^(social (media|network|platform)|platform|sns|type)( (name|type))?$/, get: (p, c) => c.item && c.item.name },
    { key: 'so.url', ctx: 'social', kind: 'text', re: /\burl\b|link|\bid\b|account|profile/, get: (p, c) => c.item && c.item.url },
    { key: 'in.text', ctx: 'intro', kind: 'text', check: true, re: /introduc|about|summary|evaluation|description/, get: (p, c) => c.item && c.item.name },

    // ---- inside an Education block ----
    { key: 'e.field', ctx: 'education', kind: 'choice', re: /field of study|major|speciali[sz]|branch|stream|discipline/,
      get: (p, c) => c.edu && c.edu.field && [c.edu.field, c.edu.field.replace(/\s*\(.*\)/, '')] },
    { key: 'e.faculty', ctx: 'education', kind: 'choice', check: true, re: /^(faculty|department|college \/ faculty)/,
      get: (p, c) => c.edu && (c.edu.faculty || c.edu.field) },
    { key: 'e.school', ctx: 'education', kind: 'choice', re: /school|university|college|institut/,
      get: (p, c) => c.edu && c.edu.school },
    { key: 'e.degree', ctx: 'education', kind: 'choice', re: /degree|qualification|course/,
      get: (p, c) => c.edu && [c.edu.degree, String(c.edu.degree || '').replace(/\s*\(.*\)/, '')] },
    { key: 'e.grade', ctx: 'education', kind: 'text', re: /gpa|grade|result|percentage|score|marks/,
      get: (p, c) => c.edu && c.edu.grade },
    { key: 'e.from', ctx: 'education', kind: 'month', re: /\bfrom\b|start|first year/,
      get: (p, c) => c.edu && c.edu.start },
    { key: 'e.to', ctx: 'education', kind: 'month', re: /\bto\b|\bend\b|last year|graduat|passing|completion/,
      get: (p, c) => c.edu && c.edu.end },

    // ---- inside a Languages / Websites block ----
    { key: 'l.fluent', ctx: 'language', kind: 'bool', check: true, re: /fluent|native/, get: (p, c, el, l) => (!c.language ? '' : /native/.test((l && l.text) || '') && !/fluent/.test(l.text) ? isNative(p, c.language) : true) },
    { key: 'l.name', ctx: 'language', kind: 'choice', re: /^languages?$/, get: (p, c) => c.language },
    { key: 'l.level', ctx: 'language', kind: 'choice', check: true, re: /comprehension|overall|reading|speaking|writing|listening|proficien|ability|level/,
      get: (p, c) => c.language && [...(isNative(p, c.language) ? ['Native or Bilingual', 'Native', 'Mother tongue'] : []), 'Fluent', 'Full Professional', 'Proficient', 'Advanced', 'Expert', 'High', 'Excellent'] },
    { key: 's.url', ctx: 'website', kind: 'text', re: /url|website|link|address/, get: (p, c) => c.site },

    // ---- consent boxes: never auto-tick, just highlight ----
    { key: 'consent', kind: 'flag', re: /\bi agree|consent|acknowledge|\bterms (of|and|&)|privacy (policy|notice)|\bi certify|\bi declare|\bi confirm|attest/ },

    { key: 'indianCitizen', kind: 'yesno', check: true, re: /are you an? (indian (citizen|national)|(citizen|national) of india)/,
      get: (p) => (p.personal.nationality ? (/^india/i.test(p.personal.nationality) ? 'yes' : 'no') : '') },
    { key: 'passport', kind: 'yesno', check: true, re: /(have|hold|possess) an? (valid |active |current |indian )*passport|^valid passport/, get: (p) => scr(p).passport },

    // ---- work permission: checked before "country", "state" etc. ----
    { key: 'workSource', kind: 'choice', check: true, re: /(source|basis) of your (right to work|work authori[sz]ation)/,
      get: (p, c, el, l) => (yn(permit(p, l).authorized) === 'yes' ? 'Citizen' : '') },
    { key: 'workCountries', kind: 'choice', check: true, re: /(what|which) countr.*(right to work|authori[sz]ed|eligible)/, get: (p) => p.address.country },
    { key: 'sponsorship', kind: 'yesno', check: true,
      re: /sponsor|visa (support|assistance)|(require|need)d?\b.{0,30}(\bvisa\b|work permit|right to work support)/,
      get: (p, c, el, l) => yn(permit(p, l).sponsorship) },
    { key: 'authorized', kind: 'yesno', check: true,
      re: /authori[sz]ed\b.{0,20}\bto work|work authori[sz]ation|eligible to work|right to work|legally (able|permitted|allowed) to work|work permit/,
      get: (p, c, el, l) => yn(permit(p, l).authorized) },
    { key: 'visaStatus', kind: 'choice', check: true, re: /visa (status|type)|immigration status|current visa/, get: (p) => preset(p).visaStatus },
    { key: 'relocAssist', kind: 'yesno', check: true, re: /relocation (assistance|support|package|help)\??$/, get: (p) => scr(p).relocAssist },
    { key: 'relocate', kind: 'yesno', check: true, re: /relocat|willing to (move|shift)|willing to be based|open to moving/, get: (p) => yn(preset(p).relocate) },
    { key: 'travel', kind: 'yesno', check: true, re: /(willing|open) to travel|travel (requirement|up to)|ok with travel/, get: (p) => yn(p.other.travel) },

    // ---- voluntary self-identification ----
    { key: 'pronouns', kind: 'choice', re: /pronoun/, get: (p) => scr(p).pronouns },
    { key: 'transgender', kind: 'eeo', re: /transgender/, get: (p) => p.eeo.transgender },
    { key: 'orientation', kind: 'eeo', re: /sexual orientation/, get: (p) => p.eeo.orientation },
    { key: 'disability', kind: 'eeo', re: /disabilit|handicap|differently abled|\bpwd\b/, get: (p) => p.eeo.disability },
    { key: 'veteran', kind: 'eeo', re: /veteran|military|armed forces|uniformed service|\barmy\b|\bnavy\b|air force/, get: (p) => p.eeo.veteran },
    { key: 'race', kind: 'eeo', re: /\brace\b|\bracial|ethnic/,
      get: (p) => (p.eeo.race === 'Asian' && /^india/i.test(p.personal.nationality || '') ? ['South Asian', 'Asian'] : p.eeo.race) },
    { key: 'hispanic', kind: 'eeo', re: /hispanic|latin[oax]/, get: (p) => p.eeo.hispanic },

    // ---- common screening questions ----
    { key: 'prevWorked', kind: 'yesno', check: true,
      re: /previously (been )?(employed|worked)|previously an? employee|previous(ly)? employee|employed (with|by) us|currently (employed|working) (by|at|for|with) |worked (here|for us|for this company|with us) before|former employee|ever (been )?(employed|worked) (by|for|at|with)|current or former|previous(ly)? worker/,
      // No, unless the question names a company from your own work history.
      get: (p, c, el, l) => ((p.work || []).some((w) => w.company && l && FF.norm(l.text).includes(FF.norm(w.company))) ? 'yes' : 'no') },
    { key: 'relatives', kind: 'yesno', check: true, re: /relative|family member|related to (any|an) employee/, get: () => 'no' },

    { key: 'govOfficial', kind: 'yesno', check: true, re: /government (official|employee)/, get: (p) => scr(p).govOfficial },
    { key: 'nonCompete', kind: 'yesno', check: true, re: /non-?\s?compet|non-?\s?solicit|post-employment restriction/, get: (p) => scr(p).nonCompete },
    { key: 'remotePlan', kind: 'yesno', ask: true, re: /plan to work remotely/, get: () => '' },
    { key: 'shifts', kind: 'yesno', check: true, re: /\bshifts?\b(?! key)|24\s?x\s?7|\b(pst|est|us) hours/, get: (p) => scr(p).shifts },
    { key: 'office', kind: 'yesno', check: true, re: /work (from|in|out of) (the )?([a-z]+ )?office|in-office|on-?site|days (a|per) week/, get: (p) => scr(p).office },
    { key: 'workMode', kind: 'choice', check: true, re: /work(ing|place)? (mode|model|arrangement)/,
      get: (p, c, el) => (scr(p).office !== 'yes' ? '' : isPlainText(el) ? 'Flexible (office, hybrid or remote)' : ['Flexible', 'Any', 'No preference', 'Hybrid', 'Onsite']) },
    { key: 'contract', kind: 'yesno', check: true, re: /(year|month)s?['’]? contract|contract(ual)? (role|position|job|basis)/, get: (p) => scr(p).contract },
    { key: 'basedIn', kind: 'yesno', check: true, re: /^are you (currently )?(based|located|living)\b/,
      get: (p, c, el, l) => {
        const mine = [p.address.city, p.address.state, p.address.country].filter(Boolean).map((s) => s.toLowerCase());
        const names = mine.flatMap((m) => FF.SYN.find((g) => g.includes(m)) || [m]).filter((s) => s.length > 3);
        return names.some((s) => l.text.includes(s)) ? 'yes' : 'no';
      } },
    { key: 'fluentIn', kind: 'yesno', check: true, re: /fluent in|fluency in/,
      get: (p, c, el, l) => {
        const asked = LANGS.filter((x) => l.text.includes(x));
        const mine = (scr(p).languages || '').toLowerCase();
        return !asked.length || !mine ? '' : asked.every((x) => mine.includes(x)) ? 'yes' : 'no';
      } },
    { key: 'languages', kind: 'skills', check: true, re: /languages? (do )?you (speak|know)|languages? known|^languages?$/, get: (p) => scr(p).languages },
    { key: 'contactMethod', kind: 'choice', check: true, re: /how should we (communicate|contact)|preferred (method|mode) of (contact|communication)/, get: (p) => scr(p).contactMethod },
    { key: 'aiUse', kind: 'long', check: true, re: /how (do )?you use ai\b/,
      get: (p, c, el) => (isPlainText(el) ? scr(p).aiUse : scr(p).aiUse ? 'regularly' : '') },
    { key: 'whyCompany', kind: 'long', check: true,
      re: /^why (do|are|would) you.*(work|join|interest|apply|role|company)|what (makes|made|motivates|interests) you.*(work|join|interest|apply|role)|motivated you to apply/,
      get: (p) => scr(p).whyCompany },
    { key: 'intro', kind: 'long', check: true, re: /^(professional |career |profile |personal )?summary$|self.?introduction|introduce yourself|(tell|share).{0,20}\babout yourself|^about (me|you|yourself)$|^(short )?bio$/,
      get: (p) => scr(p).intro },
    { key: 'howHeard', kind: 'choice', check: true,
      re: /(how|where) (did|have) you (first )?(hear|heard|find|learn|learned|come to know)|source of (application|hire)|referral source|^source$|^(which|what)\b.*\b(platform|site|website|source|channel)s?\b.*\b(hear|heard|find|found|learn)\b/,
      get: (p) => p.other.howHeard },

    // ---- permanent address (label or heading says "permanent") ----
    { key: 'p.line2', ctx: 'permanent', kind: 'text', re: /address (line )?2|apartment|suite|\bflat\b|landmark/, get: (p) => p.permanent.line2 },
    { key: 'p.pincode', ctx: 'permanent', kind: 'text', re: /pin ?code|postal|\bzip\b|post ?code/, get: (p) => p.permanent.pincode },
    { key: 'p.city', ctx: 'permanent', kind: 'choice', re: /\bcity\b|\btown\b|district/, get: (p) => p.permanent.city },
    { key: 'p.state', ctx: 'permanent', kind: 'choice', re: /\bstate\b|province/, get: (p) => p.permanent.state },
    { key: 'p.country', ctx: 'permanent', kind: 'choice', re: /\bcountry\b(?! (phone )?code)/, get: (p) => p.permanent.country },
    { key: 'p.line1', ctx: 'permanent', kind: 'text', re: /^(?!.*e-?\s?mail).*(address|street)/, get: (p, c, el) => addr(p.permanent, el) },

    // ---- contact ----
    { key: 'email', kind: 'email', re: /e-?\s?mail/, get: (p) => p.personal.email },
    { key: 'phoneExt', kind: 'skip', re: /extension/ },
    { key: 'phoneCode', kind: 'choice', re: /country (phone )?code|dial(ing)? code|phone (country )?code|\bisd\b|calling code/,
      get: (p) => [p.personal.phoneCode, p.address.country] },
    { key: 'phoneType', kind: 'choice', re: /phone (device )?type|type of phone/, get: () => ['Mobile', 'Personal Mobile', 'Cell', 'Cellular', 'Personal', 'Smartphone'] },
    { key: 'altPhone', kind: 'skip', re: /alternat(e|ive) (phone|mobile|number|contact)|secondary (phone|mobile)|emergency (contact|phone|number)/ },
    { key: 'phone', kind: 'phone', re: /phone|mobile|contact (no|number)|\bcell\b|whatsapp/,
      get: (p, c, el) => {
        const ph = p.personal.phone || '';
        const ml = el && el.maxLength > 0 ? el.maxLength : 0;
        const wantsCode = el && /^\+/.test(el.placeholder || '') && (!ml || ml > 11);
        return wantsCode ? `${p.personal.phoneCode || ''}${ph}` : ph;
      } },

    // ---- identity ----
    { key: 'dob', kind: 'date', re: /date of birth|birth ?date|\bd\.?o\.?b\b|birthday|born on/, get: (p) => p.personal.dob },
    { key: 'over18', kind: 'yesno', re: /(18|eighteen) years|age of (18|eighteen)|over (18|eighteen)|at least (18|eighteen)/,
      get: (p) => (p.personal.dob ? (Number(ageFrom(p.personal.dob)) >= 18 ? 'yes' : 'no') : '') },
    { key: 'age', kind: 'number', re: /^age\b|\byour age\b|age \(in years\)/, get: (p) => ageFrom(p.personal.dob) },
    { key: 'fatherName', kind: 'text', re: /father|guardian/, get: (p) => p.personal.fatherName },
    { key: 'motherName', kind: 'text', re: /mother/, get: (p) => p.personal.motherName },
    { key: 'preferredName', kind: 'text', re: /preferred (first )?name|nick ?name|known as/,
      get: (p) => p.personal.preferredName || p.personal.firstName },
    { key: 'firstName', kind: 'text', re: /first name|given name|fore ?name|\bfname\b/, get: (p) => p.personal.firstName },
    { key: 'middleName', kind: 'text', re: /middle name/, get: (p) => p.personal.middleName },
    { key: 'lastName', kind: 'text', re: /last name|sur ?name|family name|\blname\b/, get: (p) => p.personal.lastName },
    { key: 'fullName', kind: 'text',
      re: /full name|^name$|^your name|candidate'?s? name|applicant'?s? name|name as per|legal name|^name\b(?!.*(company|school|college|employer|university|institut|reference|manager|referr|recruiter))|signature/,
      get: fullName },
    { key: 'gender', kind: 'choice', re: /gender|\bsex\b/, get: (p) => p.personal.gender },
    { key: 'marital', kind: 'choice', re: /marital/, get: (p) => p.personal.maritalStatus },
    { key: 'nationality', kind: 'choice', re: /nationality|citizenship(?! status)|country of citizenship/, get: (p) => (/^indian$/i.test(p.personal.nationality || '') ? ['Indian', 'India'] : p.personal.nationality) },

    // ---- address ----
    { key: 'addr2', kind: 'text', re: /address (line )?2|apartment|suite|\bapt\b|\bflat\b|landmark/, get: (p) => p.address.line2 },
    { key: 'pincode', kind: 'text', re: /pin ?code|postal|\bzip\b|post ?code/, get: (p) => p.address.pincode },
    { key: 'addr1', kind: 'text', re: /address (line )?1|street|address/, get: (p, c, el) => addr(p.address, el) },
    { key: 'curLocation', kind: 'text', check: true,
      re: /current (location|city)|present location|where are you (currently )?(based|located)|location \(current\)/,
      get: (p) => (p.india && p.india.currentLocation) || p.address.city },
    { key: 'prefLocation', kind: 'choice', check: true,
      re: /preferred (job |work )?location|location preference|preferred city|willing to work in/,
      get: (p, c, el) => {
        const own = (p.india && p.india.preferredLocations) || '';
        // The job's own city first, when the page names one.
        const here = FF.place && FF.place.name.length < 30 ? FF.place.name : '';
        if (here && isPlainText(el)) return here;
        const s = [here, own].filter(Boolean).join(',');
        return isPlainText(el) ? s : s.split(',').map((x) => x.trim()).filter(Boolean);
      } },
    { key: 'city', kind: 'choice', re: /\bcity\b|\btown\b/, get: (p) => p.address.city },
    { key: 'state', kind: 'choice', re: /^(current |home |residential )?(state|province|county|region)\b|\b(state|province)$|state of residence/, get: (p) => p.address.state },
    { key: 'country', kind: 'choice', re: /\bcountry\b/, get: (p) => p.address.country },
    { key: 'location', kind: 'text', check: true, re: /^location$/,
      get: (p) => (p.india && p.india.currentLocation) || p.address.city },

    // ---- links ----
    { key: 'linkedin', kind: 'text', re: /linked ?in/, get: (p) => p.links.linkedin },
    { key: 'github', kind: 'text', re: /git ?hub/, get: (p) => p.links.github },
    { key: 'twitter', kind: 'skip', re: /twitter|\bx handle|instagram|facebook/ },
    { key: 'portfolio', kind: 'text', re: /portfolio|personal (web)?site|website|blog|\burl\b/,
      get: (p) => p.links.portfolio || p.links.github },

    // ---- Indian job-portal fields ----
    { key: 'currentCtc', kind: 'number', check: true,
      re: /current (ctc|salary|compensation|package|annual|fixed)|present (ctc|salary)|ctc \(current\)|^ctc$|last drawn/,
      get: (p, c, el, l) => salary(p.india && p.india.currentCtc, l) },
    { key: 'expectedCtc', kind: 'number', check: true,
      re: /expected (ctc|salary|compensation|package)|salary expectation|desired (salary|pay|compensation)|expected annual|salary requirement|range of salary|expectation/,
      get: (p, c, el, l) => salary(preset(p).expectedSalary, l) },
    { key: 'servingNotice', kind: 'yesno', check: true, re: /(are you|currently|presently) .*serving .*notice/,
      get: (p) => (String((p.india && p.india.noticePeriodDays) ?? '') === '0' ? 'no' : '') },
    { key: 'immediateJoiner', kind: 'yesno', check: true,
      re: /immediate(ly)? (joiner|joining|available)|(join|start|available)( \w+){0,2} immediate(ly)?\b/,
      get: (p) => { const d = String((p.india && p.india.noticePeriodDays) ?? ''); return d === '' ? '' : d === '0' ? 'yes' : 'no'; } },
    { key: 'notice', kind: 'choice', check: true,
      re: /notice period|how soon can you (join|start)|joining (time|period)|available to (join|start)|earliest (start|joining)|when can you (join|start)/,
      get: noticeCands },
    // Only general experience. "Years of experience in sales" must be answered by you.
    { key: 'totalExp', kind: 'years', check: true,
      re: /total (work |relevant |professional )?experience|total years? of experience|experience \(in years\)|experience in years|years of ((total|overall|relevant|professional|full-time|industry|work|software|engineering|development) )*experience( do you have)?( in software( development| engineering)?)?( do you have)?\s*(\(.*\))?\s*\??$/,
      get: (p) => p.india && p.india.totalExperience },
    { key: 'pan', kind: 'text', re: /\bpan\b/, get: (p) => p.india && p.india.pan },
    { key: 'tenth', kind: 'text', re: /^(?!.*(school name|\bboard\b|\byear\b)).*(10th|tenth|\bssc\b|class x\b|(?<!higher |senior )secondary school|matriculation)/,
      get: (p) => p.india && p.india.tenth },
    { key: 'twelfth', kind: 'text', re: /^(?!.*(school name|\bboard\b|\byear\b)).*(12th|twelfth|\bhsc\b|class xii|\bxii\b|higher secondary|intermediate|senior secondary)/,
      get: (p) => p.india && p.india.twelfth },

    // ---- current job / education (outside blocks) ----
    { key: 'curCompany', kind: 'text', check: true,
      re: /(current|present|latest|last|most recent) (company|employer|organi[sz]ation)|company name|^employer|organi[sz]ation name/,
      get: jobField('company') },
    { key: 'curTitle', kind: 'text', check: true,
      re: /(current|present|latest) (designation|title|role|position|job title)|job title|designation/,
      get: jobField('title') },
    { key: 'gradYear', kind: 'year',
      re: /graduation year|year of (passing|graduation|completion)|passing year|pass ?out|\bbatch\b|graduat(ed|ion) (in|date)/,
      get: (p, c) => c.edu0 && c.edu0.end },
    { key: 'college', kind: 'choice', re: /college|university|institut(e|ion)|school name|alma mater/,
      get: (p, c) => c.edu0 && c.edu0.school },
    { key: 'field', kind: 'choice', re: /field of study|\bmajor\b|speciali[sz]|branch|stream|discipline/,
      get: (p, c) => c.edu0 && c.edu0.field },
    { key: 'degree', kind: 'choice', re: /highest (degree|qualification|education)|degree|qualification|education level|level of education/,
      get: (p, c) => c.edu0 && c.edu0.degree },
    { key: 'cgpa', kind: 'text', re: /cgpa|\bgpa\b|percentage|aggregate|marks|grade/,
      get: (p, c) => c.edu0 && c.edu0.grade },
    { key: 'skills', kind: 'skills', re: /skills|technolog|tech stack/, get: (p) => p.other.skills },

  ];

  // Workday's internal field names -> our fields, per kind of block ('page' = outside any block).
  FF.WORKDAY_FIELDS = {
    work: { jobTitle: 'w.title', companyName: 'w.company', company: 'w.company', location: 'w.location', currentlyWorkHere: 'w.current',
      startDate: 'w.from', endDate: 'w.to', roleDescription: 'w.desc', description: 'w.desc' },
    education: { school: 'e.school', schoolName: 'e.school', degree: 'e.degree', fieldOfStudy: 'e.field', gradeAverage: 'e.grade', gpa: 'e.grade',
      firstYearAttended: 'e.from', startDate: 'e.from', lastYearAttended: 'e.to', endDate: 'e.to' },
    language: { language: 'l.name', native: 'l.fluent', nativeLanguage: 'l.fluent' },
    website: { url: 's.url', webAddress: 's.url' },
    page: { phoneType: 'phoneType', phoneDeviceType: 'phoneType', countryPhoneCode: 'phoneCode', phoneNumber: 'phone', extension: 'phoneExt' },
  };

  // Option synonyms for dropdowns / radio buttons.
  FF.SYN = [
    ['male', 'man', 'm', 'he him', 'he/him'],
    ['female', 'woman', 'f', 'she her', 'she/her'],
    ['non binary', 'nonbinary', 'non-binary', 'genderqueer', 'gender non conforming'],
    ['india', 'in', 'ind', 'bharat', 'republic of india'],
    ['united states', 'usa', 'us', 'u s', 'united states of america', 'america'],
    ['united kingdom', 'uk', 'gb', 'great britain', 'england'],
    ['united arab emirates', 'uae'],
    ['bengaluru', 'bangalore'],
    ['anywhere in india', 'pan india', 'all india', 'any location', 'anywhere'],
    ['single', 'unmarried', 'never married'],
    ['mobile', 'cell', 'cell phone', 'mobile phone', 'personal'],
    ['linkedin', 'linked in', 'linkedin com', 'linkedin jobs', 'social networking platforms', 'social networking', 'social networking site', 'social network', 'social media'],
    ['naukri', 'naukri com', 'naukri.com'],
    ['company website', 'career site', 'careers page', 'company career site', 'corporate website', 'website'],
    ['referral', 'employee referral', 'referred by employee'],
    ['bachelor of technology', 'btech', 'b tech', 'b.tech', 'bachelor of engineering', 'be', 'b e', "bachelor's degree", 'bachelors degree', 'bachelors', 'bachelor', 'undergraduate', 'undergraduate degree'],
    ['master of technology', 'mtech', 'm tech', 'master of engineering', 'me', "master's degree", 'masters degree', 'masters', 'master'],
    ['intermediate', 'higher secondary', 'higher secondary certificate', 'higher secondary school', 'hsc', '12th', '12th standard', 'class 12', 'class xii', 'senior secondary', 'senior secondary school', '10+2', 'high school diploma', 'high school'],
    ['matriculation', '10th', '10th standard', 'class 10', 'class x', 'ssc', 'secondary school certificate', 'secondary'],
    ['master of business administration', 'mba'],
    ['bachelor of science', 'bsc', 'b sc'],
    ['master of science', 'msc', 'm sc', 'ms'],
    ['bachelor of computer applications', 'bca'],
    ['master of computer applications', 'mca'],
    ['computer science', 'computer science and engineering', 'cse', 'cs', 'computer engineering'],
    ['information technology', 'it'],
    ['electronics and communication', 'ece', 'electronics and communication engineering'],
    ['asian', 'asian (not hispanic or latino)', 'asian indian', 'south asian'],
    ['immediate', 'immediately', 'immediate joiner', '0 days'],
  ];

  FF.MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  FF.MONTHS_FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
})();
