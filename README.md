# TracePilot

**Which service slowed down checkout?** TracePilot ranks the likely cause from request timings, shows where time went, and lets you inspect a prediction against the fault that actually occurred.

The most useful demonstration is a missing SQLite index. On the bundled run, the query plan switched from an index search to a table scan. The classifier flagged Catalog DB. Rebuilding the index brought checkout p95 from 4.2445 ms to 0.0555 ms on that machine.

## Run it

- **Offline demo** — open `TracePilot.html` in Chrome, Edge or Firefox. Everything is embedded. The New experiment button adds synthetic delays to samples from recorded baselines.
- **Local experiments** — extract the full project and open a terminal in this folder. With Python 3.10+ installed, run the command below. It opens the browser and runs new measured experiments on your computer. Stop it with Ctrl+C.

```sh
python app.py
```

On Windows, try `py -3 app.py` if `python` is unavailable. If port 8765 is busy, use `python app.py --port 8766`. No pip packages, credentials, GPU or cloud account are needed. The development server binds to 127.0.0.1. Keep it local.

## Three things to try

1. Select **SQLite case**. Click **Catalog DB**, then **Preview fix on chart**. Compare the estimated p95 with the measured recovery shown above the chart. These answer different questions.
2. Select **New experiment**. Choose Payments, 3 ms and 80%. Inspect the model votes, then **Reveal ground truth**. Click a point on the latency chart to see the individual request.
3. Under **Model report → Intermittent**, open a miss. Check whether a small shift in self time was lost among naturally slow requests. Use **Report** to download a Markdown summary of the investigation.

## What the system measures

One Python process represents five synchronous services. Edge API calls Checkout, which calls Inventory and then Payments. Inventory calls Catalog DB. Each row contains five inclusive durations in milliseconds. A parent's duration includes its children. Subtracting each direct child's inclusive time gives the parent's self time.

For example, an 11 ms API span containing a 10 ms Checkout span contributes 1 ms of self time. Blaming the longest span alone would often send the investigation to the API.

| File | Responsibility |
| --- | --- |
| `tracing.py` | In-process checkout, SQLite lookups, jitter, fault injection and monotonic timing |
| `model.py` | Feature extraction, tree learning, voting, heuristic baselines and metrics |
| `train.py` | Data collection, train/test separation, training and browser export |
| `case_study.py` | Three-stage SQLite index experiment with no artificial sleeps |
| `app.py` | Local HTTP service and self-contained HTML exporter |
| `web/engine.js` | Input validation, browser inference, self-time decomposition and replay |
| `web/ui.js` | Investigation, service map, request waterfall, errors and report export |
| `data/runs.json` | 1,056 measured windows comprising 76,032 checkout requests |
| `data/metrics.json` | Confusion matrices, per-class F1, accuracy and macro-F1 |
| `web/bundle.json` | Fitted forest, benchmark and all 288 held-out windows |
| `web/study.json` | Raw measurements and query plans for the separate SQLite case |

## Evaluation

Each window pairs 40 baseline requests with 32 subsequent requests. The label is the targeted service or Healthy. All five services and the control have equal representation within each split. The two model variants share the same held-out evaluation windows.

| Method | Standard macro-F1 | Intermittent macro-F1 |
| --- | ---: | ---: |
| Largest mean inclusive increase | 0.544 | 0.341 |
| Largest mean self-time increase | 0.949 | 0.639 |
| Forest v1, standard training | 0.986 | 0.428 |
| Forest v2, mixed training | 0.979 | 0.831 |

The bundled v2 correctly classified 141/144 standard and 118/144 intermittent windows. Each macro-F1 is the unweighted mean of the six class F1 scores. The rule baselines predict Healthy when the largest increase is at most 0.25 ms.

**Why two versions?** An initial pilot exposed false negatives on infrequent delays. V1 uses 384 standard training windows. V2 adds 384 intermittent windows. Both were then evaluated on 288 new windows with disjoint workload seeds. V2 gained about 0.403 macro-F1 on intermittent runs while giving up about 0.007 on standard runs. V2 has more training data as well as wider coverage, so this comparison cannot isolate the effect of coverage alone. Both final test conditions are represented during v2 training.

