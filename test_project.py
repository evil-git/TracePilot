import io
import json
import unittest
from types import SimpleNamespace

from app import Handler, WEB, page
from model import evaluate, features, exclusive, fit, predict, votes
from train import DATA
from case_study import run


def dispatch(method, path, payload=None, origin="http://127.0.0.1:8765"):
    """Exercise BaseHTTPRequestHandler in memory, including HTTP parsing and response."""
    body = json.dumps(payload).encode()
    head = (f"{method} {path} HTTP/1.0\r\nHost: 127.0.0.1:8765\r\nOrigin: {origin}\r\n"
            f"Content-Type: application/json\r\nContent-Length: {len(body)}\r\n\r\n")
    stream = io.BytesIO(head.encode()+body)
    response = bytearray()
    connection = SimpleNamespace(makefile=lambda *args: stream, sendall=response.extend)
    Handler(connection, ("127.0.0.1", 8750), SimpleNamespace(server_port=8765))
    headers, raw = bytes(response).split(b"\r\n\r\n", 1)
    return int(headers.split()[1]), raw


class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bundle = json.loads((WEB / "bundle.json").read_text())
        cls.runs = json.loads(DATA.read_text())

    def test_exclusive(self):
        self.assertEqual(exclusive([11, 10, 5, 2, 4]), [1, 1, 3, 2, 4])
        with self.assertRaises(ValueError):
            exclusive([5, 4, 3, 1, 2])

    def test_no_metadata_leak(self):
        r = self.runs[0]
        x = features(r)
        self.assertEqual(len(x), 25)
        self.assertEqual(x, features(dict(r, label=4, seed=55, delay=10, rate=1, split="test")))

    def test_splits_and_balance(self):
        self.assertEqual(len(self.runs), len({r["seed"] for r in self.runs}))
        for split in ("test", "stress", "train", "intermittent"):
            labels = [r["label"] for r in self.runs if r["split"] == split]
            self.assertEqual(len(set(labels)), 6)
            self.assertEqual(len({labels.count(i) for i in range(6)}), 1)

    def test_repeatable_fit(self):
        x = [[i, i*2] for i in range(30)]
        y = [int(i >= 15) for i in range(30)]
        model = fit(x, y, n_trees=9)
        self.assertEqual(model, fit(x, y, n_trees=9))
        self.assertEqual(votes(model, [1, 2])[0], 9)
        self.assertEqual(votes(model, [26, 52])[1], 9)

    def test_metrics(self):
        score = evaluate(list(range(6)), [0,1,2,3,4,0])
        self.assertAlmostEqual(score["accuracy"], 5/6)
        self.assertAlmostEqual(score["macroF1"], (4+2/3)/6)

    def test_saved_report(self):
        for split in ("stress", "test"):
            test = [r for r in self.runs if r["split"] == split]
            y = [r["label"] for r in test]
            predicted = [predict(self.bundle["forest"],r) for r in test]
            self.assertEqual(evaluate(y,predicted),self.bundle["report"][split]["forest"])

    def test_api_capture(self):
        code, raw = dispatch("POST","/api/run",{"label":3,"delay":1.5,"rate":0.8})
        self.assertEqual(code,200)
        run = json.loads(raw)
        self.assertEqual(len(run["incident"]),32)
        self.assertEqual(len(run["baseline"]),40)
        self.assertEqual(len(features(run)),25)

    def test_api_validation(self):
        for invalid in ({"delay":20,"rate":0.1,"label":0},{"delay":2,"rate":0.5,"label":-1},{}):
            self.assertEqual(dispatch("POST","/api/run",invalid)[0],400)
        self.assertEqual(dispatch("POST","/api/run",{},origin="https://example.org")[0],403)
        self.assertEqual(dispatch("GET","/data/runs.json")[0],404)

    def test_render(self):
        self.assertIn("const LIVE=false", page())
        self.assertIn(b"const LIVE=true", dispatch("GET","/")[1])
        self.assertNotIn("/*APP*/",page())

    def test_sqlite_index_lifecycle(self):
        case = run(500)
        self.assertEqual([p.split()[0] for p in case["plans"]], ["SEARCH","SCAN","SEARCH"])
        self.assertEqual(len(features(case)),25)
        self.assertEqual(len(case["recovery"]),40)


if __name__ == "__main__":
    unittest.main()
