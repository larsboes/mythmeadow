"""Exercise failure diagnostics in Blender with known contacts. No character assets required."""

import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import ClassVar

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_fit import check, probe


class ClearanceTests(unittest.TestCase):
    # A triangle near the free end of a lock crosses a thin sleeve. The top point marks the root.
    hair: ClassVar = [[0., 0., 0.], [1., 0., 0.], [0., .1, 0.], [0., 1., 0.]]
    sleeve: ClassVar = [[.2, -.1, -.01], [.2, -.1, .01], [.2, .2, 0.]]
    groups: ClassVar = [{"binding": "waves", "count": 4, "faces": [[0, 1, 2]]},
              {"binding": "arm", "panel": "sleeves", "count": 3, "faces": [[0, 1, 2]]}]

    def test_suggestion_does_not_turn_a_collision_into_a_pass(self):
        with TemporaryDirectory() as root:
            directory = Path(root)
            manifest = {"name": "fixture", "poses": ["original-rest"], "topology": self.groups}
            (directory / "fit.json").write_text(json.dumps(manifest))
            points = np.array(self.hair + self.sleeve, dtype=np.float32)
            sample = directory / "original-rest.bin"
            points.tofile(sample)
            with self.assertRaisesRegex(ValueError, "waves crosses arm"):
                check(directory)
            report = json.loads((directory / "clearance.json").read_text())
            self.assertFalse(report["passed"])
            self.assertIn("original-rest: waves crosses arm", report["errors"][0])
            contact, = report["contacts"]
            self.assertEqual(contact["panels"], ["waves", "sleeves"])
            self.assertEqual(contact["probe"]["pairSamplesCleared"], 1)
            self.assertEqual(sample.read_bytes(), points.tobytes())
            points[:4, 2] += 1
            points.tofile(sample)
            check(directory)
            clean = json.loads((directory / "clearance.json").read_text())
            self.assertTrue(clean["passed"])
            self.assertEqual(clean["contacts"], [])

    def test_a_crossbody_must_clear_the_arm_even_without_a_skirt(self):
        with TemporaryDirectory() as root:
            directory = Path(root)
            bag = dict(self.groups[0], binding="bag")
            manifest = {"name": "fixture", "poses": ["original-rest", "original-run-2"], "topology": [bag, self.groups[1]]}
            (directory / "fit.json").write_text(json.dumps(manifest))
            points = np.array(self.hair + self.sleeve, dtype=np.float32)
            points.tofile(directory / "original-run-2.bin")
            points[-3:, 2] += 1
            points.tofile(directory / "original-rest.bin")
            with self.assertRaisesRegex(ValueError, "original-run-2: bag crosses arm"):
                check(directory)

    def test_a_clear_standing_coat_can_fail_in_mid_stride(self):
        with TemporaryDirectory() as root:
            directory = Path(root)
            coat = dict(self.groups[0], binding="coat", panel="trench")
            leg = {"binding": "leg", "count": 3, "faces": [[0, 1, 2]]}
            poses = ["original-rest", "original-run-2"]
            manifest = {"name": "fixture", "poses": poses, "topology": [coat, leg]}
            (directory / "fit.json").write_text(json.dumps(manifest))
            points = np.array(self.hair + self.sleeve, dtype=np.float32)
            points.tofile(directory / "original-run-2.bin")
            points[-3:, 2] += 1
            points.tofile(directory / "original-rest.bin")
            with self.assertRaisesRegex(ValueError, "original-run-2: coat crosses leg"):
                check(directory)
            report = json.loads((directory / "clearance.json").read_text())
            self.assertEqual(report["checks"], len(poses))
            self.assertEqual(len(report["errors"]), 1)
            self.assertEqual(report["contacts"][0]["panels"], ["trench", "leg"])
            self.assertIn("hem and lining", report["contacts"][0]["hint"])

    def test_sleeves_need_contact_on_both_shoulders(self):
        with TemporaryDirectory() as root:
            directory = Path(root)
            poses = ["original-rest", "original-run-2"]
            groups: list[dict[str, object]] = [{"binding": "body", "count": 6}, {"binding": "arm", "panel": "sleeves", "count": 6}]
            for group in groups:
                group["faces"] = [[0, 1, 2], [3, 4, 5]]
            manifest = {"name": "fixture", "poses": poses, "sleeveAnchor": "body", "topology": groups}
            (directory / "fit.json").write_text(json.dumps(manifest))
            points = np.array([*self.hair[:3], *self.hair[:3], *self.sleeve, *self.sleeve], dtype=np.float32)
            points[3:6, 0] *= -1
            points[9:, 0] *= -1
            points[6:, 1] *= .35
            points.tofile(directory / "original-rest.bin")
            points[9:, 2] += 1
            points.tofile(directory / "original-run-2.bin")
            with self.assertRaisesRegex(ValueError, "original-run-2: detached sleeve"):
                check(directory)
            report = json.loads((directory / "clearance.json").read_text())
            self.assertEqual(report["detached"], ["original-run-2"])

    def test_smooth_skirt_keeps_the_requested_hair_clearance(self):
        from types import SimpleNamespace

        from archivist import locks
        from mathutils import Vector

        pigment = Vector((.5, .4, .3))
        look = SimpleNamespace(pleat_count=0, head_scale=.614, hair=pigment, gold=pigment, coat=pigment)
        straight = np.array(locks(look)[1].points)
        def drape():
            return np.array(locks(look, skirt_ease=.18, flare_start=1.99)[1].points)

        smooth = drape()
        # Blender stores depth on the second axis. Check that the ends move back.
        self.assertGreater((smooth[:, 1] - straight[:, 1]).max(), .15)
        look.pleat_count = 12
        np.testing.assert_array_equal(smooth, drape())
        np.testing.assert_array_equal(straight, locks(look)[1].points)

    def test_reject_a_move_that_only_works_at_rest(self):
        def load(pose):
            sleeve = np.array(self.sleeve)
            if pose == "sprint":
                sleeve[:, 2] *= 100
            return np.array(self.hair), sleeve
        self.assertIsNone(probe(0, 1, self.groups, load, ["original-rest", "sprint"], "original-rest"))


if __name__ == "__main__":
    result = unittest.TextTestRunner().run(unittest.defaultTestLoader.loadTestsFromTestCase(ClearanceTests))
    if not result.wasSuccessful():
        raise RuntimeError("Clearance diagnostics failed")
