// Profile editor. Data lives in chrome.storage.local under "profile".

const BLANK_YN = [['', 'Not set'], ['yes', 'Yes'], ['no', 'No']];
const YND = [['', 'Not set'], ['no', 'No'], ['yes', 'Yes'], ['decline', 'Prefer not to say']];

// Sections of simple fields: [path, label, type, options, wide]
const SECTIONS = [
  { title: 'Personal', fields: [
    ['personal.firstName', 'First name'], ['personal.middleName', 'Middle name'], ['personal.lastName', 'Last name'],
    ['personal.preferredName', 'Preferred name (optional)'], ['personal.email', 'Email', 'email'],
    ['personal.phoneCode', 'Phone country code (e.g. +91)'], ['personal.phone', 'Phone (without country code)', 'tel'],
    ['personal.dob', 'Date of birth', 'date'],
    ['personal.gender', 'Gender', 'select', [['', 'Not set'], 'Male', 'Female', 'Non-binary', ['decline', 'Prefer not to say']]],
    ['personal.maritalStatus', 'Marital status', 'select', [['', 'Not set'], 'Single', 'Married', ['decline', 'Prefer not to say']]],
    ['personal.nationality', 'Nationality'], ['personal.fatherName', "Father's name"], ['personal.motherName', "Mother's name"],
  ] },
  { title: 'Current address', fields: [
    ['address.line1', 'Address line 1', 'text', null, true], ['address.line2', 'Address line 2', 'text', null, true],
    ['address.city', 'City'], ['address.state', 'State'], ['address.pincode', 'PIN / ZIP code'], ['address.country', 'Country'],
  ] },
  { title: 'Permanent address', fields: [
    ['permanent.line1', 'Address line 1', 'text', null, true], ['permanent.line2', 'Address line 2', 'text', null, true],
    ['permanent.city', 'City'], ['permanent.state', 'State'], ['permanent.pincode', 'PIN / ZIP code'], ['permanent.country', 'Country'],
  ] },
  { title: 'Links', fields: [
    ['links.linkedin', 'LinkedIn URL', 'url'], ['links.github', 'GitHub URL', 'url'], ['links.portfolio', 'Portfolio / website', 'url'],
    ['links.portfolioAbout', 'What your portfolio shows (for "Work samples")', 'text', null, true],
  ] },
  { title: 'Career details', fields: [
    ['other.skills', 'Skills (comma separated)', 'textarea', null, true],
    ['india.totalExperience', 'Total experience (years)', 'number'], ['india.currentCtc', 'Current CTC (per year)'],
    ['india.noticePeriodDays', 'Notice period (days, 0 = immediate)', 'number'],
    ['india.currentLocation', 'Current location (city)'], ['india.preferredLocations', 'Preferred locations'],
    ['india.pan', 'PAN (optional)'], ['india.tenth', '10th % / CGPA'], ['india.twelfth', '12th % / CGPA'],
  ] },
  { title: 'Voluntary self-identification', slot: 'answers', help: 'Mostly asked on US and other foreign forms. Answering is always optional. Choose "Prefer not to say" to have Bharo decline for you.', fields: [
    ['eeo.veteran', 'Protected veteran / military', 'select', YND],
    ['eeo.disability', 'Disability', 'select', YND],
    ['eeo.hispanic', 'Hispanic or Latino', 'select', YND],
    ['eeo.transgender', 'Transgender', 'select', YND],
    ['eeo.orientation', 'Sexual orientation', 'select', [['', 'Not set'], ['decline', 'Prefer not to say'], 'Heterosexual', 'Gay', 'Lesbian', 'Bisexual', 'Asexual', 'Queer']],
    ['eeo.race', 'Race / ethnicity', 'select', [['', 'Not set'], 'Asian', 'White', 'Black or African American', 'Hispanic or Latino', 'Two or More Races', 'Native Hawaiian or Other Pacific Islander', 'American Indian or Alaska Native', ['decline', 'Prefer not to say']]],
  ] },
  { title: 'Common screening questions', slot: 'answers', help: 'Bharo always marks these for you to check. Leave one empty to answer it yourself each time.', fields: [
    ['screening.office', 'OK to work from office / hybrid', 'select', BLANK_YN], ['screening.shifts', 'OK with night / US / rotating shifts', 'select', BLANK_YN],
    ['screening.contract', 'OK with a contract job', 'select', BLANK_YN], ['screening.nonCompete', 'Bound by a non-compete agreement', 'select', BLANK_YN],
    ['screening.govOfficial', 'Government official (now or recently)', 'select', BLANK_YN],
    ['screening.relocAssist', 'Need relocation assistance', 'select', BLANK_YN],
    ['screening.passport', 'Hold a valid passport', 'select', BLANK_YN],
    ['screening.contactMethod', 'Best way to contact you', 'select', [['', 'Not set'], 'Email', 'Phone', 'Text', 'WhatsApp']],
    ['screening.pronouns', 'Pronouns'], ['screening.languages', 'Languages you speak fluently (comma separated)'], ['screening.nativeLanguages', 'Which of them are native'],
    ['screening.intro', 'Self introduction / summary', 'textarea', null, true],
    ['screening.aiUse', 'How you use AI tools', 'textarea', null, true], ['screening.whyCompany', 'Why do you want to work here?', 'textarea', null, true],
    ['screening.resumeFacts', 'Projects and achievements (the AI may only use these facts, your jobs, education and skills)', 'textarea', null, true],
  ] },
  { title: 'Preferences', slot: 'rest', plain: true, fields: [
    ['other.howHeard', 'How did you hear about us (default)'],
    ['other.attachResume', 'Attach this saved resume to forms', 'select', [['no', 'No, I upload it myself'], ['yes', 'Yes, if the form has none']]],
    ['other.maxProjects', 'Projects to add on a form (first ones in your list)', 'select', ['1', '2', '3', '4', '5', '6']],
    ['other.travel', 'Willing to travel', 'select', BLANK_YN],
    ['other.dateFormat', 'Date format when a site doesn\'t say', 'select', ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']],
  ] },
];

const PRESET_FIELDS = [
  ['authorized', 'Authorised to work there?', 'select', BLANK_YN],
  ['sponsorship', 'Need visa sponsorship?', 'select', BLANK_YN],
  ['relocate', 'Willing to relocate?', 'select', BLANK_YN],
  ['expectedSalary', 'Expected salary / CTC'],
  ['visaStatus', 'Visa status (e.g. Citizen, H-1B, None)'],
];

const LISTS = {
  work: [['company', 'Company'], ['title', 'Job title'], ['location', 'Location'], ['start', 'Start', 'month'], ['end', 'End', 'month'],
    ['current', 'I currently work here', 'checkbox'], ['description', 'Description', 'textarea', null, true]],
  education: [['school', 'College / University'], ['degree', 'Degree (e.g. Bachelor of Technology)'], ['field', 'Field of study'], ['faculty', 'Faculty / department (if different from field)'],
    ['start', 'Start', 'month'], ['end', 'End', 'month'], ['grade', 'CGPA / %']],
  projects: [['name', 'Project name'], ['role', 'Your role'], ['start', 'Start', 'month'], ['end', 'End', 'month'], ['url', 'Link', 'url'], ['description', 'Description', 'textarea', null, true]],
  awards: [['name', 'Award / honour'], ['date', 'Year (YYYY)'], ['description', 'Description', 'textarea', null, true]],
  answers: [['q', 'Question', 'textarea', null, true], ['a', 'Answer', 'textarea', null, true]],
};

let profile;

const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => (a[k] = a[k] || {}), o)[last] = v; };

