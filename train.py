"""Collect independent runs, fit on train only and export a browser-ready bundle."""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import random

from tracing import capture, LABELS, NAMES, PARENT
from model import features, predict, evaluate, heuristic, fit

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "runs.json"


def experiment(task):
    split, seed, label = task
    rng = random.Random(seed + 100000)
    if split in ("stress", "intermittent"):
        ms, fraction = rng.uniform(0.55, 2.0), rng.uniform(0.13, 0.32)
    else:
        ms, fraction = rng.uniform(0.8, 4.5), rng.uniform(0.38, 0.99)
    return dict(split=split, seed=seed, label=label, delay=ms, rate=fraction,
                **capture(seed, label, ms, fraction))


def collect():
    tasks = []
    runs = []
    splits = [("train", 64), ("intermittent", 64), ("test", 24), ("stress", 24)]
    for split, count in splits:
        for _ in range(count):
            for label in range(6):
                seed = (550 if split == "train" else 5000) + len(tasks)
                tasks.append((split, seed, label))
    with ThreadPoolExecutor(max_workers=6) as pool:
        for i, result in enumerate(pool.map(experiment, tasks), 1):
            runs.append(result)
            if i % 60 == 0:
                print(f"Collected {i}/{len(tasks)} windows", flush=True)
    DATA.parent.mkdir(exist_ok=True)
    DATA.write_text(json.dumps(runs, separators=(",", ":")), encoding="utf-8")


def build():
    runs = json.loads(DATA.read_text(encoding="utf-8"))
    original = [r for r in runs if r["split"] == "train"]
    train = [r for r in runs if r["split"] in ("train","intermittent")]
    v1 = fit([features(r) for r in original], [r["label"] for r in original])
    forest = fit([features(r) for r in train], [r["label"] for r in train])
    report, examples = {}, []
    for split in ["test", "stress"]:
        test = [r for r in runs if r["split"] == split]
        y = [r["label"] for r in test]
        preds = [predict(forest, r) for r in test]
        report[split] = {
            "count": len(y), "forest": evaluate(y, preds),
            "original": evaluate(y, [predict(v1, r) for r in test]),
            "inclusive": evaluate(y, [heuristic(r, False) for r in test]),
            "exclusive": evaluate(y, [heuristic(r, True) for r in test]),
        }
        print(split, [(k, round(v['macroF1'], 4)) for k,v in report[split].items() if k != 'count'])
        # Retain every evaluation example, including misses, for browser inspection.
        examples.extend(dict(**r, prediction=p) for r, p in zip(test, preds))
    bundle = dict(names=NAMES, parents=PARENT, labels=LABELS, forest=forest, report=report,
                  examples=examples, trainCount=len(train))
    (ROOT / "web" / "bundle.json").write_text(json.dumps(bundle, separators=(",", ":")), encoding="utf-8")
    (ROOT / "data" / "metrics.json").write_text(json.dumps(report, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--collect", action="store_true", help="Replace existing runs with fresh timings")
    args = parser.parse_args()
    if args.collect or not DATA.exists():
        collect()
    build()
