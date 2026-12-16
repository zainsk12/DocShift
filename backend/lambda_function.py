"""Stateless Lambda Function URL endpoint for fictional notices."""
import base64
import json
import re
from datetime import date

LIMIT = 128 * 1024
FIELDS = [
    ("minimum_marks", "Minimum marks", "percent"),
    ("maximum_income", "Maximum family income", "INR"),
    ("certificate", "Bonafide certificate", "requirement"),
    ("deadline", "Application deadline", "utc_ms"),
]
MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()


def normalize(key, text):
    if key == "minimum_marks" and re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]+)?\s*%", text):
        n = float(text[:-1])
        return n if n <= 100 else None
    if key == "maximum_income" and re.fullmatch(
        r"(?:(?:INR|₹|Rs\.?)\s*)?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,2}(?:,[0-9]{2})+,[0-9]{3})", text, re.I
    ):
        digits = re.sub("[^0-9]", "", text)
        if len(digits) <= 16 and int(digits) < 2**53:
            return int(digits)
    if key == "certificate" and text.lower() in ("required", "optional"):
        return text.capitalize()
    if key == "deadline" and re.fullmatch(r"[0-9]{1,2} [A-Za-z]{3} 20[0-9]{2}", text):
        day, month, year = text.split()
        try:
            d = date(int(year), MONTHS.index(month.lower()) + 1, int(day))
            return (d - date(1970, 1, 1)).days * 86400000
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
        for line in page["text"].splitlines():
            quote = " ".join(line.split())
            name, sep, raw = quote.partition(":")
            if not sep:
                continue
            name = re.sub(r"^\d+[.)]?\s+", "", name.strip()).lower()
            for key, label, _ in FIELDS:
                if name == label.lower():
                    field = fields[key]
                    field["evidence"].append({"page": number, "quote": quote})
                    field["value"] = normalize(key, raw.strip()) if len(field["evidence"]) == 1 else None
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


def lambda_handler(event, context):
    method = event.get("requestContext", {}).get("http", {}).get("method")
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
