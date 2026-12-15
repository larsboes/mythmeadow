import { expect, test } from "bun:test";
import { Zone } from "../../domain/map";
import { gapBorderingDistricts } from "../../client/render/scene/gap-forest";

test("every district beside the enclosed gap grows forest into it instead of cloud", () => {
    expect(gapBorderingDistricts().toSorted()).toEqual(
        [Zone.Farm, Zone.Willowbank, Zone.CloverHollow, Zone.BriarwoodVale].toSorted());
});
