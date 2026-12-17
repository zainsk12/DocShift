"""DocShift notice comparison and fictional demo endpoints."""
import base64
import json
import logging
import os
import pkgutil
import re
from contextlib import closing
from datetime import date

LIMIT = 128 * 1024
DEMO_PDF_LIMIT = 256 * 1024
DEMO_FILES = (
    ("original.pdf", "demo/v1/original.pdf"),
    ("revised.pdf", "demo/v1/revised.pdf"),
)
LOGGER = logging.getLogger(__name__)
FIELDS = [
    ("minimum_marks", "Minimum marks", "percent"),
    ("maximum_income", "Maximum family income", "INR"),
    ("certificate", "Bonafide certificate", "requirement"),
    ("deadline", "Application deadline", "utc_ms"),
]

P = json.loads(pkgutil.get_data(__name__, "patterns.json").decode("utf-8-sig"))
LABELS = [re.compile("^" + p + r"(?=$|[ :=|–—-])") for p in P["notice"]]


def normalize(i, text):
    text = text.removesuffix(".").strip()
    if i == 0:
        m = re.fullmatch(P["marks"], text)
        if m and float(m[1]) <= 100:
            return float(m[1])
    elif i == 1:
        m = re.fullmatch(P["income"], text)
        if m:
            zeros = {"k": 3, "l": 5, "c": 7}.get((m[3] or "")[:1], 0)
            fraction = m[2] or ""
            if fraction[zeros:].strip("0"):
                return None
            digits = m[1].replace(",", "") + fraction[:zeros].ljust(zeros, "0")
            if len(digits) <= 16 and int(digits) < 2**53:
                return int(digits)
    elif i == 2:
        return next((k for k, words in P["cert"].items() if text in words), None)
    else:
        m = re.fullmatch(P["date"], text)
        if not m:
            return None
        name = m[2] or m[4]
        day, year = int(m[1] or m[5] or m[9] or m[10]), int(m[3] or m[6] or m[7] or m[12])
        if name:
            if name == "sept":
                name = "sep"
            month = next((n for n, x in enumerate(P["months"], 1) if name in (x, x[:3])), 0)
        else:
            month = int(m[8] or m[11])
        if m[10] and day <= 12 and day != month:
            return None
        try:
            return (date(year, month, day) - date(1970, 1, 1)).days * 86400000
        except ValueError:
            return None


def extract(pages):
    if not isinstance(pages, list) or not 1 <= len(pages) <= 10:
        raise ValueError
    fields = {key: {"value": None, "evidence": []} for key, _, _ in FIELDS}
    for number, page in enumerate(pages, 1):
        if (not isinstance(page, dict) or set(page) != {"page", "text"}
                or type(page["page"]) is not int or page["page"] != number
                or not isinstance(page["text"], str) or not page["text"].strip()):
            raise ValueError
        lines = [" ".join(s.split()) for s in re.split(r"[\r\n;]+", page["text"]) if s.strip()]
        for n, quote in enumerate(lines):
            clean = re.sub(P["prefix"], "", quote.lower())
            if len(clean) > 1000:
                continue
            for i, pattern in enumerate(LABELS):
                match = pattern.match(clean)
                if not match:
                    continue
                raw = re.sub(P["sep"], "", clean[match.end():], count=1)
                value = normalize(i, raw)
                if value is None and n+1 < len(lines) and len(lines[n+1]) < 200:
                    value = normalize(i, (raw + " " + lines[n+1].lower()).strip())
                    if value is not None:
                        quote += " " + lines[n+1]
                field = fields[FIELDS[i][0]]
                field["evidence"].append({"page": number, "quote": quote})
                field["value"] = value if len(field["evidence"]) == 1 else None
                break
    return fields


def compare(payload):
    if not isinstance(payload, dict) or set(payload) != {"original", "revised"}:
        raise ValueError
    left, right = extract(payload["original"]), extract(payload["revised"])
    rules, warnings = [], []
    for key, label, unit in FIELDS:
        before, after = left[key], right[key]
        x, y = before["value"], after["value"]
        status = "unchanged" if x == y else "changed"
        if x is None or y is None:
            status = "review"
            warnings.append(label + " needs review")
        days = (y - x) // 86400000 if key == "deadline" and status == "changed" else 0
        rules.append(dict(key=key, unit=unit, before=before, after=after, status=status, days=days))
    return dict(rules=rules, warnings=warnings)


def response(status, data):
    return {"statusCode": status, "headers": {"content-type": "application/json",
            "cache-control": "no-store"}, "body": json.dumps(data, ensure_ascii=False)}


def read_demo_files(bucket):
    # Import the runtime SDK only for this route so local comparisons need no SDK.
    import boto3
    from botocore.exceptions import BotoCoreError, ClientError

    files = []
    try:
        s3 = boto3.client("s3")
        for name, key in DEMO_FILES:
            obj = s3.get_object(Bucket=bucket, Key=key)
            with closing(obj["Body"]) as stream:
                pdf = stream.read(DEMO_PDF_LIMIT + 1)
            if len(pdf) > DEMO_PDF_LIMIT or not pdf.startswith(b"%PDF-"):
                LOGGER.error("Unexpected content for demo file %s", name)
                return None
            files.append({
                "name": name,
                "contentType": "application/pdf",
                "base64": base64.b64encode(pdf).decode("ascii"),
            })
    except ClientError as error:
        LOGGER.error("S3 demo read failed: %s", error.response["Error"]["Code"])
        return None
    except BotoCoreError as error:
        LOGGER.error("S3 demo read failed: %s", type(error).__name__)
        return None
    return files


def lambda_handler(event, context):
    method = event.get("requestContext", {}).get("http", {}).get("method")
    if method == "GET" and event.get("rawPath") == "/demo":
        # A Function URL provides $default. Serve demo files through API Gateway.
        if event.get("routeKey") != "GET /demo":
            return response(404, {"error": "Unknown route"})
        bucket = os.environ.get("DOCSHIFT_DEMO_BUCKET")
        if not bucket:
            return response(503, {"error": "Demo files are not configured"})
        files = read_demo_files(bucket)
        if files is None:
            return response(502, {"error": "Demo files could not be loaded"})
        return response(200, {"files": files})
    if method != "POST":
        return response(405, {"error": "POST required"})
    if event.get("rawPath") != "/compare":
        return response(404, {"error": "Unknown route"})
    content_type = event.get("headers", {}).get("content-type", "")
    if event.get("version") == "2.0" and content_type.partition(";")[0].strip().lower() != "application/json":
        return response(415, {"error": "Use application/json"})
    try:
        body = event.get("body")
        if not isinstance(body, str):
            raise ValueError
        data = base64.b64decode(body, validate=True) if event.get("isBase64Encoded") else body.encode()
        if len(data) > LIMIT:
            return response(413, {"error": "Notice text exceeds 128 KiB"})
        payload = json.loads(data.decode("utf-8"))
        result = compare(payload)
        json.dumps(result, ensure_ascii=False).encode()
        return response(200, result)
    except (ValueError, RecursionError):
        return response(400, {"error": "Expected original and revised arrays of numbered text pages"})