function control(type, options, value, onChange) {
  let el;
  if (type === 'select') {
    el = document.createElement('select');
    for (const o of options) {
      const [v, t] = Array.isArray(o) ? o : [o, o];
      const opt = document.createElement('option');
      opt.value = v; opt.textContent = t;
      el.appendChild(opt);
    }
    el.value = value ?? '';
  } else if (type === 'textarea') {
    el = document.createElement('textarea');
    el.value = value ?? '';
  } else if (type === 'checkbox') {
    el = document.createElement('input');
    el.type = 'checkbox';
    el.checked = !!value;
  } else {
    el = document.createElement('input');
    el.type = type || 'text';
    el.value = value ?? '';
  }
  el.addEventListener(type === 'checkbox' || type === 'select' ? 'change' : 'input', () => onChange(type === 'checkbox' ? el.checked : el.value));
  return el;
}

function fieldBox(label, type, options, value, onChange, wide) {
  const box = document.createElement('label');
  box.className = 'field' + (wide ? ' wide' : '') + (type === 'checkbox' ? ' check' : '');
  const c = control(type, options, value, onChange);
  if (type === 'checkbox') { box.append(c, document.createTextNode(label)); }
  else { box.append(document.createTextNode(label), c); }
  return box;
}

function makeCard(title, help) {
  const card = document.createElement('section');
  card.className = 'card';
  const h = document.createElement('h2');
  h.textContent = title;
  card.append(h);
  if (help) {
    const n = document.createElement('p');
    n.className = 'help';
    n.textContent = help;
    card.append(n);
  }
  return card;
}

