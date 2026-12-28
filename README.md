<img src="icons/logo.svg" width="72" alt="">

# Bharo

Fills job application forms in one click, from a profile kept only in your browser. "Bharo" is Hindi for "fill it in".
Works in Chrome 116 or later, on Workday and other career sites. It never clicks Submit or Next. [Privacy policy](PRIVACY.md)

## Install from this folder
1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** → select this folder, or `dist/bharo` after `node tools/build.mjs`.
4. The profile page opens by itself. Agree to how your data is used, then fill it in once (it saves by itself). Bharo leaves resume uploads to you; to let it attach a saved one, switch on "Attach this saved resume to forms" under Other.
5. Pin the extension (puzzle icon → pin "Bharo").

After editing any file here, click the reload ↻ icon on the extension card.

## Use
1. Open an application page (log in to Workday first, as usual).
2. In the popup pick **India job** or **Abroad job** (changes sponsorship / authorisation / salary answers). If the page itself names the job's city (e.g. Dubai), that wins over this switch.
3. Click **Fill this page** or press **Alt+Shift+F**.
4. Check the colours:
   - 🟩 green: filled
   - 🟨 amber, dashed: filled, please check (salary, notice period, sponsorship, dates, saved answers, consent boxes)
   - 🟥 red: required field it couldn't fill, so do it yourself
   Press Show in the message card to jump to those boxes.
   If the form is embedded from another site, Bharo asks you to allow that site once.
5. Click Next yourself. On Workday, press Fill again on each new step.
6. If you typed answers to new questions, click **Save the answers I typed here**. Next time the
   same question appears, it gets filled from your answer bank.

## AI drafts (optional, free, on your PC)
Popup → **Draft long answers with AI**. Uses Chrome's built-in model: needs Chrome 138+, 22 GB free on the
drive with your Chrome profile, and 16 GB RAM or a GPU with more than 4 GB. The first use downloads the model.
It only drafts long written answers, using only the facts in your profile. You review each one before it goes in.

## How it works
| File | Job |
|---|---|
| `content/dictionary.js` | Label patterns → profile values (India + global terms). Add patterns here if a site's field isn't recognised. |
| `content/core.js` | Label detection, option matching (Male/Man/M, "I am not a protected veteran" → No), date formats, highlighting |
| `content/fill.js` | Fills text, dropdowns, radios, custom dropdowns, type-ahead prompts, resume upload |
| `content/dates.js` | Clicks through calendar popups (read-only date boxes) |
| `shared/theme.css` | Colours and controls shared by all Bharo pages (light and dark) |
| `shared/starter.js` | Default profile, how complete it is; loads `my-profile-import.json` once (raise `STARTER_VERSION` when you add new parts to it) |
| `content/workday.js` | Detects Workday, clicks "Add" for each entry: jobs, education, internships, projects, languages, self introduction, links |
| `ai/` | Side panel that drafts long answers with Chrome's built-in AI |
| `tools/build.mjs` | Makes the store zip in `dist/`; stops if your own details would end up in it |
| `tools/store-images.mjs`, `tools/icons.mjs` | Make the store images and icons |
| `store/LISTING.md` | Text and answers for the Chrome Web Store |
| `tests/e2e.mjs` | Loads the built package into a throwaway Chrome and checks it like a new user (`node tests/e2e.mjs`) |
| `tests/match-test.js` | Real form questions and expected answers (`node tests/match-test.js`) |
| `tests/test.html` | Local test page (run `python -m http.server 8765` here, open `/tests/test.html`) |
| `tests/all.html` | Runs every browser test page at once, about a minute (same server, open `/tests/all.html`) |

Rules it follows: never overwrites a field that already has a value, never ticks consent/terms boxes,
never submits, and skips passwords, OTPs, captchas, Aadhaar, bank details and SSNs.

The `sections`, `universe`, `workday` and `ai` test pages read your own `my-profile-import.json`, which Git ignores.
Use **Export backup** on the profile page to make one.

## Backup
Profile page → Your data → **Export backup** saves a JSON file. **Import backup** restores it (for example on a new PC).
