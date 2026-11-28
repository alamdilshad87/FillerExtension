// Profile editor. Data lives in chrome.storage.local under "profile".

const YN = ['yes', 'no'];
const BLANK_YN = [['', '—'], ['yes', 'Yes'], ['no', 'No']];
const YND = [['no', 'No'], ['yes', 'Yes'], ['decline', 'Prefer not to say']];

// Sections of simple fields: [path, label, type, options, wide]
const SECTIONS = [
  { title: 'Personal', fields: [
    ['personal.firstName', 'First name'], ['personal.middleName', 'Middle name'], ['personal.lastName', 'Last name'],
    ['personal.preferredName', 'Preferred name (optional)'], ['personal.email', 'Email', 'email'],
    ['personal.phoneCode', 'Phone country code (e.g. +91)'], ['personal.phone', 'Phone (without country code)', 'tel'],
    ['personal.dob', 'Date of birth', 'date'],
    ['personal.gender', 'Gender', 'select', [['', '—'], 'Male', 'Female', 'Non-binary', ['decline', 'Prefer not to say']]],
    ['personal.maritalStatus', 'Marital status', 'select', [['', '—'], 'Single', 'Married', ['decline', 'Prefer not to say']]],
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
  { title: 'Career details (India-style forms)', fields: [
    ['india.totalExperience', 'Total experience (years)', 'number'], ['india.currentCtc', 'Current CTC (per year)'],
    ['india.noticePeriodDays', 'Notice period (days, 0 = immediate)', 'number'],
    ['india.currentLocation', 'Current location (city)'], ['india.preferredLocations', 'Preferred locations'],
    ['india.pan', 'PAN (optional)'], ['india.tenth', '10th % / CGPA'], ['india.twelfth', '12th % / CGPA'],
  ] },
  { title: 'Voluntary self-identification', help: 'Used for gender/veteran/disability/race questions, mostly on US/abroad forms. "Prefer not to say" picks the decline option.', fields: [
    ['eeo.veteran', 'Protected veteran / military', 'select', YND],
    ['eeo.disability', 'Disability', 'select', YND],
    ['eeo.hispanic', 'Hispanic or Latino', 'select', YND],
    ['eeo.transgender', 'Transgender', 'select', YND],
    ['eeo.orientation', 'Sexual orientation', 'select', [['decline', 'Prefer not to say'], 'Heterosexual', 'Gay', 'Lesbian', 'Bisexual', 'Asexual', 'Queer']],
    ['eeo.race', 'Race / ethnicity', 'select', ['Asian', 'White', 'Black or African American', 'Hispanic or Latino', 'Two or More Races', 'Native Hawaiian or Other Pacific Islander', 'American Indian or Alaska Native', ['decline', 'Prefer not to say']]],
  ] },
  { title: 'Common screening questions', help: 'Filled answers are always marked yellow so you can check them. Leave one empty to answer it yourself each time.', fields: [
    ['screening.office', 'OK to work from office / hybrid', 'select', BLANK_YN], ['screening.shifts', 'OK with night / US / rotating shifts', 'select', BLANK_YN],
    ['screening.contract', 'OK with a contract job', 'select', BLANK_YN], ['screening.nonCompete', 'Bound by a non-compete agreement', 'select', BLANK_YN],
    ['screening.govOfficial', 'Government official (now or recently)', 'select', BLANK_YN],
    ['screening.relocAssist', 'Need relocation assistance', 'select', BLANK_YN],
    ['screening.passport', 'Hold a valid passport', 'select', BLANK_YN],
    ['screening.contactMethod', 'Best way to contact you', 'select', ['Email', 'Phone', 'Text', 'WhatsApp']],
    ['screening.pronouns', 'Pronouns'], ['screening.languages', 'Languages you speak fluently (comma separated)'], ['screening.nativeLanguages', 'Which of them are native'],
    ['screening.intro', 'Self introduction / summary', 'textarea', null, true],
    ['screening.aiUse', 'How you use AI tools', 'textarea', null, true], ['screening.whyCompany', 'Why do you want to work here?', 'textarea', null, true],
    ['screening.resumeFacts', 'Projects and achievements (the AI may only use these facts, your jobs, education and skills)', 'textarea', null, true],
  ] },
  { title: 'Other', fields: [
    ['other.howHeard', 'How did you hear about us (default)'],
    ['other.attachResume', 'Attach this saved resume to forms', 'select', [['no', 'No, I upload it myself'], ['yes', 'Yes, if the form has none']]],
    ['other.maxProjects', 'Projects to add on a form (first ones in your list)', 'select', ['1', '2', '3', '4', '5', '6']],
    ['other.travel', 'Willing to travel', 'select', YN],
    ['other.dateFormat', 'Date format when a site doesn\'t say', 'select', ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']],
    ['other.skills', 'Skills (comma separated)', 'textarea', null, true],
  ] },
];

const PRESET_FIELDS = [
  ['authorized', 'Authorised to work there?', 'select', YN],
  ['sponsorship', 'Need visa sponsorship?', 'select', YN],
  ['relocate', 'Willing to relocate?', 'select', YN],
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

// Details worth asking for when empty: [path, label]
const ASK = [
  ['personal.firstName', 'First name'], ['personal.lastName', 'Last name'], ['personal.email', 'Email'], ['personal.phone', 'Phone'],
  ['personal.dob', 'Date of birth'], ['personal.gender', 'Gender'], ['personal.maritalStatus', 'Marital status'], ['personal.fatherName', "Father's name"],
  ['address.line1', 'Address'], ['address.city', 'City'], ['address.state', 'State'], ['address.pincode', 'PIN code'],
  ['permanent.line1', 'Permanent address'],
  ['india.currentLocation', 'Current location'], ['india.preferredLocations', 'Preferred locations'],
  ['india.tenth', '10th %'], ['india.twelfth', '12th %'],
  ['presets.india.expectedSalary', 'Expected salary (India)'], ['presets.abroad.expectedSalary', 'Expected salary (Abroad)'],
  ['resume', 'Resume'],
];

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

function renderSections() {
  const root = document.getElementById('form');
  root.innerHTML = '';
  for (const sec of SECTIONS) {
    const card = document.createElement('section');
    card.className = 'card';
    card.innerHTML = `<h2>${sec.title}</h2>` + (sec.help ? `<p class="help">${sec.help}</p>` : '');
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const [path, label, type, options, wide] of sec.fields) {
      const box = fieldBox(label, type, options, getPath(profile, path), (v) => { setPath(profile, path, v); save(); }, wide);
      box.querySelector('input, select, textarea').dataset.path = path;
      grid.appendChild(box);
    }
    card.appendChild(grid);
    root.appendChild(card);
    if (sec.title === 'Links') root.appendChild(renderPresets());
  }
}

function renderPresets() {
  const card = document.createElement('section');
  card.className = 'card';
  card.innerHTML = '<h2>Job presets</h2><p class="help">These answers change depending on where the job is. Pick the mode in the Filler popup before filling.</p>';
  const wrap = document.createElement('div');
  wrap.className = 'presets';
  for (const [key, title] of [['india', 'India jobs'], ['abroad', 'Abroad jobs']]) {
    const col = document.createElement('div');
    col.innerHTML = `<h3>${title}</h3>`;
    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.style.gridTemplateColumns = '1fr';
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

function renderList(name) {
  const root = document.getElementById(name);
  root.innerHTML = '';
  (profile[name] || []).forEach((item, i) => {
    const box = document.createElement('div');
    box.className = 'item';
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const [f, label, type, options, wide] of LISTS[name]) {
      grid.appendChild(fieldBox(label, type, options, item[f], (v) => { item[f] = v; save(); }, wide));
    }
    const rm = document.createElement('button');
    rm.className = 'remove';
    rm.textContent = 'Remove';
    rm.onclick = () => { profile[name].splice(i, 1); renderList(name); save(); };
    box.append(grid, rm);
    root.appendChild(box);
  });
}

function renderResume() {
  document.getElementById('resumeName').textContent = profile.resume
    ? `Current: ${profile.resume.name} (${Math.round((profile.resume.size || 0) / 1024)} KB)`
    : 'No resume uploaded.';
}

function renderMissing() {
  const box = document.getElementById('missing');
  const left = ASK.filter(([path]) => { const v = getPath(profile, path); return v == null || v === ''; });
  box.hidden = !left.length;
  box.replaceChildren(document.createTextNode(`Still missing (${left.length}): `));
  for (const [path, label] of left) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      const el = document.querySelector(`[data-path="${path}"]`) || document.getElementById(path);
      if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); }
    };
    box.appendChild(b);
  }
}