function renderSections() {
  const slots = Object.fromEntries([...document.querySelectorAll('[data-slot]')].map((n) => [n.dataset.slot, n]));
  for (const s of Object.values(slots)) s.replaceChildren();
  slots.answers.append(renderPresets());
  for (const sec of SECTIONS) {
    const card = makeCard(sec.title, sec.help);
    if (sec.plain) card.dataset.plain = '';
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const [path, label, type, options, wide] of sec.fields) {
      const box = fieldBox(label, type, options, getPath(profile, path), (v) => { setPath(profile, path, v); save(); }, wide);
      box.querySelector('input, select, textarea').dataset.path = path;
      grid.appendChild(box);
    }
    if (sec.title === 'Permanent address') card.append(copyButton());
    card.append(grid);
    slots[sec.slot || 'you'].append(card);
  }
}

function copyButton() {
  const b = document.createElement('button');
  b.textContent = 'Same as current address';
  b.className = 'copy';
  b.onclick = () => {
    const before = profile.permanent;
    const put = (v) => { profile.permanent = v; renderSections(); renderNav(); save(); };
    put({ ...profile.address });
    said('Copied from your current address', () => put(before));
  };
  return b;
}

function renderPresets() {
  const card = makeCard('India and abroad', 'Your answers change with the country. Bharo picks the right set from the job\'s city, or from what you choose in the popup.');
  const wrap = document.createElement('div');
  wrap.className = 'pair';
  for (const [key, title] of [['india', 'Jobs in India'], ['abroad', 'Jobs abroad']]) {
    const col = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = title;
    col.append(h);
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const [f, label, type, options] of PRESET_FIELDS) {
      const box = fieldBox(label, type, options, profile.presets[key][f], (v) => { profile.presets[key][f] = v; save(); });
      box.querySelector('input, select, textarea').dataset.path = `presets.${key}.${f}`;
      grid.appendChild(box);
    }
    col.appendChild(grid);
    wrap.appendChild(col);
  }
  card.appendChild(wrap);
  return card;
}

const ONE = { work: 'Job', education: 'Education', projects: 'Project', awards: 'Award', answers: 'Answer' };
function renderList(name) {
  const root = document.getElementById(name);
  const list = profile[name] || [];
  const change = (next) => { profile[name] = next; renderList(name); save(); };
  const act = (text, run, cls = '') => {
    const b = document.createElement('button');
    b.className = `text ${cls}`;
    b.textContent = text;
    b.onclick = run;
    return b;
  };
  root.replaceChildren(...list.map((item, i) => {
    const box = document.createElement('div');
    box.className = 'item';
    const head = document.createElement('div');
    head.className = 'head';
    const h = document.createElement('h3');
    h.textContent = `${ONE[name]} ${i + 1}`;
    head.append(h);
    if (i) head.append(act('Move up', () => { const next = [...profile[name]]; next.splice(i - 1, 0, ...next.splice(i, 1)); change(next); }));
    head.append(act('Remove', () => {
      change(profile[name].filter((x) => x !== item));
      said(`${ONE[name]} ${i + 1} removed`, () => { const next = [...profile[name]]; next.splice(i, 0, item); change(next); });
    }, 'remove'));
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const [f, label, type, options, wide] of LISTS[name]) {
      grid.appendChild(fieldBox(label, type, options, item[f], (v) => { item[f] = v; save(); }, wide));
    }
    box.append(head, grid);
    return box;
  }));
}

