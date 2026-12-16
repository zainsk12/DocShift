# DocShift

DocShift compares two versions of a scholarship notice and shows students which changes affect their application. It checks minimum marks, family income, the bonafide certificate requirement and the application deadline. Each result links back to the wording in both notices.

In the fictional sample, a student with **68%** cleared the original 60% cutoff. The revised notice raises it to 70%, makes a missing certificate mandatory and moves the deadline forward by six days. The income ceiling also drops, but the student still meets it.

![DocShift comparing four scholarship requirements and highlighting the two new issues for the sample applicant](assets/comparison.png)

## Run locally

Install Node.js 24 and npm, then run these commands.

```sh
git clone https://github.com/zainsk12/DocShift.git
cd DocShift
npm ci
npm run build
```

Open `web/index.html` in Chrome. Once built, DocShift works offline without an AWS account. On Windows, use `npm.cmd` if PowerShell blocks `npm`.

## Try the sample

1. Choose **Try the sample**. Select a row to see the source passages side by side, with highlights and PDF page numbers.
2. Choose **Check my impact** to see which changes affect the sample applicant. For a new comparison, you can enter details manually or supply an applicant record.
3. Open **Checklist** to track tasks, print the list or save it as a PDF. You can also export the report and download the revised deadline as a calendar event.
4. In **Simulator**, try 70% marks and an available certificate. Both issues clear in the simulation. The original profile, report and checklist stay unchanged.

## Compare scans and photos

Choose **Compare notices** and upload the fictional [original notice](samples/original.pdf), [scanned revision](samples/scanned-revision.pdf) and [applicant record](samples/profile.pdf). The revision combines a scanned first page with a searchable second page.

| File type | Limit per file |
| --- | --- |
| PDF, including scanned and mixed pages | 12 MB, 10 pages |
| JPEG, PNG, WebP | 12 MB |
| DOCX, UTF-8 TXT | 2 MB |

DocShift reads printed English from photos and PDF pages without selectable text. Choose **Scan as images** if a PDF has a faulty text layer. Rotate the page if needed, check amounts and dates against the preview, correct any errors and choose **Confirm text** for each scanned page.

Use clear print, simple tables or one labelled field per line. Month names or `YYYY-MM-DD` help avoid ambiguous dates. Handwriting, complex layouts and password-protected files are unsupported. Missing or conflicting rules are flagged for review. Always check the official notice before applying. DocShift cannot determine final eligibility or submit applications.

## How it works

- **Document reading** runs in the browser. PDF.js reads searchable PDFs, fflate unpacks DOCX files and Tesseract.js runs English OCR in a web worker. The build bundles the OCR engine and language data separately so they load only when needed.
- **Comparison** uses [shared patterns](backend/patterns.json) to recognize different labels, date formats and rupee amounts, including lakh notation. The [browser](web/rules.mjs) and [Python](backend/lambda_function.py) implementations normalize values before comparing them.
- **Privacy** depends on the selected mode. Offline processing keeps all data on the device. Connected builds send both notice texts, including corrections and page numbers, to `POST /compare` with a 128 KiB request limit. Files, applicant records and simulator inputs stay in the browser. Use fictional data only.
- **Saved progress** is optional. The browser stores a fingerprint and completed task IDs for one checklist. **Start over** clears the current session. **Delete all saved progress** removes the saved checklist.

## Optional Python API and AWS deployment

After building, run `python backend/local.py` with Python 3.10+ and open [localhost](http://127.0.0.1:8765) to test the Lambda handler locally.

The [deployment guide](backend/AWS.md) covers packaging the Python handler for AWS Lambda and configuring a GitHub Pages frontend. The connected setup has been tested locally with a simulated Function URL. Publishing the site and provisioning AWS resources are separate steps.

## Tests

The browser tests use Playwright with installed Chrome. Stop the local API before running the API suite so port 8765 is available.

```sh
npm test
npm run test:comparison
npm run test:planner
npm run test:recognition
npm run test:ocr
npm run test:api
npm run test:pages
```