let saveTimer;
function save() {
  renderMissing();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    await chrome.storage.local.set({ profile });
    const s = document.getElementById('saved');
    s.textContent = 'Saved ✓';
    setTimeout(() => (s.textContent = ''), 1500);
  }, 400);
}

function renderAll() {
  renderSections();
  ['work', 'education', 'projects', 'awards', 'answers'].forEach(renderList);
  renderResume();
  renderMissing();
}

document.querySelectorAll('button.add').forEach((b) => {
  b.onclick = () => {
    const name = b.dataset.list;
    const blank = Object.fromEntries(LISTS[name].map(([f, , t]) => [f, t === 'checkbox' ? false : '']));
    profile[name].push(blank);
    renderList(name);
    save();
  };
});

document.getElementById('resume').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    profile.resume = { name: f.name, type: f.type, size: f.size, dataUrl: r.result };
    renderResume();
    save();
  };
  r.readAsDataURL(f);
});
document.getElementById('resumeRemove').onclick = () => { profile.resume = null; renderResume(); save(); };

document.getElementById('export').onclick = () => {
  const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'filler-profile-backup.json';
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
    await chrome.storage.local.set({ profile });
    renderAll();
  } catch (err) {
    alert('That file is not a valid Filler backup.');
  }
  e.target.value = '';
});

(async () => {
  profile = await loadProfile();
  renderAll();
})();
