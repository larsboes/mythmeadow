# Continue and safe resumption

**Scope:** Continue the existing homestead at the owner's last safe, server-confirmed tile. Fall back to Home Farm for old, missing, locked or unusable checkpoints. Improve the save flow, not the town layout. Keep invite behavior, Shallot, and existing save keys and wardrobe IDs.

## Plan

1. [x] Persist the owner's checkpoint in the existing revision-guarded SQLite homestead record. Restore it on the server after restoring the world and validating a route. No position accepted from a browser or from an invited/temporary room. Preserve existing saves without a checkpoint.
2. [x] Offer one-click **Continue** from the welcome screen when a homestead is known, using the saved look. Keep character editing available. Distinguish first-time creation, invitations, and **Fresh chapter** (temporary world and personal progress). Do not replace the player's own homestead with an invited room's world.
3. [x] Show confirmed local-save status in Menu; keep cloud-profile status in Cloud save. Restore must make Continue discoverable even when the restored homestead lives only on the server. Use existing revision checks for opt-in profile sync.
4. [x] Verify legacy and invalid checkpoint fallback, resume after server restart, personal/world progress, temporary replay isolation, invite separation and cross-device restore. Run `bun run check`, `git diff --check`, and Chrome against disposable room data.

## Verification

- Bun tests cover exact owner position and progression, an independent guest position, no-save replay, and legacy or inadmissible checkpoint fallback.
- Chrome created a homestead, harvested a crop, walked into Willowbank, restarted Bun against the same disposable SQLite database, and used **Continue** to return to Willowbank with the crop. It also verified that replay harvesting did not alter the saved profile and that a separate invite left the owner's local homestead fallback intact.
- A fresh 390 px browser restored the optional cloud save, reloaded, and pressed Enter to continue at the server checkpoint. Save keys were not written to the evidence archive.
- `bun run check`: 50 passed. `git diff --check`: clean. Local replay and screenshots: `../fablefurrow-perf/continue-save.h0uIgp/`.
