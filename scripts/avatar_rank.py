"""Local retrieval experiment. Train on other characters only; never choose geometry from these scores."""

import json
import numpy as np

from turnarounds import REGISTRATION


def fit_ranker(features, positive):
    """Class-balanced ridge regression on paired shape and color measurements."""
    if not positive.any() or positive.all():
        raise ValueError("Training needs matching and non-matching sheets")
    center = features.mean(axis=0)
    scale = np.maximum(.01, features.std(axis=0))
    x = (features - center) / scale
    weights = np.where(positive, .5 / positive.sum(), .5 / (~positive).sum())
    x = np.column_stack((x, np.ones(len(x))))
    weighted = x.T * weights
    penalty = np.eye(x.shape[1]) * .1
    penalty[-1, -1] = 0
    coefficients = np.linalg.solve(weighted @ x + penalty, weighted @ positive)
    return lambda queries: ((queries - center) / scale) @ coefficients[:-1] + coefficients[-1]


def compare_ranks(rows, names, features, columns):
    """Hide both the rendered character and all their original sheets from each training fold."""
    identities = np.array([row["character"].lower() for row in rows])
    sheets = np.array([name.split("-")[0] for name in names])
    labels = np.array([row["sheet"].removesuffix("-turnaround.png") for row in rows])[:, None] == names
    if not np.all(labels.sum(axis=1) == 1):
        raise ValueError("Each query needs exactly one matching source")
    records = []
    for i, character in enumerate(identities):
        train = (identities[:, None] != character) & (sheets != character)
        predict = fit_ranker(features[train], labels[train])
        query = features[i]
        scores = {"silhouette": query[:, columns.index("silhouette")],
                  "color": query[:, [c.endswith("-color") for c in columns]].mean(axis=1),
                  "ridge": predict(query)}
        expected = int(labels[i].argmax())
        # Ties count against the model, not as evidence it recognized the outfit.
        ranks = {k: int((values >= values[expected]).sum()) for k, values in scores.items()}
        records.append({"look": rows[i]["id"], "expected": names[expected], "heldOut": character,
                        "ranks": ranks, "nearest": {k: names[int(values.argmax())] for k, values in scores.items()}})
    return records


def evaluate(root, plan, reference, rendered, compare):
    """Measure retrieval on real generated looks, not synthetic variants of the training samples."""
    names = list(REGISTRATION)
    sources = [reference(name) for name in names]
    features = []
    for row in plan["rows"]:
        model = rendered(root / row["id"], plan["size"])
        metrics = [compare(source, model) for source in sources]
        features.append([list(item.values()) for item in metrics])
    records = compare_ranks(plan["rows"], names, np.asarray(features), list(metrics[0]))
    hits = {key: sum(row["ranks"][key] == 1 for row in records) for key in records[0]["ranks"]}
    result = {"queries": len(records), "sheets": len(names), "top1": hits, "results": records}
    path = root / "retrieval.json"
    path.write_text(json.dumps(result, indent=2) + "\n")
    print(f"Correct first match out of {len(records)}: {hits}. Report: {path}")
    print("Retrieval only. Neither likeness nor visual quality is established by this test.")