### Experimental controls

- Standard faults target 38–99% of calls with 0.8–4.5 ms of added time before jitter. Intermittent faults target 13–32% with 0.55–2.0 ms. A Bernoulli draw decides whether to inject on each request. The label describes the intended intervention even if few calls are affected.
- Random workload, timing jitter and unrelated outliers also affect healthy runs. SQLite runs in memory. Simulated service delays use sleep. The host scheduler and machine load influence actual timings.
- A complete paired window stays in one split. Model inputs exclude seed, split, delay setting, injection rate, expected label and run order.
- The separate index experiment uses 60,000 generated product rows and the same 40 keys per phase. After five warm-up queries per phase, it records 40 indexed, 40 unindexed and 40 restored requests. Its result is a case study, excluded from training and benchmark scores.

### Learning and interpretation

Each service contributes five numbers from its self times. The model sees the changes in mean, median and p90, the fraction of incident samples above baseline p90 plus 0.12 ms, and the change in mean after discarding each window's maximum. Quantiles use the nearest rank.

The Python implementation trains 65 bootstrap classification trees. Each node considers seven randomly chosen features, scoring thresholds by weighted Gini impurity. Depth is capped at 10 with at least three samples per leaf. Each leaf casts a single vote. Vote shares measure agreement, not calibrated probabilities. Equal votes resolve to the first class in the documented order.

The preview caps only the selected service's incident self times at its baseline p90. It sums all self times again and computes a new p95 over the resulting totals. The selected cap is an assumption. Dependencies, queuing and retries can change after a real fix. Never add the projected savings across rows.

### Known limits

This is a controlled local benchmark. It has one fixed call graph, sequential children, a healthy baseline and at most one injected fault. It cannot distinguish every reason a database got slower. In the SQLite case, the query plan establishes why the database slowed down. The classifier identifies the component. Production performance, overlapping spans, multiple faults and transfer across machines remain open questions. The waterfall reconstructs offsets from known call order. The files store durations only.

## Reproduce and extend

Run commands from the extracted project directory. Retraining from the stored data preserves the timing samples. Recollecting samples or rerunning the case changes measurements. Keep a copy of the original folder when comparing experiments.

```sh
python -m unittest -v
node test_engine.js
python train.py
python app.py --export
```

Node 18+ is only for the JavaScript test. The tests check feature isolation, split balance, HTTP request handling in memory, report reproducibility and Python/JavaScript prediction agreement. A GitHub Actions workflow is included in `.github/workflows/check.yml`.

| Optional command | Effect |
| --- | --- |
| `python train.py --collect` | Replace the run dataset and retrain both models. This takes a few minutes on some machines. |
| `python case_study.py` | Recreate the in-memory SQLite experiment and replace the case measurements. |
| `python app.py --export` | Refresh the standalone HTML after editing code, retraining or running the case. |

For new measurements, use the updated Model report and metrics file. The numbers in this README describe the original bundle.

### Bring your own timings

Use **Import → Download current run as a template**. Supply a JSON object with two arrays named `baseline` and `incident`. Each needs 16–500 rows. Every row contains exactly five inclusive milliseconds in the order Edge API, Checkout, Inventory, Catalog DB, Payments. For example, `[11, 10, 5, 2, 4]` is one valid row. Keep the topology and sequential call assumption. Files over 1 MB, non-finite times, negative times, zero root durations, durations above 60 seconds and impossible nesting are rejected. Inference runs locally in the browser.

### Local interface

- `GET /` returns the interactive page. `GET /health` returns a status object.
- `POST /api/run` accepts JSON such as `{"label":4,"delay":3,"rate":0.8}`. Labels 0–4 follow the same five-service order. Label 5 is the healthy control. Delay is 0.1–15 ms and rate is 0–1. The response includes timing windows and injection settings. The browser computes predictions locally.
- This is a development interface. The checkout route shown in the dashboard is the modeled workload.

See [INTERVIEW.md](INTERVIEW.md) for a short walkthrough and questions to practise.
