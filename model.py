"""Small, inspectable random forest for classifying latency windows."""
import math
import random
from statistics import fmean
from tracing import LABELS, NAMES, PARENT

FEATURES = ["mean shift", "median shift", "p90 shift", "elevated share", "trimmed shift"]
K = len(LABELS)


def quantile(xs, p):
    return sorted(xs)[math.ceil(len(xs) * p) - 1]


def exclusive(row):
    """Valid for a tree of synchronous, non-overlapping children only."""
    times = list(row)
    for i, parent in enumerate(PARENT):
        if parent >= 0:
            times[parent] -= row[i]
    if min(times) < -0.00001:
        raise ValueError("Child durations exceed the parent duration")
    return [max(0, v) for v in times]


def features(window):
    before, after = [list(zip(*(exclusive(row) for row in window[key])))
                     for key in ("baseline", "incident")]
    result = []
    for a, b in zip(before, after):
        cutoff = quantile(a, 0.90) + 0.12
        result.extend([
            fmean(b) - fmean(a),
            quantile(b, 0.5) - quantile(a, 0.5),
            quantile(b, 0.90) - quantile(a, 0.90),
            fmean(x > cutoff for x in b),
            fmean(sorted(b)[:-1]) - fmean(sorted(a)[:-1]),
        ])
    return result


def heuristic(window, self_time):
    def means(key):
        rows = window[key]
        if self_time:
            rows = [exclusive(r) for r in rows]
        return [fmean(col) for col in zip(*rows)]
    delta = [b-a for a, b in zip(means("baseline"), means("incident"))]
    return max(range(len(NAMES)), key=delta.__getitem__) if max(delta) > 0.25 else 5


def fit(rows, targets, n_trees=65, seed=2026, depth=10, min_leaf=3):
    """Bootstrap CART trees. Minimize weighted Gini over random feature subsets."""
    rng = random.Random(seed)
    width = len(rows[0])

    def grow(ids, levels):
        counts = [0] * K
        for i in ids:
            counts[targets[i]] += 1
        n = len(ids)
        leaf = counts.index(max(counts))
        if not levels or n < 2 * min_leaf or max(counts) == n:
            return leaf
        best_score = sum(c*c for c in counts) / n
        split = None
        for f in rng.sample(range(width), min(width, math.isqrt(width) + 2)):
            ordered = sorted(ids, key=lambda i: rows[i][f])
            left = [0] * K
            right = counts[:]
            ls, rs = 0, sum(c*c for c in counts)
            for j in range(1, n - min_leaf + 1):
                i = ordered[j-1]
                label = targets[i]
                ls += 2 * left[label] + 1
                rs += 1 - 2 * right[label]
                left[label] += 1
                right[label] -= 1
                if j < min_leaf or rows[i][f] == rows[ordered[j]][f]:
                    continue
                score = ls / j + rs / (n - j)
                if score > best_score + 1e-10:
                    best_score = score
                    split = f, (rows[i][f] + rows[ordered[j]][f]) / 2, ordered, j
        if split is None:
            return leaf
        f, cut, ordered, j = split
        return [f, cut, grow(ordered[:j], levels-1), grow(ordered[j:], levels-1)]

    return [grow(rng.choices(range(len(rows)), k=len(rows)), depth) for _ in range(n_trees)]


def votes(forest, row):
    counts = [0] * K
    for node in forest:
        while isinstance(node, list):
            f, cut, lo, hi = node
            node = lo if row[f] <= cut else hi
        counts[node] += 1
    return counts


def predict(forest, window):
    counts = votes(forest, features(window))
    return counts.index(max(counts))


def evaluate(actual, predicted):
    cm = [[0]*K for _ in range(K)]
    for target, prediction in zip(actual, predicted, strict=True):
        cm[target][prediction] += 1
    f1 = [2*cm[i][i] / max(1, sum(cm[i]) + sum(r[i] for r in cm)) for i in range(K)]
    return {"accuracy": sum(cm[i][i] for i in range(K))/len(actual),
            "macroF1": fmean(f1), "matrix": cm, "perClass": f1}
