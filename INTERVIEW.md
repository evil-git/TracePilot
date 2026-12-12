# TracePilot interview practice

## Start with a 60-second demo

**0–15 seconds.** Open the dashboard. “A checkout request is slow. The API sees the whole delay because it waits for the other services. How do we find where the time was actually spent?”

**15–30 seconds.** Open **SQLite case**. Trace the path from Edge API to Catalog DB. “The model subtracts downstream calls and compares each component with a healthy baseline. It flagged the catalog database.”

**30–45 seconds.** Point to the query plan and the measured recovery. “Removing the index caused a table scan. After rebuilding the index, the recorded checkout p95 fell from 4.24 ms to 0.06 ms. This was a local experiment with generated product records.”

**45–60 seconds.** Open **Model report → Intermittent** and select a missed incident. “The first version missed short bursts. Including intermittent training examples improved held-out macro-F1 from 0.428 to 0.831, with a small trade-off on standard runs.”

## Hinglish mein samjho

- **Inclusive time** — Checkout 10 ms leta hai, jisme Inventory 5 ms aur Payments 4 ms lete hain. Checkout ka khud ka time sirf 1 ms bacha. Isko self time bolte hain.
- **p95** — 40 requests ko fast se slow sort karo. Nearest-rank method mein 38th value p95 hai. Isse slow requests ka idea milta hai, bina sirf maximum dekh kar conclusion nikale.
- **Random forest** — 65 trees ko training data ke alag samples milte hain. Har split pe features ka random subset milta hai. Har tree ek class choose karta hai. Sabse zyada votes wali class prediction banti hai.
- **Macro-F1** — Har service aur Healthy ka F1 alag nikalo, phir six scores ka average lo. Isliye Healthy pe mistakes bhi equally matter karti hain.
- **Failure case** — Agar delay 32 mein se sirf kuch calls pe aaya, toh normal spikes aur actual fault similar lag sakte hain. Model Healthy bol sakta hai. Error open karke self time aur baseline compare karo.

## Questions worth practising

**Why use ML if a rule already works?** On sustained faults the self-time rule is strong at 0.949 macro-F1. Its weakness shows on intermittent faults, where it scores 0.639 versus 0.831 for v2. Timing distributions contain information beyond a single mean. The rule is still a useful fallback.

**What exactly is the label?** The service selected for fault injection, or Healthy. The model never receives the label or fault settings as features. Each baseline and incident pair stays together in a single split.

**How do you know the index was the cause?** The controlled intervention removed and restored that index while using the same keys. SQLite's query plan switched from index search to scan and back. The measured latency recovered too. The forest alone only localizes the service.

**Is a 100% vote a guarantee?** No. Trees can agree and be wrong, especially when new inputs differ from training. Calibration would require separate validation data.

**Why did v2 improve?** It saw both more training windows and more kinds of faults. To separate these explanations, train two models on 384 windows each. Use 384 standard windows for one, and 192 standard plus 192 intermittent for the other. Repeat with multiple training seeds and compare on a new test set.

**What breaks with parallel services?** Subtracting both child durations double-counts overlapping time. Record actual span start and end timestamps, then subtract the union of child intervals. Analyse the critical path separately.

## Make the project yours

1. Trace one request by hand. Verify that all five self times add up to the API duration.
2. Read `tracing.py` and `model.py`. Set a breakpoint inside `features` and explain every value for one service.
3. In a separate copy, call `run(10000)` and `run(100000)` from `case_study.py`. Record before, during and after p95 for at least five repetitions each. Explain one surprising result.
4. Implement the equal-size comparison above. Write down the hypothesis before training. Add the result and a failure example to your own README.
5. Practise explaining which parts you built, tested or modified and where you used AI assistance. Use your own measured results when discussing your changes.

## Résumé wording to adapt after reproducing the work

“Evaluated a 65-tree latency classifier across 288 held-out checkout experiments, achieving 0.831 macro-F1 on intermittent faults versus 0.639 for a self-time heuristic. Investigated a SQLite index regression using query plans and before/after latency measurements.”

Keep the scope clear. These are local measurements, with no production users, employer deployment or financial impact implied.
