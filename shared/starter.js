// Default profile and first-time loading of my-profile-import.json.
// Used by the profile page and by the background worker before every fill.

const DEFAULT_PROFILE = {
  personal: { firstName: '', middleName: '', lastName: '', preferredName: '', email: '', phoneCode: '+91', phone: '',
    dob: '', gender: '', maritalStatus: '', nationality: 'Indian', fatherName: '', motherName: '' },
  address: { line1: '', line2: '', city: '', state: '', pincode: '', country: 'India' },
  permanent: { line1: '', line2: '', city: '', state: '', pincode: '', country: 'India' },
  links: { linkedin: '', github: '', portfolio: '', portfolioAbout: '' },
  india: { totalExperience: '', currentCtc: '', noticePeriodDays: '', currentLocation: '', preferredLocations: '', pan: '', tenth: '', twelfth: '' },
  presets: {
    india: { authorized: 'yes', sponsorship: 'no', relocate: 'yes', expectedSalary: '', visaStatus: '' },
    abroad: { authorized: 'no', sponsorship: 'yes', relocate: 'yes', expectedSalary: '', visaStatus: '' },
  },
  activePreset: 'india',
  eeo: { veteran: 'no', disability: 'no', hispanic: 'no', race: 'Asian', transgender: 'decline', orientation: 'decline' },
  screening: { pronouns: '', languages: '', office: '', shifts: '', contract: '', nonCompete: '', govOfficial: '', passport: '', relocAssist: '', contactMethod: 'Email', aiUse: '', whyCompany: '', intro: '', nativeLanguages: '', resumeFacts: '' },
  other: { howHeard: 'LinkedIn', attachResume: 'no', travel: 'yes', skills: '', maxProjects: '3', dateFormat: 'DD/MM/YYYY' },
  work: [],
  projects: [],
  awards: [],
  education: [],
  answers: [],
  resume: null,
};

function merge(def, val) {
  if (Array.isArray(def)) return Array.isArray(val) ? val : def;
  if (def && typeof def === 'object') {
    const out = { ...def };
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
const STARTER_VERSION = 2; // raise when my-profile-import.json gets new parts, and list them in NEW_PARTS
const NEW_PARTS = ['work', 'education', 'projects', 'awards', 'screening.intro', 'screening.nativeLanguages', 'links.portfolioAbout'];
async function loadProfile() {
  const { profile: stored } = await chrome.storage.local.get('profile');
  if (stored && stored.starterLoaded) {
    if (stored.starterVersion >= STARTER_VERSION) return merge(DEFAULT_PROFILE, stored);
    // Loaded by an older Filler: bring over only the new parts, and only where nothing is entered.
    const profile = merge(DEFAULT_PROFILE, stored);
    try {
      const file = await (await fetch(chrome.runtime.getURL('my-profile-import.json'), { cache: 'no-store' })).json();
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
  let start = stored, loaded = false;
  try {
    start = merge(await (await fetch(chrome.runtime.getURL('my-profile-import.json'), { cache: 'no-store' })).json(), dropEmpty(stored || {}));
    loaded = true;
  } catch (_) { /* no starter file */ }
  const profile = merge(DEFAULT_PROFILE, start || {});
  if (loaded) { profile.starterLoaded = true; profile.starterVersion = STARTER_VERSION; }
  await chrome.storage.local.set({ profile });
  return profile;
}
