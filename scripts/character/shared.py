"""Fit an existing set of garments before adding the wearer's own hair and accessories."""

from archivist_vest import archivist_set
from autumn_coat import _trench_outfit
from coastal import wearer_hair
from figure import TORSO
from garment_templates import section_surface
from rail import gallery_set, harbour_set
from river_festival import festival_set
from satin import blouse_dress
from seed_faire import faire_set
from survey import _tailored
from travel import creekside_set, ferry_set, sand_coat


def dress(look, wearer, pattern, field_set, promenade_set, outfit):
    def front(x, y, lift=0.):
        return section_surface(TORSO, x, y, lift=lift)

    def promenade(look):
        garments, stockings, _ = promenade_set(look)
        stockings.binding = "leg"
        return [*garments, stockings]

    cuts = {
        "mira-study": lambda look: field_set(look, separate=True),
        "mira-promenade": promenade,
        "mira-chic": sand_coat,
        "mira-festival": festival_set,
        "mira-creekside": creekside_set,
        "mira-ferry": ferry_set,
        "mira-wayfarer": blouse_dress,
        "kit-harbour": lambda look: harbour_set(look)[0],
        "kit-survey": lambda look: _tailored(look, [], [])[0],
        "mei-archivist": archivist_set,
        "mei-chic": _trench_outfit,
        "mei-faire": faire_set,
        "mei-gallery": gallery_set,
    }
    head, options = wearer_hair(look, wearer, front, curl_ease=.021 if pattern == "mira-wayfarer" else 0.)
    if pattern in cuts:
        return [*head, *cuts[pattern](look)], options
    # Field and travel jackets take the wearer’s head instead of making a donor hat or bandana.
    fixed, extras = outfit(look, head=head)
    return fixed, [*options, *extras]
