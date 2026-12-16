# DocShift | Manual deployment

The app runs offline unless you explicitly build a connected site. Use fictional documents only. No AWS keys belong in this project.

## 1. Create a private function

Run `npm run package:lambda` from the repository root to generate `backend/docshift.zip`.

1. Keep the free plan. Review the Console Home credit indicator. Skip any paid upgrade. An optional budget alert does not limit usage.
2. Choose Asia Pacific (Mumbai) and open Lambda → Functions → Create function.
3. Select Author from scratch, name docshift-compare, Python 3.13, x86_64. Keep the default new execution role with basic logging permissions. Leave Function URL, VPC and additional integrations off. Create function.
4. In Code → Upload from → .zip file, choose backend/docshift.zip and save. Check the runtime handler is lambda_function.lambda_handler.
5. In Test create a private event called DocShiftSample. Paste backend/event.json, save and test. Expect statusCode 200, four changed rules and deadline days -6. If anything fails, keep the function private while troubleshooting.

## 2. Prepare for public access

1. Check Configuration → Concurrency. If available, set reserved concurrency to 2. Avoid provisioned concurrency. If the quota prevents this, pause to review the risk before going public.
2. Limit CloudWatch log retention to a few days. Do not log notice text.
3. Public traffic can consume credits. Neither CORS nor reserved concurrency caps total usage. If zero credit consumption is mandatory, keep the app offline.
4. When ready for the demo, choose Configuration → Function URL → Create function URL. Select NONE only if you accept unauthenticated public access. Keep BUFFERED. Review the public permission notice.
5. Configure CORS on the Function URL. Remove wildcard entries. Set allowed origin to https://zainsk12.github.io (no slash or repository path), allowed method POST, allowed header content-type. Leave credentials off. Save. Lambda handles the browser preflight.
6. Copy the base Function URL. Opening it in a browser sends GET, which correctly produces 405. The app sends POST to /compare.

## 3. Prepare GitHub Pages

1. Replace the example URL in `npm run pages -- https://YOUR-ID.lambda-url.ap-south-1.on.aws/` with your public Function URL. This generates `docs/` with the comparison endpoint. Run `npm run test:pages` for a local simulation before publishing.
2. Once the generated docs/ files are committed and pushed, open GitHub repository Settings → Pages → Deploy from a branch → main → /docs → Save. GitHub Free requires a public repository.
3. Visit https://zainsk12.github.io/DocShift/ signed out. Confirm Cloud comparison. Try the sample and check four changes and two new issues. Only the two notice texts and page numbers should appear in the request.
4. Monitor invocations and remaining credits. After judging, delete the public Function URL and review remaining permissions, logs and resources.

[Lambda URL configuration](https://docs.aws.amazon.com/lambda/latest/dg/urls-configuration.html) · [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
