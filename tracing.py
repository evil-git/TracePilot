"""A local, sequential checkout simulator. Each request has exactly five spans."""
import hashlib
import random
import sqlite3
import time

NAMES = ["Edge API", "Checkout", "Inventory", "Catalog DB", "Payments"]
PARENT = [-1, 0, 1, 2, 1]
LABELS = NAMES + ["Healthy"]
BASELINE_SIZE = 40
WINDOW_SIZE = 32


class Checkout:
    """In-process spans, real SQLite reads, simulated I/O and injected latency."""

    def __init__(self, seed):
        self.rng = random.Random(seed)
        self.db = sqlite3.connect(":memory:")
        self.db.execute("create table products(id integer primary key, stock integer)")
        self.db.executemany("insert into products values (?, ?)", [(i, 50) for i in range(100)])
        self.workload = [self.rng.uniform(0.10, 0.52) for _ in NAMES]

    def request(self, fault, extra_ms, probability):
        item = self.rng.randrange(100)
        delays = [v * self.rng.lognormvariate(0, 0.42) for v in self.workload]
        if fault < len(NAMES) and self.rng.random() < probability:
            delays[fault] += extra_ms * self.rng.uniform(0.65, 1.4)
        # Occasional large outliers are unrelated to the injected incident.
        if self.rng.random() < 0.16:
            delays[self.rng.randrange(5)] += self.rng.expovariate(1 / 1.7)
        spans = [0] * len(NAMES)

        def trace(i):
            start = time.perf_counter_ns()
            time.sleep(delays[i] / 1000)
            if i == 0:
                hashlib.sha256(str(item).encode()).digest()
                trace(1)
            elif i == 1:
                trace(2)
                trace(4)
            elif i == 2:
                trace(3)
            elif i == 3:
                self.db.execute("select stock from products where id=?", (item,)).fetchone()
            else:
                hashlib.pbkdf2_hmac("sha256", b"demo", b"salt", 170)
            spans[i] = round((time.perf_counter_ns() - start) / 1e6, 6)

        trace(0)
        return spans

    def window(self, fault, extra_ms, probability):
        return {
            "baseline": [self.request(5, 0, 0) for _ in range(BASELINE_SIZE)],
            "incident": [self.request(fault, extra_ms, probability) for _ in range(WINDOW_SIZE)],
        }


def capture(seed, fault, extra_ms, probability):
    app = Checkout(seed)
    try:
        return app.window(fault, extra_ms, probability)
    finally:
        app.db.close()