function renderResume() {
  document.getElementById('resumeName').textContent = profile.resume
    ? `${profile.resume.name} (${Math.round((profile.resume.size || 0) / 1024)} KB)`
    : 'No file yet.';
  document.getElementById('resumeRemove').hidden = !profile.resume;
}

// Full: written in, and nothing forms often ask for is missing. Half: started. Empty: nothing written yet.
function howFar(card, missing) {
  if (card.querySelector('[data-list]')) return card.querySelector('.item') ? 'full' : 'empty';
  if (card.querySelector('#resume')) return profile.resume ? 'full' : 'empty';
  const paths = [...card.querySelectorAll('[data-path]')].map((n) => n.dataset.path);
  const written = paths.some((x) => { const v = getPath(profile, x); return v && v !== getPath(DEFAULT_PROFILE, x); });
  return !written ? 'empty' : paths.some((x) => missing.has(x)) ? 'half' : 'full';
}

function renderMissing() {
  const { left, total } = profileProgress(profile);
  document.getElementById('percent').textContent = left.length ? `${total - left.length} of the ${total} details forms ask for most are written in` : 'All the details forms ask for most are written in';
  const missing = new Set(left.map(([path]) => path));
  document.querySelectorAll('#nav a').forEach((a) => {
    const mark = a.querySelector('.bubble');
    if (!mark) return;
    const far = howFar(document.querySelector(a.getAttribute('href')), missing);
    mark.className = `bubble ${far}`;
    mark.setAttribute('aria-label', { full: 'done', half: 'started', empty: 'empty' }[far]);
  });
  const box = document.getElementById('missing');
  box.hidden = !left.length;
  const row = document.createElement('div');
  row.append('Still empty:');
  for (const [path, label] of left.slice(0, 7)) {
    const b = document.createElement('button');
    b.className = 'text';
    b.textContent = label;
    b.onclick = () => {
      const el = document.querySelector(`[data-path="${path}"]`) || document.querySelector(`[data-list="${path}"]`);
      el.scrollIntoView({ block: 'center' });
      el.focus();
    };
    row.appendChild(b);
  }
  if (left.length > 7) row.append(`and ${left.length - 7} more`);
  box.replaceChildren(row);
}

// Section links, with the one on screen highlighted.
function renderNav() {
  const cards = [...document.querySelectorAll('section.card')];
  const links = cards.map((c, i) => {
    c.id = `s${i}`;
    const a = document.createElement('a');
    a.href = `#s${i}`;
    const mark = document.createElement('span');
    mark.className = 'bubble';
    mark.setAttribute('role', 'img');
    if (c.querySelector('#wipe') || 'plain' in c.dataset) { mark.className = ''; mark.style.width = '15px'; mark.removeAttribute('role'); }
    a.append(mark, c.querySelector('h2').textContent);
    return a;
  });
  document.getElementById('nav').replaceChildren(...links);
  const here = () => {
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const at = end ? cards.length - 1 : Math.max(0, cards.findLastIndex((c) => c.getBoundingClientRect().top < 160));
    links.forEach((a, i) => a.classList.toggle('here', i === at));
  };
  onscroll = here;
  here();
  renderMissing();
}

