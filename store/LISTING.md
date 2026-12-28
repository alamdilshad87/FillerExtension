# Chrome Web Store: what to paste where

Upload file: `dist/bharo-1.0.0.zip` (make it with `node tools/build.mjs`).

## Store listing tab
**Name and short description** come from the package.

**Description**
```
Bharo fills job application forms from a profile you type once. "Bharo" is Hindi for "fill it in".

Open an application, press Fill (or Alt+Shift+F), and Bharo puts your details in the right boxes: contact details, address, work, education, projects, skills, salary, notice period, visa questions and more.

MADE FOR INDIA AND ABROAD
Keep separate answers for Indian and foreign jobs: work permission, sponsorship, relocation and expected salary. If the page names the job's city, Bharo picks the right set.

YOU CAN SEE WHAT IT DID
• Green: filled
• Amber: filled, please check
• Red: needs you, with the reason
Press Show to jump to those boxes.

YOU STAY IN CONTROL
• It never submits a form and never ticks consent boxes for you
• It does not change boxes you already filled
• It skips passwords, one-time codes, Aadhaar, bank details and social security numbers

PRIVATE
Your profile stays in your browser. No account, no server, no tracking. Delete everything with one button.

MORE
• Remembers your answers to new questions for next time
• Can draft long answers with Chrome's built-in AI, on your computer (needs a recent computer and a one-time download by Chrome)
• Adds job, education and project sections on Workday-style forms
• Free

Every site builds its forms differently, so some boxes may still need you. Always review a form before you send it.

Bharo is independent and is not connected with Workday or any employer.
```

**Category:** Workflow & Planning (or Tools)  **Language:** English

**Graphics** (all in `store/images/`)
| Field | File |
|---|---|
| Store icon | `icons/icon128.png` |
| Screenshots, in order | `screenshot-1.png` to `screenshot-4.png` |
| Small promo tile | `promo-small-440x280.png` |
| Marquee promo tile | `promo-marquee-1400x560.png` |

**Homepage URL:** https://github.com/alamdilshad87/FillerExtension
**Support URL:** https://github.com/alamdilshad87/FillerExtension/issues

## Privacy tab
**Single purpose**
```
Fill job application forms with details the user has saved in the extension.
```
**Permission reasons**
| Permission | Paste this |
|---|---|
| storage | Saves the user's profile and saved answers in their own browser, so they can be reused on the next application. |
| scripting | Runs the form-filling code in the current page after the user presses Fill, Save the answers I typed here, or Find questions. |
| activeTab | Gives access to the page the user is on, only after they click the extension or its shortcut. |
| sidePanel | Shows the AI drafts panel next to the form, so the user can review a draft while seeing the question. |
| Host permission (optional) | Not requested at install. Many employers embed their form from another site (for example a Greenhouse form in a company careers page). activeTab does not cover that frame, so when the user presses "Allow and fill", the extension requests that one site only. The list is https://*/* because employers' form hosts cannot be known in advance. |

**Remote code:** No, I am not using remote code.

**Data usage:** tick these, because Bharo handles them even though they stay on the user's computer:
- Personally identifiable information
- Health information (the optional disability answer)
- Financial and payment information (salary; no card or bank details)
- Website content (form questions and answers)

Leave the others unticked: authentication information, personal communications, location, web history, user activity.
The exact wording in the form may differ slightly. Tick all three certification statements; they are true for Bharo.

**Privacy policy URL:** https://github.com/alamdilshad87/FillerExtension/blob/main/PRIVACY.md (works after `PRIVACY.md` is pushed to `main`)

## Test instructions tab
```
No login is needed.
1. After installing, the profile page opens. Press "I agree, set up my profile" and type a first name, last name, email and phone.
2. Open any job application form.
3. Click the Bharo icon, then "Fill this page". Matching boxes are filled and outlined. Nothing is submitted.
```

## Steps only you can do
1. Register at https://chrome.google.com/webstore/devconsole: accept the agreement and pay the one-time fee. The account's email cannot be changed later.
2. Press **New item** and upload the zip.
3. Fill in the tabs above and press **Submit for review**.

Reviews usually take a few days and can take a few weeks.

## Next versions
Raise `version` in `manifest.json`, then run `node tools/build.mjs` and `node tests/e2e.mjs`, and upload the new zip.
