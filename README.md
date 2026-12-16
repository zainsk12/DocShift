# DocShift | AWS Winter League 2026

**Goal** Help a student see which revised scholarship rules change their next action. Aim for a judge to find the new marks issue and its source in under a minute.

## Run Phase 2 locally

Use Node.js 24 and npm. From the repository root run `npm ci`, then `npm run build`. On Windows PowerShell use `npm.cmd` if script execution is restricted. Open `web/index.html` in current Chrome. The generated `web/app.bundle.js` includes PDF.js and the three fictional PDFs and is ignored by Git. Rebuild after changes to scripts or samples. For GitHub Pages run `npm run pages -- https://YOUR-ID.lambda-url.ap-south-1.on.aws/` with your real public Function URL. Publish the generated docs folder from main. Run `npm run test:pages` to simulate both hosts locally.

Choose **Try the sample**, expand a change to inspect both pages, then choose **Check my impact**. Change 68 to 70 and mark the certificate available. Both new issues should clear. Print or save as PDF to include all evidence. Start over clears the tab. For uploads, open **Supported format & sample files**. Use one labelled field per line, dates like 24 Dec 2026 and fictional data only. Mix PDF, DOCX and UTF-8 TXT in any slot. Try samples/original.pdf with samples/revised-phrases.txt and samples/profile-phrases.txt. Expect four changes, two new issues and a deadline six days earlier.

## Review the notices side by side

Select **Try the sample**, then select a row on **Changes**. Both documents scroll to the matching source text. Use the arrows or the field selector to move between rules. Choose **All passages** to see other wording differences. Press Escape to return. On narrow screens the two reading panes stack. The reader shows extracted text with normalized spacing, not the file’s original layout.

- **Added** and **Removed** describe a certificate becoming required or optional. Use **Documents → Swap notices → Compare notices** to try the reverse direction.
- **Modified** shows a change in marks, income or deadline. **Unchanged** means the extracted values match, even with different wording.
- **Review** covers unsupported, missing or repeated entries. A one-sided match alone cannot establish that a rule was added or removed. Other lines tagged **Original only** or **Revised only** are text differences and do not change the eligibility checks.
- Edit **My impact**, then return to **Changes** to see the updated personal indicators. Run `npm run test:comparison` for the browser checks.

## Recognition

The browser and Python share backend/patterns.json. Run `npm run test:recognition` to compare results against the packaged function. Use a label and value on one line, adjacent lines or simple two-column rows. Bullets, numbered lists and semicolon-separated fields work. Examples include “Minimum percentage – 70 percent”, “Income ceiling: ₹2.5 lakh”, “Bona fide certificate is not required” and “Apply by 24th December 2026”. Numeric dates use day-first order when unambiguous. Prefer YYYY-MM-DD. Missing, repeated or unsupported values need review.

Evidence shows original wording with normalized spacing and PDF page numbers. DOCX body text and TXT are treated as one continuous document without page numbers. Complex tables, headers, scans, category-specific exceptions and unrestricted prose can be missed. Verify the quoted evidence before relying on any result.

Run `npm test` with Chrome installed to rebuild and run Playwright locally. Set BROWSER_CHANNEL to msedge for Edge. Tests cover extraction, uploads, threshold boundaries, profile edits, mobile widths, network isolation, identical notices, reversed notices and print generation.

## Phase 3 local backend

After the frontend build, run `python backend/local.py` from the root and open http://127.0.0.1:8765. Check for **Local Python API**. Directly opening web/index.html still runs offline. Both modes keep applicant details in the browser. Stop the server with Ctrl+C.

Run `npm run test:api` with port 8765 free. Python 3.10+ needs no extra packages. Rebuild the Lambda archive with `npm run package:lambda`. See [manual AWS setup](backend/AWS.md). Cloud deployment is pending.

## Delivery calendar · IST

