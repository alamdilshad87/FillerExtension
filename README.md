# Filler — job application autofill (personal, offline, free)

A Chrome/Edge/Brave extension that fills job application forms (Workday + random career sites)
from one profile stored **only in your browser**. It never clicks Submit/Next.

## Install (2 minutes)
1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** → select this `Filler` folder.
4. The profile page opens automatically. Fill it once (it auto-saves). Filler leaves resume uploads to you; to let it attach a saved one, switch on "Attach this saved resume to forms" under Other.
5. Pin the extension (puzzle icon → pin "Filler").

After editing any file here, click the reload ↻ icon on the extension card.

## Use
1. Open an application page (log in to Workday first, as usual).
2. In the popup pick **India job** or **Abroad job** (changes sponsorship / authorisation / salary answers). If the page itself names the job's city (e.g. Dubai), that wins over this switch.
3. Click **Fill this page** or press **Alt+Shift+F**.
4. Check the colours:
   - 🟩 green: filled
   - 🟨 yellow: filled, please check (salary, notice period, sponsorship, dates, saved answers, consent boxes)
   - 🟥 red: required field it couldn't fill, so do it yourself
5. Click Next yourself. On Workday, press Fill again on each new step.
6. If you typed answers to new questions, click **Save my answers from this page**. Next time the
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
| `shared/starter.js` | Default profile; loads `my-profile-import.json` once (raise `STARTER_VERSION` when you add new parts to it) |
| `content/workday.js` | Detects Workday, clicks "Add" for each entry: jobs, education, internships, projects, languages, self introduction, links |
| `ai/` | Side panel that drafts long answers with Chrome's built-in AI |
| `tests/match-test.js` | Real form questions and expected answers (`node tests/match-test.js`) |
| `tests/test.html` | Local test page (run `python -m http.server 8765` here, open `/tests/test.html`) |
| `tests/all.html` | Runs every browser test page at once, about a minute (same server, open `/tests/all.html`) |

Rules it follows: never overwrites a field that already has a value, never ticks consent/terms boxes,
never submits, and skips passwords, OTPs, captchas, Aadhaar, bank details and SSNs.

The `sections`, `universe`, `workday` and `ai` test pages read your own `my-profile-import.json`, which Git ignores.
Use **Export backup** on the profile page to make one.

## Backup
Profile page → **Export backup** saves a JSON file. **Import backup** restores it (for example on a new PC).
