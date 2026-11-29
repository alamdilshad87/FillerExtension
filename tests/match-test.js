// Real application questions -> expected answers. Run: node tests/match-test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
global.window = global;
for (const f of ['dictionary', 'core']) (0, eval)(fs.readFileSync(path.join(__dirname, `../content/${f}.js`), 'utf8'));
const FF = window.FF;
const p = {
  activePreset: 'india', personal: { dob: '2002-01-15', firstName: 'Sai Kiran', lastName: 'Rao', nationality: 'Indian', gender: 'Male' }, address: { city: 'Bengaluru', state: 'Karnataka', country: 'India' },
  links: {}, other: { howHeard: 'LinkedIn' }, india: { currentCtc: '0', totalExperience: '0', noticePeriodDays: '0' },
  presets: { india: { authorized: 'yes', sponsorship: 'no', relocate: 'yes', expectedSalary: '1200000' }, abroad: { authorized: 'no', sponsorship: 'yes', relocate: 'yes' } },
  eeo: { veteran: 'no', disability: 'no', hispanic: 'no', race: 'Asian', transgender: 'decline', orientation: 'decline' },
  screening: { pronouns: 'He/Him', languages: 'English, Hindi', office: 'yes', shifts: 'yes', contract: 'yes', nonCompete: 'no', govOfficial: 'no', passport: 'yes', relocAssist: 'yes', contactMethod: 'Email', aiUse: 'AI text', whyCompany: 'Why text' },
  work: [{ company: 'OldCo', title: 'Trainee', current: false }], education: [{ school: 'Uni', degree: 'Bachelor of Technology', end: '2026-05' }],
};
const YN = ['Yes', 'No'];
const cases = [
  ['Are you legally authorized to work in the country where the job is located?', YN, 'Yes'],
  ['Are you legally authorized to work in the United States?', YN, 'No'],
  ['Will you now or in the future require visa sponsorship to work in the United States?', YN, 'Yes'],
  ['Will you now or in the future require sponsorship for employment visa status (e.g., H-1B visa status)?', YN, 'No'],
  ['Do you, now or in the future, require a work permit, visa, or additional right to work support for the country where you are applying?', YN, 'No'],
  ['In what countries do you have the unrestricted right to work?', null, 'India'],
  ['How do you identify? (race/ethnicity)', ['East Asian (inclusive of Chinese, Japanese)', 'South Asian (inclusive of Indian)', 'White'], 'South Asian (inclusive of Indian)'],
  ['Race', ['East Asian', 'White'], null],
  ['Race', ['Asian', 'White'], 'Asian'],
  ['Do you have a physical or mental disability, impairment, or condition that substantially limits major life activity?', ['Yes, I have a disability', 'No, I don’t have a disability', 'I prefer to self describe'], 'No, I don’t have a disability'],
  ['What is your expected graduation date?', ['December 2026/January 2027', 'May/June 2027', 'Other'], null],
  ['What is your expected graduation date?', ['December 2025', 'May/June 2026'], 'May/June 2026'],
  ['Year of Passing', ['2025', '2026'], '2026'],
  ['Do you require relocation assistance?', YN, 'Yes'],
  ['Would you be open to relocating to Bangalore?', YN, 'Yes'],
  ['Are you currently based in Bangalore?', YN, 'Yes'],
  ['Are you currently located in the Bay Area, California?', ['Yes, I am local', 'No, but willing to relocate'], 'No, but willing to relocate'],
  ['Gender', ['Trans man', 'Man', 'Woman'], 'Man'], ['Gender', ['Female', 'Male'], 'Male'],
  ['Do you identify as transgender?', ['Yes', 'No', 'I prefer not to answer'], 'I prefer not to answer'],
  ['What is your total years of experience? (excluding internships)', ['0-2', '2-3', '7+'], '0-2'],
  ['How many years of professional software engineering experience do you have?', ['Less than 5 years', '5–6 years', '10+ years'], 'Less than 5 years'],
  ['How many years of industry experience do you have in software development?', ['4-6 years', '7-12 years'], null],
  ['How many years of experience do you have in consulting?', null, null],
  ['Are you (native) fluent in Dutch?', YN, 'No'], ['Are you fluent in French and English?', YN, 'No'], ['Are you fluent in English?', YN, 'Yes'],
  ['Are you an Indian citizen?', YN, 'Yes'], ['Country of Citizenship', ['Iceland', 'India', 'Indonesia'], 'India'], ['Do you have a valid passport?', YN, 'Yes'],
  ['Current Company', null, 'Not currently employed'], ['Most Recent Employer', null, 'OldCo'],
  ['Please provide the range of salary you seeking in LPA.', null, '12'],
  ['First Name', null, 'Sai Kiran'], ['First Name (as per Aadhaar)', null, 'Sai Kiran'], ['Full name as on your Aadhaar card', null, 'Sai Kiran Rao'],
  ['Aadhaar Number', null, null], ['Name as per Aadhaar', null, 'Sai Kiran Rao'],
  ['Current CTC', null, '0'], ['Expected CTC', null, '1200000'], ['Expected CTC (in Lakhs)', null, '12'],
  ['Notice period (in days)', null, '0'], ['Notice Period', ['15 Days or less', '1 Month', 'Serving Notice Period'], '15 Days or less'],
  ['Notice Period', ['Less than 30 days', '30-60 days'], 'Less than 30 days'], ['Notice Period', ['Immediate', '15 Days'], 'Immediate'], ['Notice Period', ['30 days', '60 days'], null],
  ['Are you an immediate joiner?', YN, 'Yes'], ['Can you join immediately?', YN, 'Yes'], ['Are you available to start immediately?', YN, 'Yes'],
  ['Are you currently serving your notice period?', YN, 'No'],
  ['Are you 18 years of age or above?', YN, 'Yes'], ['Are you willing to Relocate?', YN, 'Yes'], ['Are you an Indian National?', YN, 'Yes'],
  ['If you are not an Indian National but do have a valid Indian work permit, what is the expiry date?', YN, null],
  ['Have you previously been employed by, Duck Creek Technologies, Accenture or any affiliate?', YN, 'No'],
  ['If you have been previously employed by Duck Creek Technologies, Accenture, please provide dates', null, null],
  ['Were you previously an employee of Accenture?', YN, 'No'], ['Are you currently employed by Accenture?', YN, 'No'], ['Have you ever worked for OldCo?', YN, 'Yes'],
  ['If hired, will you require visa sponsorship?', YN, 'No'],
  ['Which social networking platform did you hear about this opportunity from?', ['LinkedIn InMail (Direct messaging)', 'LinkedIn Jobs', 'TikTok'], 'LinkedIn Jobs'],
  ['Where did you hear about this opportunity?', ['Recruitment Website', 'Social Networking Platforms', 'Others'], 'Social Networking Platforms'],
  ['Why do you want to work at Coinbase?', null, 'Why text'],
  ['Are you comfortable with 1 year contract ?', YN, 'Yes'],
  ['Are you comfortable working in PST hours (4pm to 1am IST)?', YN, 'Yes'],
  ['Can you work in the Bangalore office 3 days a week at a minimum?', YN, 'Yes'],
];
let bad = 0;
for (const [q, opts, want] of cases) {
  const label = { raw: q, text: q.toLowerCase(), hint: '' };
  const f = FF.matchField(label, null);
  const el = opts ? null : { tagName: 'TEXTAREA', getAttribute: () => null };
  let got = f && f.get ? f.get(p, FF.buildCtx(p, null), el, label) : null;
  if (opts) { const i = got ? FF.pickOption(opts, got, f.kind) : -1; got = i < 0 ? null : opts[i]; }
  try { assert.equal(got || null, want); } catch (_) { bad++; console.log(`FAIL ${q}\n  want ${want} | got ${got} | field ${f && f.key}`); }
}
for (const [t, want] of [['Dubai', 'abroad'], ['Bengaluru, Karnataka', 'india'], ['Singapore', 'abroad'], ['Pune or London', null], ['Remote', null]]) if (FF.placeMode(t) !== want) { bad++; console.log('FAIL place', t, FF.placeMode(t)); }
console.log(`${cases.length - bad}/${cases.length} passed`);
process.exitCode = bad ? 1 : 0;
