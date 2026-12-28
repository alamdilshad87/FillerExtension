// Default profile, how complete it is, and (when developing) first-time loading of my-profile-import.json.
// Nothing sensitive is assumed: anything about you starts empty.

const DEFAULT_PROFILE = {
  personal: { firstName: '', middleName: '', lastName: '', preferredName: '', email: '', phoneCode: '+91', phone: '',
    dob: '', gender: '', maritalStatus: '', nationality: '', fatherName: '', motherName: '' },
  address: { line1: '', line2: '', city: '', state: '', pincode: '', country: 'India' },
  permanent: { line1: '', line2: '', city: '', state: '', pincode: '', country: 'India' },
  links: { linkedin: '', github: '', portfolio: '', portfolioAbout: '' },
  india: { totalExperience: '', currentCtc: '', noticePeriodDays: '', currentLocation: '', preferredLocations: '', pan: '', tenth: '', twelfth: '' },
  presets: {
    india: { authorized: '', sponsorship: '', relocate: '', expectedSalary: '', visaStatus: '' },
    abroad: { authorized: '', sponsorship: '', relocate: '', expectedSalary: '', visaStatus: '' },
  },
  activePreset: 'india',
  eeo: { veteran: '', disability: '', hispanic: '', race: '', transgender: '', orientation: '' },
  screening: { pronouns: '', languages: '', office: '', shifts: '', contract: '', nonCompete: '', govOfficial: '', passport: '', relocAssist: '', contactMethod: '', aiUse: '', whyCompany: '', intro: '', nativeLanguages: '', resumeFacts: '' },
  other: { howHeard: '', attachResume: 'no', travel: '', skills: '', maxProjects: '3', dateFormat: 'DD/MM/YYYY' },
  work: [],
  projects: [],
  awards: [],
  education: [],
  answers: [],
  resume: null,
};

// Details worth asking for when empty: [path, label]
const ASK = [
  ['personal.firstName', 'First name'], ['personal.lastName', 'Last name'], ['personal.email', 'Email'], ['personal.phone', 'Phone'],
  ['address.line1', 'Address'], ['address.city', 'City'], ['address.state', 'State'], ['address.pincode', 'PIN code'],
  ['education', 'Education'], ['other.skills', 'Skills'], ['links.linkedin', 'LinkedIn'],
  ['presets.india.authorized', 'Right to work (India)'], ['presets.abroad.sponsorship', 'Visa sponsorship (abroad)'],
  ['presets.india.expectedSalary', 'Expected salary (India)'], ['presets.abroad.expectedSalary', 'Expected salary (abroad)'],
  ['personal.nationality', 'Nationality'], ['personal.dob', 'Date of birth'], ['personal.gender', 'Gender'],
  ['permanent.line1', 'Permanent address'], ['india.currentLocation', 'Current location'], ['india.preferredLocations', 'Preferred locations'],
  ['india.tenth', '10th %'], ['india.twelfth', '12th %'], ['personal.fatherName', "Father's name"], ['personal.maritalStatus', 'Marital status'],
];
function profileProgress(p) {
  const left = ASK.filter(([path]) => { const v = path.split('.').reduce((o, k) => (o == null ? o : o[k]), p); return v == null || v === '' || (Array.isArray(v) && !v.length); });
  return { left, total: ASK.length };
}

// Always hands back copies: sharing DEFAULT_PROFILE's own objects would let typed details leak into the blank template.
function merge(def, val) {
  if (Array.isArray(def)) return Array.isArray(val) ? val : structuredClone(def);
  if (def && typeof def === 'object') {
    const out = structuredClone(def);
    if (val && typeof val === 'object') for (const k of Object.keys(val)) out[k] = k in def ? merge(def[k], val[k]) : val[k];
    return out;
  }
  return val === undefined ? def : val;
}

// Keep only values actually entered, so a blank profile never wipes the starter details.
function dropEmpty(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
    out[k] = typeof v === 'object' && !Array.isArray(v) ? dropEmpty(v) : v;
  }
  return out;
}

// Once only: fills whatever is still empty from my-profile-import.json. Anything already entered wins,
// and details removed later stay removed.
const STARTER_FILE = 'my-profile-import.json'; // tools/build.mjs empties this for the store version
const STARTER_VERSION = 2; // raise when my-profile-import.json gets new parts, and list them in NEW_PARTS
const NEW_PARTS = ['work', 'education', 'projects', 'awards', 'screening.intro', 'screening.nativeLanguages', 'links.portfolioAbout'];
async function loadProfile() {
  const { profile: stored } = await chrome.storage.local.get('profile');
  if (stored && stored.starterLoaded) {
    if (stored.starterVersion >= STARTER_VERSION) return merge(DEFAULT_PROFILE, stored);
    // Loaded by an older version: bring over only the new parts, and only where nothing is entered.
    const profile = merge(DEFAULT_PROFILE, stored);
    if (STARTER_FILE) try {
      const file = await (await fetch(chrome.runtime.getURL(STARTER_FILE), { cache: 'no-store' })).json();
      for (const path of NEW_PARTS) {
        const keys = path.split('.'), last = keys.pop();
        const from = keys.reduce((o, k) => (o || {})[k], file), to = keys.reduce((o, k) => o[k], profile);
        if (from && from[last] && from[last].length && !(to[last] && to[last].length)) to[last] = from[last];
      }
      profile.starterVersion = STARTER_VERSION;
      await chrome.storage.local.set({ profile });
    } catch (_) { /* no starter file */ }
    return profile;
  }
  let start = stored;
  if (STARTER_FILE) try {
    start = merge(await (await fetch(chrome.runtime.getURL(STARTER_FILE), { cache: 'no-store' })).json(), dropEmpty(stored || {}));
  } catch (_) { /* no starter file */ }
  const profile = merge(DEFAULT_PROFILE, start || {});
  profile.starterLoaded = true; // the store version has no starter file: look once, then never again
  profile.starterVersion = STARTER_VERSION;
  await chrome.storage.local.set({ profile });
  return profile;
}
