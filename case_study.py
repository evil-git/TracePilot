"""Independent three-stage experiment with a real SQLite query and no sleeps."""
import hashlib
import json
from pathlib import Path
from random import Random
import sqlite3
from time import perf_counter_ns

from model import predict, quantile
from tracing import LABELS

WEB = Path(__file__).resolve().parent / "web"
QUERY = "SELECT stock FROM products WHERE sku = ?"
INDEX = "CREATE INDEX by_sku ON products(sku)"


def measure(db, sku):
    start = perf_counter_ns()
    request = json.loads(json.dumps({"sku":sku, "qty":1}))
    cart = perf_counter_ns()
    assert request["qty"] > 0
    inventory = perf_counter_ns()
    key = request["sku"].strip()
    sql = perf_counter_ns()
    stock = db.execute(QUERY, (key,)).fetchone()[0]
    end_sql = perf_counter_ns()
    assert stock >= request["qty"]
    end_inventory = perf_counter_ns()
    payment = perf_counter_ns()
    hashlib.pbkdf2_hmac("sha256", key.encode(), b"demo", 200)
    end_payment = perf_counter_ns()
    response = {"available": True, "quantity": request["qty"]}
    end_cart = perf_counter_ns()
    json.dumps(response)
    end = perf_counter_ns()
    return [(end-start)/1e6, (end_cart-cart)/1e6, (end_inventory-inventory)/1e6,
            (end_sql-sql)/1e6, (end_payment-payment)/1e6]


def run(size=60000):
    db = sqlite3.connect(":memory:")
    try:
        db.execute("CREATE TABLE products(sku TEXT, stock INT)")
        db.executemany("INSERT INTO products VALUES(?,?)",
                       ((f"P{i:07}", i % 50 + 5) for i in range(size)))
        rng = Random(551)
        keys = [f"P{rng.randrange(size):07}" for _ in range(40)]
        study = dict(label=3, split="case", size=size, plans=[])
        for phase, command in [("baseline",INDEX),("incident","DROP INDEX by_sku"),("recovery",INDEX)]:
            db.execute(command)
            # Distinct SQL text avoids stale cached EXPLAIN output across schema changes.
            plan = db.execute("EXPLAIN QUERY PLAN "+QUERY+" /* "+phase+" */", (keys[0],)).fetchall()
            study["plans"].append(plan[0][-1])
            for sku in keys[:5]:
                measure(db,sku)
            study[phase] = [measure(db, sku) for sku in keys]
        return study
    finally:
        db.close()


if __name__ == "__main__":
    study = run()
    for phase, plan in zip(["baseline","incident","recovery"], study["plans"]):
        print(phase, plan, "p95", quantile([r[0] for r in study[phase]],.95), "ms")
    print("Prediction:",LABELS[predict(json.loads((WEB/"bundle.json").read_text())["forest"],study)])
    (WEB/"study.json").write_text(json.dumps(study,indent=2),encoding="utf-8")
