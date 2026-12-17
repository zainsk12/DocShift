# DocShift

DocShift helps students catch changes and mistakes before they submit a scholarship application. The project was built for **[AWS Winter League 2026](https://unstop.com/hackathons/aws-winter-league-2026-rajiv-gandhi-university-of-knowledge-technologies-rgukt-nuzvid-1820870)**.

**[Open the live demo](https://zainsk12.github.io/DocShift/)** and choose **Try the sample** to compare two fictional scholarship notices.

| Mode | What to upload | What you get |
| --- | --- | --- |
| NoticeLens | Original and revised notices, optional applicant record | Side-by-side changes, evidence, personal impact and a simulator |
| FormGuard | One official notice, a filled application and any supporting files | A readiness report and a checklist of corrections |
| Complete Analysis | Both notices, a filled application and any supporting files | Both reviews, with the application checked against the revision |

Each mode includes a fictional example. Select **Try FormGuard** to explore a filled application with a mismatched percentage, different income figures and an expired certificate. Use **Try both tools** to trace changes from the original notice into the application review.

In the fictional sample, a student with **68%** cleared the original 60% cutoff. The revised notice raises it to 70%, makes a missing certificate mandatory and moves the deadline forward by six days. The income ceiling also drops, but the student still meets it.

![DocShift comparing four scholarship requirements and highlighting the two new issues for the sample applicant](backend/assets/comparison.png)

## Run locally

Install Node.js 24 and npm, then run these commands.

```sh
git clone https://github.com/zainsk12/DocShift.git
cd DocShift
npm ci
npm run build
```

Open `web/index.html` in Chrome. Once built, DocShift works offline without an AWS account. On Windows, use `npm.cmd` if PowerShell blocks `npm`.

## Try NoticeLens

1. Choose **Try the sample**. Select a row to see the source passages side by side, with highlights and PDF page numbers.
2. Choose **Check my impact** to see which changes affect the sample applicant. For a new comparison, you can enter details manually or supply an applicant record.
3. Open **Checklist** to track tasks, print the list or save it as a PDF. You can also export the report and download the revised deadline as a calendar event.
4. In **Simulator**, try 70% marks and an available certificate. Both issues clear in the simulation. The original profile, report and checklist stay unchanged.

## Check an application with FormGuard

1. Choose **Check a form**. Add one official notice and a filled form. Open **Supported format & sample files** for downloadable examples.
2. Add up to ten supporting files, one at a time. Check the document type suggested from the text. For a portrait, select **Passport photo** before uploading the image.
3. Choose **Check application**. Select a category to inspect the findings and open **Source evidence** to see where the values came from. Print the report or save it as a PDF.
4. Review the correction checklist, update the original files and replace them to run a fresh check. Ticking an item records your progress without changing the findings. Standalone checklist ticks last for the current review. In Complete Analysis the corrections appear in the **My impact** checklist.

### Recheck a corrected application

Choose **Recheck corrections** in the readiness report. Replace the corrected form or supporting files in their existing slots, then run **Recheck corrections** on the document screen. Use the same applicant. Changing a notice or switching modes starts a fresh check. Complete Analysis reuses the existing notice comparison during a tracked recheck.

The report compares the last two checks in this tab. A finding is **Resolved** when the corresponding check passes. **Still open** and **New** identify current issues. **Not rechecked** means a previous check or supporting record is unavailable. Select a row to inspect current evidence. Printing the report includes the comparison. Starting over or refreshing clears the history.

For a quick demonstration, choose **Try FormGuard** → **Recheck corrections** → **Try corrected sample**. The sample fixes the contact and declaration errors, reconciles marks and income and adds a certificate. The name variation and expired income certificate still need attention.

### Inspect the source page

- In NoticeLens, select a comparison row and choose **View source pages**. Switch between the original and revised documents using the source selector.
- In FormGuard, choose **View on page** for a finding or expand **Source evidence** and open a specific reference. In the impact report, expand **View evidence**.
- Use the arrow buttons to browse pages, zoom into a region, or choose **Jump to evidence** to return to the cited passage.

The viewer renders PDFs, photos and scans on the device. TXT and DOCX use extracted text. Highlights follow PDF text runs, form fields or OCR lines. Duplicate passages, edited OCR and calculated values can prevent a unique match. Check the page manually when the location is uncertain. The source files stay unchanged.

### What the checks cover

- **Form fields** include contact details, birth date, academic marks, income, declaration status and required questions. Use one labelled value per line. Mark required fields with an asterisk or list them under `Required fields:` in the notice. Basic named PDF text fields and declaration checkboxes are supported. Some PDF forms may need to be exported as a flattened copy.
- **Consistency** compares labelled entries across documents. A small spelling difference or extra initial prompts review. Conflicting values appear side by side. Where only marks obtained and total marks are given, check the calculated percentage against the issuer's grading method.
- **Completeness** looks for a list under `Required documents:` or an explicit instruction to attach a document. Supported types include marksheets, income, bonafide, domicile and caste certificates, identity documents, passport photos, signed declarations and bank passbooks.
- **Eligibility** checks the entered details against the marks threshold, family income limit, bonafide certificate requirement and deadline. The dashboard uses the uploaded form even when the impact report or simulator has been edited.
- **Validity** checks issue and expiry dates against the device date, the closing date and recognized conditions such as `Income certificate must be no older than 6 months`. A bonafide certificate can also be checked against the notice's academic year.

Use fictional records only. These are rule-based checks for printed English and simple layouts. Verify all findings, missing fields, conditional rules and unsupported requirements yourself. A file marked provided means it was identified in the upload. DocShift cannot authenticate documents, inspect signatures, verify a portrait or decide final eligibility.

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
- **Privacy** depends on the selected mode. Offline processing keeps all data on the device. FormGuard runs locally even in a connected build. In connected builds, NoticeLens and Complete Analysis send both notice texts, including corrections and page numbers, to `POST /compare` with a 128 KiB request limit. Original files, applicant records, supporting documents and simulator inputs stay in the browser. Use fictional data only.
- **Saved progress** is optional. The browser stores a fingerprint and completed task IDs for one checklist. **Start over** clears the current session. **Delete all saved progress** removes the saved checklist.

## AWS architecture

The public frontend runs on GitHub Pages. The AWS backend runs in **Asia Pacific (Mumbai), `ap-south-1`**.

```mermaid
flowchart LR
    Pages["GitHub Pages"] --> Browser["DocShift in the browser"]
    Browser -->|GET /demo and POST /compare| Gateway["Amazon API Gateway HTTP API"]
    Gateway --> Lambda["AWS Lambda"]
    Lambda -->|Read two sample PDFs| S3[("Private Amazon S3 bucket")]
    IAM["IAM execution role"] -.->|Grants object read and logging permissions| Lambda
    Lambda --> Logs["Amazon CloudWatch Logs"]
```

| AWS service | Role in DocShift |
| --- | --- |
| **Amazon API Gateway** | Routes `GET /demo` and `POST /compare` to Lambda through the HTTP API's `$default` stage. Its CORS configuration allows the GitHub Pages origin. |
| **AWS Lambda** | On `GET /demo`, reads and returns the two fictional sample PDFs. On `POST /compare`, compares extracted text and returns structured findings, evidence quotes, page numbers and any deadline shift. |
| **Amazon S3** | Stores the fictional sample notices at `demo/v1/original.pdf` and `demo/v1/revised.pdf`. Block Public Access stays enabled. The demo uses the browser's bundled PDFs if the download fails. |
| **AWS Identity and Access Management (IAM)** | The Lambda execution role has `s3:GetObject` access to the two sample keys and permissions to write Lambda logs to CloudWatch. |
| **Amazon CloudWatch Logs** | Records Lambda invocation details, timeouts and errors for troubleshooting. |

### What the cloud receives

The connected **NoticeLens** and **Complete Analysis** modes send extracted text and page numbers from the original and revised notices to the comparison API. OCR, source-page annotations, applicant records, supporting files, FormGuard and the eligibility simulator run in the browser. **DynamoDB and Bedrock are outside the deployed architecture.**

### Deployment and verification

The [AWS deployment guide](backend/AWS.md) covers the Lambda ZIP, private bucket, IAM permissions, API Gateway and publishing the `main` branch's `/docs` folder. The project was deployed on the AWS Free Plan. Eligible AWS usage can draw down Free Tier credits.

The published demo was verified in a signed-out browser. `GET /demo` returned the two S3 files, and `POST /compare` returned **HTTP 200**, **four changed rules** and a deadline **six days earlier**. The browser then showed **two new issues** for the sample applicant. FormGuard's correction recheck and Complete Analysis also passed on the published site.

For a local API test, build the project, run `python backend/local.py` with Python 3.10+, and open [localhost](http://127.0.0.1:8765).

## Tests

The browser tests use Playwright with installed Chrome. Stop the local API before running the API suite so port 8765 is available.

```sh
npm test
npm run test:comparison
npm run test:planner
npm run test:guard
npm run test:recheck
npm run test:recognition
npm run test:ocr
npm run test:api
npm run test:pages
```