// Settings can also change from outside (the India/Abroad switch, "Save the answers I typed here"), so the page keeps up with them.
const canon = (o) => JSON.stringify(o, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
let written = '';
async function writeProfile() {
  written = canon(profile);
  await chrome.storage.local.set({ profile });
}

let saveTimer = null, savedTimer;
const said = (text, undo) => {
  const s = document.getElementById('saved');
  if (text === 'Saved' && s.querySelector('button')) return; // keep an Undo on screen
  s.textContent = text;
  if (undo) {
    const b = document.createElement('button');
    b.className = 'text';
    b.textContent = 'Undo';
    b.onclick = () => { s.textContent = ''; undo(); };
    s.append(b);
  }
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => { s.textContent = ''; }, undo ? 8000 : 1500);
};
async function flush() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  try { await writeProfile(); said('Saved'); } catch (e) { said(`Not saved: ${e.message}`); }
}
function save() {
  renderMissing();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 400);
}
addEventListener('pagehide', flush);

chrome.storage.onChanged?.addListener((changes) => {
  const now = changes.profile && changes.profile.newValue;
  if (!now || canon(now) === written) return;
  if (saveTimer) { profile.activePreset = now.activePreset; profile.answers = now.answers || []; return; }
  profile = merge(DEFAULT_PROFILE, now);
  renderAll();
});

function renderAll() {
  renderSections();
  ['work', 'education', 'projects', 'awards', 'answers'].forEach(renderList);
  renderResume();
  renderNav();
}

document.querySelectorAll('button.add').forEach((b) => {
  b.onclick = () => {
    const name = b.dataset.list;
    const blank = Object.fromEntries(LISTS[name].map(([f, , t]) => [f, t === 'checkbox' ? false : '']));
    profile[name].push(blank);
    renderList(name);
    save();
    document.querySelector(`#${name} .item:last-child :is(input, textarea)`).focus();
  };
});

const MAX_RESUME = 5 * 1024 * 1024; // Chrome gives an extension 10 MB in all
document.getElementById('resume').addEventListener('change', (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  if (f.size > MAX_RESUME) { alert('That file is over 5 MB. Choose a smaller one.'); return; }
  const r = new FileReader();
  r.onload = () => {
    profile.resume = { name: f.name, type: f.type, size: f.size, dataUrl: r.result };
    renderResume();
    save();
  };
  r.readAsDataURL(f);
});
document.getElementById('resumeRemove').onclick = () => {
  const before = profile.resume;
  const put = (v) => { profile.resume = v; renderResume(); save(); };
  put(null);
  said('Resume removed', () => put(before));
};

document.getElementById('export').onclick = () => {
  const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'bharo-profile-backup.json';
  a.click();
  URL.revokeObjectURL(a.href);
};

document.getElementById('import').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!confirm('Replace your current profile with this backup?')) return;
    profile = merge(DEFAULT_PROFILE, data);
    profile.starterLoaded = true;
    await writeProfile();
    renderAll();
    said('Backup imported');
  } catch (err) {
    alert('That file is not a valid Bharo backup.');
  }
  e.target.value = '';
});

// Everything goes: profile, resume, agreement and any site access given to embedded forms.
document.getElementById('wipe').onclick = async () => {
  if (!confirm('Delete your whole profile, saved answers and resume from this browser? This cannot be undone.')) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  await chrome.storage.local.clear();
  await chrome.storage.local.set({ profile: merge(DEFAULT_PROFILE, { starterLoaded: true, starterVersion: STARTER_VERSION }) });
  const { origins = [] } = await chrome.permissions.getAll();
  if (origins.length) await chrome.permissions.remove({ origins }).catch(() => {});
  location.reload();
};

function welcome() {
  const box = document.getElementById('welcome');
  box.addEventListener('cancel', (e) => e.preventDefault());
  document.getElementById('decline').onclick = () => window.close();
  document.getElementById('agree').onclick = async () => {
    await chrome.storage.local.set({ consent: { version: 1, at: new Date().toISOString() } });
    box.close();
    document.querySelector('[data-path="personal.firstName"]').focus();
  };
  box.showModal();
}

(async () => {
  profile = await loadProfile();
  renderAll();
  const { consent } = await chrome.storage.local.get('consent');
  if (!consent) welcome();
})();
