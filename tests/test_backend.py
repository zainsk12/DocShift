import base64
import json
import unittest
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, call, patch
from backend.lambda_function import lambda_handler, LIMIT

OLD = "01 Minimum marks: 60%\nMaximum family income: INR 300000\nBonafide certificate: Optional\nApplication deadline: 30 Dec 2026"
NEW = "Minimum marks: 70%\nMaximum family income: ₹2,50,000\nBonafide certificate: Required\nApplication deadline: 24 Dec 2026"


def event(a=OLD, b=NEW):
    return {"rawPath": "/compare", "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps({"original": [{"page": 1, "text": a}],
                                "revised": [{"page": 1, "text": b}]})}


def rules(e):
    return json.loads(lambda_handler(e, None)["body"])["rules"]


class Backend(unittest.TestCase):
    def test_changes(self):
        rows = rules(event())
        self.assertEqual([r["status"] for r in rows], ["changed"]*4)
        self.assertEqual(rows[1]["after"]["value"], 250000)
        self.assertEqual(rows[3]["days"], -6)
        self.assertEqual(rules(event(NEW, OLD))[3]["days"], 6)

    def test_same_base64(self):
        e = event(OLD, OLD)
        e.update(isBase64Encoded=True, body=base64.b64encode(e["body"].encode()).decode())
        self.assertTrue(all(r["status"] == "unchanged" for r in rules(e)))

    def test_ambiguous(self):
        rows = rules(event(OLD, "Minimum marks: 60%\nMinimum marks: 90%\nApplication deadline: 31 Feb 2026"))
        self.assertTrue(all(r["status"] == "review" for r in rows))
        self.assertEqual(len(rows[0]["after"]["evidence"]), 2)

    def test_pages(self):
        e = event()
        data = json.loads(e["body"])
        data["revised"].insert(0, {"page": 1, "text": "Cover"})
        data["revised"][1]["page"] = 2
        e["body"] = json.dumps(data)
        self.assertEqual(rules(e)[0]["after"]["evidence"][0]["page"], 2)

    def test_errors(self):
        for body in ("", "{}", "not JSON", '{"original":[],"revised":[]}'):
            self.assertEqual(lambda_handler(dict(event(), body=body), None)["statusCode"], 400)
        self.assertEqual(lambda_handler(event("x"*LIMIT), None)["statusCode"], 413)
        self.assertEqual(lambda_handler(dict(event(), rawPath="/"), None)["statusCode"], 404)
        self.assertEqual(lambda_handler({}, None)["statusCode"], 405)


class Demo(unittest.TestCase):
    def setUp(self):
        self.event = {
            "version": "2.0",
            "routeKey": "GET /demo",
            "rawPath": "/demo",
            "requestContext": {"http": {"method": "GET", "path": "/demo"}},
        }

    def test_reads_only_fixed_objects_and_returns_matching_pdfs(self):
        names = ["original.pdf", "revised.pdf"]
        samples = Path(__file__).resolve().parents[1] / "samples"
        pdfs = [(samples / name).read_bytes() for name in names]
        streams = [BytesIO(pdf) for pdf in pdfs]
        client = Mock()
        client.get_object.side_effect = [{"Body": stream} for stream in streams]
        sdk = {
            "boto3": SimpleNamespace(client=Mock(return_value=client)),
            "botocore.exceptions": SimpleNamespace(
                BotoCoreError=RuntimeError, ClientError=ValueError
            ),
        }
        with patch.dict("sys.modules", sdk), patch.dict(
            "os.environ", {"DOCSHIFT_DEMO_BUCKET": "test-bucket"}
        ):
            result = lambda_handler(dict(self.event, rawQueryString="key=private.pdf"), None)
        self.assertEqual(result["statusCode"], 200)
        self.assertEqual(client.get_object.call_args_list, [
            call(Bucket="test-bucket", Key="demo/v1/" + name) for name in names
        ])
        files = json.loads(result["body"])["files"]
        self.assertEqual([file["name"] for file in files], names)
        self.assertEqual([file["contentType"] for file in files], ["application/pdf"] * 2)
        self.assertEqual([base64.b64decode(file["base64"]) for file in files], pdfs)
        self.assertTrue(all(stream.closed for stream in streams))

    def test_route_and_configuration_fail_closed(self):
        with patch.dict("os.environ", {"DOCSHIFT_DEMO_BUCKET": ""}):
            self.assertEqual(lambda_handler(self.event, None)["statusCode"], 503)
        self.assertEqual(
            lambda_handler(dict(self.event, routeKey="$default"), None)["statusCode"], 404
        )
