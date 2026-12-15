# First friends playtest

Use desktop for the first remote session and repeat the critical controls on physical iPhone and Android before widening access. Start with a fresh save on a disposable instance of the [private draft](https://github.com/larsboes/mythmeadow/pull/10) and follow its [playing guide](../playing.md). Use a separate browser profile for the guest. The full route is Chapter One, Willowbank market, Ferry Light, Battle Pavilion, and Moss Court. The earlier checkpoint (private project archive) records the baseline invite and Willowbank runs.

| Check | Pass |
| --- | --- |
| Entry and controls | A first-time player enters without waiting for the film to end, can identify their avatar, and can move and interact by keyboard or touch without being coached. Reduced motion and keyboard focus stay usable. |
| Shared harvest and pickup | Players can tell what they are about to gather. Far-away attempts pay nobody. Two players trying the same item see it disappear for everyone and exactly one receives the reward. Only confirmed gains are treated as success. |
| Chapter continuation | Each friend can name their next action from Quest at dawn, after the market reopens, and after the Ferry Light. Both see the Pavilion open, and each can tell which companion gets training XP before choosing an arena. |
| Return and recovery | A remote friend joins over HTTPS; reconnect keeps the intended progress; a restore into a disposable target recovers the farm and owner save. |
| Walking feel | Check first move, sustained walking and a district boundary separately. Record the device, route, build and where a hitch occurs, rather than a blanket “laggy.” |
| Avatar silhouettes | Review signature looks from the front, both sides, and back in the dressing room, then at normal game zoom while walking and running. Faces should stay readable, hair and headwear should sit against the head, and braids, sleeves, and bags should keep distinct outlines instead of merging into the body. |

Pickup is confirmed by the awarded item or crop and its disappearance for both players. The pickup fanfare follows the room’s confirmed reward to the player who claimed it. The story’s rillkin and each player’s companion roster are separate. Shared market, ferry, and town progress have different ownership from personal inventory and XP. Keep the existing crop rewards and move-in rules for this playtest. [Owner decisions](owner-decisions.md)

**Browser rehearsal.** On the private draft, two clean Mac Chromium profiles played the first loop locally. The guest finished the Ridge ferry route, built the Pavilion, trained their own Mosskip and won at Moss Court. The owner saw the shared milestones and retained their own companion progress. The session used one Mac and a disposable loopback server. 2026-12-03 — Invited guest through the Ridge ending and Moss Court (private project archive)

**Current draft preflight.** Emulated phone touch input reached the farm, held and released movement, opened Quest, and used Valley map. Close map stayed visible in short portrait and landscape layouts while the district details scrolled. Repeat on the two physical devices. After winning Moss Court, use Valley map to choose Reed Ring or Lantern Steps while the Quest handoff awaits a decision. 2026-12-03 — Keep Close map in reach on touch screens (private project archive) · [Moss Court handoff · 2026-12-03](owner-decisions.md#moss-court-handoff--2026-12-03)

## Wardrobe review

Try Gallery Day, Harbour Walk, Coastal Express, Sunday Social and Cider Terrace on their respective characters. Compare each to Signature in profile and at a sprint. Change hair, undo it and check that the fitted outfit returns. Save a look. Switch characters and check the saved picture before you load it.

At Home Farm, use **Bedroom mirror** to preview a paid hairstyle. Cancel and check the balance, outfit and keyboard focus. Apply a free hair color. Reopen **Wardrobe** and check the saved cards and hair color. In Willowbank, try **The Copper Comb** and **Vale & Hem**. Check their catalogs separately. Buying a hairstyle should remove its price from the hair picker. Trying an outfit at the tailor must leave the haircut alone.

Use [the status command](../development.md#project-status) to identify the expected model for each fresh outfit. Open the [cast gallery](../development.md#cast-gallery) to compare the original sheets, profiles and movement. In Chrome, compare Signature, Chic and Légère, then the remaining Studio buttons. Turn, zoom, pan and reset. Check whether each outfit offers the correct garment controls. Change a haircut to trigger an illustrated fallback, then select the fitted outfit again. Verify the saved look in Storybook.

For Kit, turn to profile. Check the [curls](../../scripts/character/kit_curls.py) behind each ear and under the cap brim. Compare the upper-back ends on Signature with the waist-length curls on Chic and the pinned bob on Légère. Can you see both pins against the hair? Check that the glasses leave her eyes clear. Walk and run. The ends of both long cuts should swing clear of the sleeves. The bob and pins should stay together. In profile, check that the front curls follow the lapels. Watch the trouser pocket as Kit sprints. It should stay below the map case. In close-up, check the [compass rose, contour stitching and engraved buckles](../../scripts/character/kit_insignia.py). Change the button color. The compass should keep its brass rim and dark enamel face.

Choose **Kit → Looks → Nordic**. Try [each cut](design/feature-ideas.md#kits-nordic-collection) in copper and blonde. Switch between **Straight** and **Curly** without changing the dye. Turn to profile and run. Look for gaps behind the ears, hair crossing the glasses or sleeves, and boots breaking through the skirt. On the straight cut, check the back for blotches where layers cross, and the clip above the left temple. The clip should disappear with **Curly**. Change outfits, undo, then reload a named look. Check the texture and dye on a second player’s screen. The original cards above Nordic should still restore Kit’s three original cuts.

Choose **Bouncy waves** on Kit’s Signature outfit. Turn the illustrated model from front to profile. Check the curls by her ears for pale streaks and the neckline for spikes. Restore Signature and check that the cap returns.

For Mei, switch between the archivist’s waistcoat, the trench and Seed Faire. Check that the selected garment, not the previous one, determines the help text and dye controls.

Choose **Mira → Légère**. Compare River Festival with the [illustrated sheet](../../art/characters/archive/illustrated/mira-personal-turnaround.png). From the front, look for the bow beyond the crown and a clear V between the linen folds. Change the skin tone and check the throat against the face. Turn to profile and look for a hard line under the jaw. Check the lapels and shoulder seams at both limits of **Studio → Body → Shoulder width**, then watch the ponytail during a sprint.

Compare [Jun, Ren and Rowan](men-art-pass.md) with their illustrated signatures at the same height. Turn Jun to check where the fringe meets the headband. Check Ren’s sideburns from behind each ear and Rowan’s curls under the brim. Widen the shoulders in Studio, then sprint. Watch the seam between the sleeve and the shirt on the backswing.

Turn Mira, Kit and Mei to both profiles. Check the nose, lips and chin in close-up. Kit’s curls should clear her glasses. Check Mei’s gold pins against the swept fringe.

For each fitted Mira outfit, try **Studio → Outfit → Shoes**. Switch from white sneakers to pumps, then to lace-up boots. Check both ankles in profile. The sneakers should rest flat from heel to forefoot, with only the toe turning up. Check that the pumps retain an open arch. The stockings should meet the shoes. River Festival should have no dark band where the original boots ended. Change outfits, save a named look and reopen it on the farm. Check that the selected pair stays on. Choose **Outfit shoes** to restore the preset.

At full length, check each pair of [heels](../../scripts/character/heels.py) for contact at the heel and ball of the foot. Look for daylight under the arch. Move **Studio → Outfit → Boot height** to both limits. Check the trouser seams at the tops of Mira’s and Kit’s field boots. The [tapered trousers](../../scripts/character/tapered.py) should stay inside the shafts. On Summer Promenade, check the stocking and riding boot options for fabric showing through the ankle. Try a different haircut, then undo it to restore the fitted look.

Use `VITE_AVATAR_STUDY=off` for the reference. Turn illustrated Mira three quarters to either side. Check the hip while her hand swings away. The trouser pocket should remain visible without a second hand. Compare [generated Mei](../development.md#review-generated-mei) with her illustrated Seed Faire outfit. Watch the ribbon and collar in profile. Sprint, stop and turn. Does the hem clear both boots without spreading when she stops? Try blonde and copper hair. Switch to Chic and back to Légère. Set **Blouse color** to Mulberry and move **Top fit** between both limits. Check for red or purple patches under the bow. The white bib and cuff lace should stay pale. Check the loose hair against the cheeks while turning. In the [default build](../development.md#review-the-blender-cast), check the blonde profile for bright spots at the crown and gaps above the ear. Watch both sleeve seams through a sprint. Switch to Mira and back. Does Mei keep her hair color and skirt length?

Start with [Mei](../development.md#guided-wardrobe). Can you try Chic, then Légère, without leaving the preview? Change just the hair color. Try a clip on each side and turn to profile. Does the dye reach the ends of the hair without coloring the cheek or eye? Compare Kit in copper and blonde, with and without the cap.

Use **Next** on a phone. Keep the preview in view while adjusting a slider. Undo a drag, then redo it. Switch characters and return. Check the draft, the cost of new items and the name on the save button before you start the farm.

## Avatar profile finding

Compare [generated Mira and the illustrated reference](../development.md#review-generated-mira) at normal Storybook zoom. Judge the moving figure first. Can you recognize Mira by her braid and field clothes? Do her feet meet the ground without sliding or stretching? Watch the arm pass the satchel and the knee bend over the boot. Then compare the front views at the same scale. Check the head against the full standing height and the eyes against the face. Does she still look like illustrated Mira?

Open **Studio**. Save a look with a butterfly on one side and longer legs. Switch outfits, then restore the saved look. Check the clip in both profiles. Try the tallest fit with the boater and check that the crown stays in frame. Confirm a second player sees the same fit after a farm wardrobe change.

Select Mira in a fresh wardrobe. Check that the chooser, **Signature** and **Studio** show Wayfarer. Switch to Creek Guide and back. Check that **Reset all** restores Wayfarer and that a saved Creek Guide still opens as Creek Guide. Try Creekside and Ferry Day in **Studio**. Check the ankles above the trainers, the hem in a sprint and the bag under each arm swing. Add the boater to each cut. Turn the pendant and pearl choker to profile. Check that the chain reaches the nape without sticking out at the sides. Choose Bouncy waves on Légère, inspect the hairline for spikes and undo the change. Switch to Chic and check that the open coat frames the dress without covering the belt or cutting through the skirt.

Switch to Summer Promenade and try both hairstyles. Watch the skirt as Mira sprints in profile. Do the knees stay clear of the hem? Do the waves move at the tips without sliding at the roots? Add the boater and bag. Check that the brim stays in frame and the swinging hand clears the bag.

Does Mira look straight at you from the front? Can you see both eyes in each three-quarter view? In profile, only the near eye should show. Look for stray marks on the cheeks. Check that the braid follows the shoulder without cutting through the collar. The shadow below the lip should stay on the skin as Mira turns.

Try the lightest and darkest skin dyes. Can you still see the brows and the corners of the smile? Change the coat dye. The folds should stay on the sleeves. As the hand swings past a pocket, check that no second hand appears on the trousers.

The original illustrated reference had two separate defects. Its [silhouette reconstruction](../../scripts/reconstruct-avatars.py) flattens the profile even without the texture. Its [projection](../../src/client/render/avatar/avatar-projection.ts) also put the side illustration’s hand on the trousers before the occluded strip was excluded. Marking that hand cyan colored the same patch on the leg. Neither a wider silhouette nor another layer of clothing fixes both problems.

The earlier bust looked like a figurine, with helmet hair and a rope braid. Lars approved the full-character direction for the separate `art/avatar-profile-mira` study. It restored the profile but retained the extra hand. Keep its fit trials as references: Beret & Denim for hat seating, Polka Evening for skirt clearance and Creek Walk for cape openings. They do not prove that the new geometry fits other outfits or bodies. Test one new body after approval, before any cast-wide change.

Keep the original fit coordinates and fixed views for comparison. If a second body needs more control than the motion groups provide, evaluate [Blender armatures](https://docs.blender.org/manual/en/latest/animation/armatures/skinning/parenting.html) and [glTF skins](https://github.khronos.org/glTF-Tutorials/gltfTutorial/gltfTutorial_020_Skins.html) before changing the runtime.

**After the loop:** let players choose which job their companion helps with, show a missed-session recap, or add a habitat change with a reason to revisit a familiar district. Validate one on players before staffing new arena formats or broader world expansion.
