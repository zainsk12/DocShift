# DocShift | AWS Winter League 2026

**Goal** Help a student see which revised scholarship rules change their next action. Aim for a judge to find the new marks issue and its source in under a minute.

Open [the local walkthrough](web/index.html) in a browser. No installation or account needed. Follow the three tabs, change 68 to 70 and tick the certificate box. Reset to repeat. The PDFs in samples are real text files with fictional content. Screen values are preset. Run the preview smoke test from this directory with `node tests/preview.cjs`.

## Delivery calendar · IST

| Phase | Target | Exit condition |
|---|---|---|
| 1 · Planning | 16 Dec | Scope, sample documents, local preview, API contract and test cases ready |
| 2 · Frontend | 16–17 Dec | Responsive upload and sample paths, PDF text extraction with page numbers, editable profile, evidence and print report work against fixtures |
| 3 · Backend then AWS | 18 Dec | Python rules pass locally, then deploy Lambda and API Gateway with AWS SAM and connect a staging site |
| 4 · Testing and deployment | 19 Dec | Publish static site on Amplify, test production link signed out on phone and laptop, capture evidence, draft Builder Center article |
| 5 · Submission | 20 Dec | Aim for 6 PM IST, ahead of the 11:59 PM IST deadline shown on Unstop. Publish and verify article, submit via official form, save receipt |

## Design and scope

1. **Documents** — Two labelled slots for original and revised English text PDFs. Optional applicant record or manual profile. Offer a one-click fictional example. Show file names and replace/remove controls. Limit each PDF to 2 MB and 10 pages for the demo. Reject encrypted or unreadable files with a clear recovery message.
2. **Changes** — Compare minimum marks, maximum family income in INR, certificate requirement and deadline. Preserve source quotes, page numbers and both values. Show unchanged rules separately. Missing or contradictory text needs review. Never infer that a missing rule was waived.
3. **My impact** — Evaluate the same profile against both versions. Separate new issues from existing issues, resolved issues and unchanged results. Show deadlines as dates and days moved. Allow corrections with a manual override label. Print the report with evidence. Never claim the scholarship will be awarded.

Use navy headings, green for confirmed checks and amber for attention. Always pair colors with words. Stack fields on phones. Keep visible keyboard focus and announce updated results. No readiness score that could hide a blocking issue.

**Limits** Support the supplied labelled format and tested variants first. No scanned documents, identity verification, accounts, persistent history, reminders or AI required for launch. Use synthetic records only. Display a warning before file selection.

## Technical plan

Use a static HTML/CSS/JS frontend with PDF.js for local text extraction. Keep files and applicant values in browser memory. Send only fictional notice text to the API. AWS Lambda handles rule extraction, normalization and version comparison. Run personal checks in the browser. No database or S3 uploads needed for this version. Add a local Python HTTP adapter so frontend integration can be tested before AWS.

**POST /compare** accepts JSON with original and revised arrays of page objects. Example page and response row below. Return a rules array plus warnings. Limit combined UTF-8 request size to 128 KiB. Use 400 for malformed input and 413 for oversize requests. Unsupported fields produce review warnings.

~~~json
{"original":[{"page":1,"text":"Minimum marks: 60%"}],"revised":[{"page":1,"text":"Minimum marks: 70%"}]}
~~~
~~~json
{"rules":[{"key":"minimum_marks","unit":"percent","status":"changed","before":{"value":60,"page":1,"quote":"Minimum marks: 60%"},"after":{"value":70,"page":1,"quote":"Minimum marks: 70%"}}],"warnings":["Income, certificate and deadline need review"]}
~~~

Before cloud deployment confirm AWS console access, plan, credit balance, expiry and applicable services. Builder ID alone is insufficient. Set a low budget alert, API throttling and a Lambda concurrency limit. Alerts do not cap charges. Restrict browser origins to the deployed site, omit request bodies from logs and keep credentials out of code. If cost coverage is unclear, continue local testing. After judging, remove unused resources and check billing.

## Acceptance checklist

- A17 at 68% passes 60% and fails 70%. Missing certificate becomes a new issue. Income of INR 240000 passes both limits. Deadline moves six days earlier.
- At 70% and INR 250000 both inclusive thresholds pass. At 59% the marks issue already existed. At INR 250001 income becomes a new issue.
- Reversing versions resolves the two sample issues. Identical notices yield zero changes. Unknown data never counts as a pass.
- Test empty, oversized, scanned and encrypted PDFs, duplicate fields, malformed dates, offline API and retry. Inspect network traffic for applicant data. Check keyboard navigation, mobile layout and printed evidence.
- Verify the live sample works in a private window without login. Record actual outcomes, screenshots, architecture, costs and limitations for the article.

## Submission packet

Check organizer announcements for the final submission form and any article tags or extra fields. Document the problem, features, stack, AWS role, one implementation challenge, test results and limitations. Include live demo and published Builder Center article URLs. Keep the article and Challenge 2 post accessible. Save the submission confirmation. Do not claim planned capabilities as implemented.
