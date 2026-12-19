import { defaultWardrobe, type Wardrobe } from "../../../domain/characters";
import type { RigMesh } from "./avatar-rig";
import { castStudy, fittedWardrobe } from "./avatar-cast";
import { tailorFigure } from "./avatar-tailoring";
import { signatureFor, type SignatureMeshes, signatureParts } from "./avatar-signatures";

/** The rest pose of a character's fitted look in this wardrobe, with every rig group intact. */
export function avatarModel(appearance: number, selection: Wardrobe = defaultWardrobe, sources?: SignatureMeshes): RigMesh[] {
    const style = fittedWardrobe(appearance, selection);
    const signature = signatureFor(appearance, style);
    return tailorFigure(castStudy(signature)!, signatureParts(signature, style, sources), style);
}