| Phase | Target | Exit condition |
|---|---|---|
| 1 · Planning | 16 Dec | Scope, sample documents, local preview, API contract and test cases ready |
| 2 · Frontend | 16–17 Dec | Responsive upload and sample paths, PDF text extraction with page numbers, editable profile, evidence and print report work against fixtures |
| 3 · Backend then AWS | 18 Dec | Python rules pass locally, then deploy Lambda with a Function URL via the AWS console and connect a staging site |
| 4 · Testing and deployment | 19 Dec | Publish static site on GitHub Pages, test production link signed out on phone and laptop, capture evidence, draft Builder Center article |
| 5 · Submission | 20 Dec | Aim for 6 PM IST, ahead of the 11:59 PM IST deadline shown on Unstop. Publish and verify article, submit via official form, save receipt |

## Design and scope

1. **Documents** — Two labelled slots for original and revised English documents. Optional applicant record or manual profile. Offer a one-click fictional example. Show file names and replace/remove controls. Limit files to 2 MB and PDFs to 10 pages for the demo. Reject encrypted or unreadable files with a clear recovery message.
2. **Changes** — Compare minimum marks, maximum family income in INR, certificate requirement and deadline. Preserve source quotes, page numbers and both values. Show unchanged rules separately. Missing or contradictory text needs review. Never infer that a missing rule was waived.
3. **My impact** — Evaluate the same profile against both versions. Separate new issues from existing issues, resolved issues and unchanged results. Show deadlines as dates and days moved. Allow corrections with a manual override label. Print the report with evidence. Never claim the scholarship will be awarded.

Use navy headings, green for confirmed checks and amber for attention. Always pair colors with words. Stack fields on phones. Keep visible keyboard focus and announce updated results. No readiness score that could hide a blocking issue.

**Limits** Support the supplied labelled format and tested variants first. No scanned documents, identity verification, accounts, persistent history, reminders or AI required for launch. Use synthetic records only. Display a warning before file selection.

## Technical plan

Use a static HTML/CSS/JS frontend with PDF.js for local text extraction. Keep files and applicant values in browser memory. Send only fictional notice text to the API. AWS Lambda handles rule extraction, normalization and version comparison. Run personal checks in the browser. No database or S3 uploads needed for this version. Use the local Python HTTP adapter so frontend integration can be tested before AWS.

**POST /compare** accepts JSON with original and revised arrays of page objects. Example page and response row below. Return a rules array plus warnings. Limit combined UTF-8 request size to 128 KiB. Use 400 for malformed input and 413 for oversize requests. Unsupported fields produce review warnings.

~~~json
{"original":[{"page":1,"text":"Minimum marks: 60%"}],"revised":[{"page":1,"text":"Minimum marks: 70%"}]}
~~~
~~~json
{"rules":[{"key":"minimum_marks","unit":"percent","status":"changed","days":0,"before":{"value":60,"evidence":[{"page":1,"quote":"Minimum marks: 60%"}]},"after":{"value":70,"evidence":[{"page":1,"quote":"Minimum marks: 70%"}]}],"warnings":["Income, certificate and deadline need review"]}
~~~

Before cloud deployment confirm AWS console access, plan, credit balance, expiry and applicable services. Builder ID alone is insufficient. Set a low budget alert and a Lambda concurrency limit. Alerts do not cap charges. Restrict browser origins to the deployed site, omit request bodies from logs and keep credentials out of code. If cost coverage is unclear, continue local testing. After judging, remove unused resources and check billing.

## Acceptance checklist

- A17 at 68% passes 60% and fails 70%. Missing certificate becomes a new issue. Income of INR 240000 passes both limits. Deadline moves six days earlier.
- At 70% and INR 250000 both inclusive thresholds pass. At 59% the marks issue already existed. At INR 250001 income becomes a new issue.
- Reversing versions resolves the two sample issues. Identical notices yield zero changes. Unknown data never counts as a pass.
- Test empty, oversized, scanned and encrypted PDFs, duplicate fields, malformed dates, offline API and retry. Inspect network traffic for applicant data. Check keyboard navigation, mobile layout and printed evidence.
- Verify the live sample works in a private window without login. Record actual outcomes, screenshots, architecture, costs and limitations for the article.

## Submission packet

Check organizer announcements for the final submission form and any article tags or extra fields. Document the problem, features, stack, AWS role, one implementation challenge, test results and limitations. Include live demo and published Builder Center article URLs. Keep the article and Challenge 2 post accessible. Save the submission confirmation. Do not claim planned capabilities as implemented.
