# Deploy DocShift

The [published site](https://zainsk12.github.io/DocShift/) uses GitHub Pages and an AWS backend in Asia Pacific (Mumbai). Use fictional files for the demo. Keep AWS credentials out of the repository.

## Lambda

1. Run `npm run package:lambda` from the repository root to generate `backend/docshift.zip`.
2. In Mumbai, create an Event Function with Python 3.13 and x86_64. Use an execution role with basic CloudWatch logging permissions. Leave VPC and Function URL disabled for a fresh deployment.
3. Upload the ZIP and confirm the handler is `lambda_function.lambda_handler`. Set the timeout to 10 seconds for the S3 sample reads.
4. Create a private test event from [event.json](event.json). Expect HTTP status 200, four changed rules, and a revised deadline six days earlier.

## Private sample bucket

1. In Mumbai, create a general purpose S3 bucket with Block all public access enabled and default SSE-S3 encryption.
2. Upload the [original](../samples/original.pdf) and [revised](../samples/revised.pdf) fictional notices as `demo/v1/original.pdf` and `demo/v1/revised.pdf`.
3. Add an IAM policy to the Lambda execution role granting `s3:GetObject` on the two exact object ARNs. Set the Lambda environment variable `DOCSHIFT_DEMO_BUCKET` to the bucket name.
4. Run a private Lambda test event with the following JSON. Expect status 200 and a response containing the two PDF filenames and their Base64 data.

```json
{
  "version": "2.0",
  "routeKey": "GET /demo",
  "rawPath": "/demo",
  "requestContext": {
    "http": { "method": "GET", "path": "/demo" }
  }
}
```

## HTTP API and GitHub Pages

1. In Mumbai, create an API Gateway HTTP API with an auto-deploying `$default` stage. Attach `GET /demo` and `POST /compare` to the Lambda integration using payload format 2.0.
2. Set the allowed CORS origin to `https://zainsk12.github.io`, methods to `GET` and `POST`, and allowed header to `content-type`. Leave credentials off. Adjust the origin if publishing under a different GitHub account.
3. Build the frontend with the HTTP API's base invoke URL. The build writes the connected site to `docs/`.

   ```sh
   npm ci
   npm run pages -- https://YOUR-API-ID.execute-api.ap-south-1.amazonaws.com
   ```

4. Commit and push `docs/`. In GitHub **Settings → Pages**, select **Deploy from a branch → main → /docs**.
5. Open the published site in a signed-out browser session and choose **Try the sample**. Verify that `GET /demo` returns both PDFs and `POST /compare` returns 200. The page should display four confirmed changes and two new issues for the fictional applicant. Confirm that the comparison request contains just the two extracted notices.

Monitor Lambda invocations and Free Plan credits during the demo. API Gateway throttling is a best-effort request limit. If you kept a legacy Lambda Function URL for rollback, review whether to retire it after verifying the HTTP API deployment and confirming nothing else uses it.

[HTTP API Lambda integrations](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-develop-integrations-lambda.html) · [HTTP API CORS](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-cors.html) · [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
