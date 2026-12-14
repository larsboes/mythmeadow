# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pillow", "scipy"]
# ///

"""Test offline selection, ranking and deformation invariants without running a cast build."""

from importlib import import_module
import sys
import unittest
from types import SimpleNamespace

import numpy as np

sys.dont_write_bytecode = True
from avatar_rank import compare_ranks
from character.fit_controls import fit_parts

score = import_module("score-avatars")


class OptimizerTests(unittest.TestCase):
    def test_no_candidate_can_hide_a_failure(self):
        first = {"id": "original", "score": .72, "clearance": "passed"}
        bad = {"id": "bad", "score": 1., "clearance": "failed"}
        minor = {"id": "tiny", "score": .72001, "clearance": "passed"}
        better = {"id": "better", "score": .8, "clearance": "passed"}
        self.assertIsNone(score.select([bad]))
        self.assertIsNone(score.select([dict(first, clearance="unknown")]))
        self.assertIs(score.select([first, minor, bad]), first)
        self.assertIs(score.select([first, bad, better]), better)
        self.assertIs(score.select([bad, better]), better)
        first["clearance"] = better["clearance"] = "not-covered"
        self.assertIs(score.select([first, better]), first)

    def test_roots_and_waist_stay_fixed_and_stitches_follow_cloth(self):
        points = [(1., 1., 0.), (1., 1., 1.)]
        skirt, trim, hair, hand = [SimpleNamespace(points=points.copy(), binding=name)
                                   for name in ("skirt", "trim", "hair", "arm")]
        fit_parts([skirt, trim, hair, hand], {"bindings": {"trim": "skirt", "hair": "waves"},
                                            "values": {"sweep": .04, "width": .05, "depth": -.02}})
        self.assertEqual(skirt.points, trim.points)
        self.assertEqual(skirt.points[0], (1.05, .98, 0.))
        self.assertEqual(hair.points[0], (1., 1.04, 0.))
        self.assertEqual(hair.points[1], points[1])
        self.assertEqual(skirt.points[1], points[1])
        self.assertEqual(hand.points, points)

    def test_aligned_sheet_matches_itself(self):
        source = score.reference("mei-personal")
        self.assertEqual(len(source), 3)
        metrics = score.compare(source, source)
        self.assertAlmostEqual(score.quality(metrics)["score"], 1.)
        with self.assertRaises(ValueError):
            score.align(np.zeros((1, 1, 3)), np.zeros((1, 1), dtype=bool))

    def test_ranker_excludes_every_sheet_of_the_query_character(self):
        names = ["a", "a-personal", "b", "c"]
        rows = [dict(id=n, sheet=n+"-turnaround.png", character=n[0]) for n in names]
        features = np.repeat(np.eye(4)[:, :, None], 2, axis=2)
        columns = ["silhouette", "0-color"]
        before = compare_ranks(rows, names, features, columns)
        # Poison the held-out sibling and columns. Neither should affect the first query.
        features[1] = -100.
        features[2:, :2] = 100.
        after = compare_ranks(rows, names, features, columns)
        self.assertEqual(before[0], after[0])
        self.assertEqual(after[0]["ranks"]["ridge"], 1)
        self.assertEqual(compare_ranks(rows, names, np.zeros_like(features), columns)[0]["ranks"]["ridge"], 4)


if __name__ == "__main__":
    unittest.main()
