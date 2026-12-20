# Chapter two

What would bring friends back to the same farm: a bell that nobody answers, a place at supper or a lesson to teach? These are three proposals for one chapter. The owner chooses the arc.

## Where chapter 1 leaves players

The group [confirms one channel](../../../src/game/farm-handlers.ts#L72-L83) at the sluice and wakes to [tracks in the clearing or a delivery sign by the beds](../../../src/client/world3d/live.ts#L173-L184). After either choice, the [shared rillkin](../../../src/domain/willowbank-guidance.ts#L60-L64) can [practice wading to become Reedwake or carrying water to become Rainmantle](../../../src/domain/story.ts#L47-L61). [Using its gift ends the chapter](../../../src/game/farm-handlers.ts#L84-L91): Reedwake opens an [extra crossing to Willowbank](../../../src/domain/valley-map.ts#L51-L55), or Rainmantle [waters the dry bed](../../../src/client/world3d/live.ts#L185-L190). The [journal](../../../src/domain/story.ts#L92-L103) keeps the channel, form and gift, and on a fresh farm [Quest shows “Chapter complete” and points south to Willowbank](../../../e2e/willowbank-guidance.e2e.ts#L84-L92). The [market, Ferry Light and Moss Court](../../../src/domain/valley-guidance.ts#L42-L115) give friends more to do, but none is a condition for that ending.

## The answering bell

**Player problem.** A friend who missed the sluice choice can read where the water went. What can they help the group find out about it?

1. At Home Farm, follow a knock to the reeds or the beds, wherever the group sent the water. Iona says, “There used to be an answer.”
2. One friend listens at [Willowbank’s bellstone](../../../src/domain/map.ts#L27-L40). Another watches [Bellstilt](../../../src/domain/species.ts#L74-L75) on the west bank in Lantern Reach. Quest pairs their notes: “One long knock as the water rises” and “Two quick taps as the last tracks reach dry ground.”
3. Meet at the [shuttered shrine](../../../src/domain/map.ts#L50-L53). Read the worn key to its creek map together. The keepers shut the gates at the first call to let the creatures cross. In the flood, the answer never came.
4. Bring the missing reply home. Choose the rhythm for Reedwake to tap at the reed bank or Rainmantle to drip into the dry bed. Try again until Bellstilt echoes it.
5. Choose who gets the first warning next time. Hang the bell by the beds so Iona can move the seedlings, or by the farm gate so Nessa can warn travelers.
6. Leave a call for a friend. On the next visit they can answer Iona from the garden or Nessa from Willowbank’s Ferry lookout. The rillkin repeats their reply at home.

**New.** Pair two observations in either order. Describe each sound in Quest so nobody has to hear or time a reply. Keep the last call open until someone answers. Reuse the same places and cast. A hanging bell: needs art (frozen until #32). Use a labeled marker for the first playtest.

**First slice.** Unit-test that two different calls reveal the shrine clue, even at [previously discovered landmarks](../../../src/domain/map.ts#L127-L132). The room checks each listener’s district and tile. Quest shows both lines. In one browser test, a guest records the second call and both players see the shrine lead.

**Save and replication.** Share `bellClues` (bellstone, Bellstilt, map and correct reply bits), `bellSite` (unset, beds or gate) and `callPending`. Derive the journal and reply site from them.

## A place for Iona

**Player problem.** Friends can reopen the market together, but the friend who grew the crops may miss the night everyone visits the stalls.

1. Once Willowbank market opens, take [Iona’s wish for a place in the court](../../../src/domain/iona.ts#L33-L37) to Ellis Vale. He posts a supper invitation on the [Delivery board](../../../src/client/views/delivery-board.ts#L26-L48).
2. One friend gathers [extra seeds](../../../src/game/gather-handlers.ts#L30-L36) with [Mosskip](../../../src/domain/species.ts#L39-L41) and grows a crop at Home Farm. Another checks the route the group lit in [The Ferry Light](../../../src/domain/ferry-quest.ts#L54-L60). Finish that quest first if neither route is lit.
3. Find out who’s still at work: Nessa at the Lantern Reach landing for the creek route, Alder on the Mistwood ridge for the bypass. The grower cooks [Herb & Fish Chowder](../../../src/domain/dishes.ts#L27-L31) and sets one bowl aside at the court.
4. Ellis saves Iona a seat. A returning friend can collect Nessa’s or Alder’s reply at the board and read it with Iona at home. “Next time, could we eat a little closer to the farm?”
5. Pick a spot for the next supper at Home Farm. Use [Show off](../../playing.md#co-op-and-saves) on a Garden Bench if there’s one nearby. Let friends add a Moonberry Tart to the invitation even after the heart fades.

**New.** Give the board a separate supper request. A contribution spends a cooked dish instead of [serving it for a personal boost](../../../src/game/town-handlers.ts#L103-L111). No new places or characters. A laid table: needs art (frozen until #32). Start with an invitation at the chosen tile.

**First slice.** Unit-test one bowl per open invitation. The room checks the court and the sender’s dish bag before it takes the bowl. Show **Save a bowl** on the board and the reply in Quest. In one browser test, two cooks offer chowder together. Both see one reply and only one bag loses a bowl.

**Save and replication.** Share `supper` (invited, guest found, bowl saved, reply delivered, tart added) and `supperSpot` (optional farm tile). Keep bags private. Save neither a guest’s name nor the temporary showcase heart.

## The cottage school

**Player problem.** Friends train beside each other, but the lesson one learns in a hard bout disappears from view before a new trainer arrives.

1. At Home Farm, Iona asks how a little Mosskip can stand its ground against a lunge. Start a lesson book on the cottage path.
2. Take a [ring](../../../src/domain/district-arenas.ts#L20-L26) each. Try **Brace** when Dewfin lunges at Willowbank’s Reed Ring. At Lantern Steps in Lantern Reach, watch how much sooner Glowmoth lunges.
3. Each time a trainer braces against a lunge in a new ring, add its lesson to the book, win or lose. Compare the lessons. Which would you teach first: how to recover stamina or when to brace?
4. Pin that lesson at the cottage. Try it with any companion. A breeder can bring a [Siltwhorl](../../../src/domain/breeding.ts#L14-L20) hatched from eligible [Mosskip and Dewfin parents](../../../src/domain/species.ts#L39-L50), but nobody needs an egg.
5. A returning friend takes the lesson to the matching ring. Brace against a lunge there to add a pupil’s note beside the teacher’s. The other lesson stays in the book for the next outing.

**New.** Turn a real bout into an authored tip for the next player. Keep fights individual. Reuse the cottage, rings and cast. An open book beside the path: needs art (frozen until #32). Start with a Quest entry.

**First slice.** Unit-test that bracing against a lunge at Reed Ring earns its lesson, unlike a wild bout against the same species. The room checks the [resolved turn](../../../src/domain/progression.ts#L270-L311). Show the tip in Quest. In one browser test, a guest earns it and the host can read it after **Continue** clears the bout.

**Save and replication.** Share `lessons` and `practiced` (one bit per lesson) and `pinnedLesson` (unset or lesson ID). Append lesson IDs in a new table keyed by arena mode. Never infer past lessons from [opponent wins](../direction.md#open-questions). Keep turns, XP and eggs private.

## What carries over

Offer the chosen story alongside existing Quest leads once the farm reaches `Stage.Complete`. Add no `Stage` values. [Reed access](../../../src/domain/valley-map.ts#L19-L26) and [Iona’s welcome](../../../src/domain/iona.ts#L33-L37) depend on that exact stage. Leave `Channel` and `Form` intact. Read gates through `valleyAccess`.

Append only the chosen fields to [homesteadFields](../../../src/domain/homestead-save.ts#L21-L31). Validate the new tail and read it as zero (not started) on older saves. Append the shared component to the schema and include it in [farm rules and snapshots](../../room-architecture.md#replication). No new personal fields or indices for districts, landmarks, forage, wardrobe or species.

Let anyone present propose a choice. Replicate the proposal only in the live room. Show the consequences before someone confirms. One player can do both jobs, even across visits. Record the outcome and what’s still waiting in the journal. Use [authored lines](waking-valley.md#adaptive-story) so no clue depends on an optional aside.

## Which story brings friends back?

| Arc | What waits for a returning friend | Size estimate | Main risk |
| --- | --- | --- | --- |
| The answering bell | A call to answer at the place the group chose | M | The clue feels like another landmark checklist if one line gives away the answer. |
| A place for Iona | A reply to carry and a supper to host | M | Friends may spend a dish when they meant to serve it. |
| The cottage school | A friend’s lesson to try in a real bout | L | A strong companion can finish a bout before the player sees a lunge. |

**Recommendation: The answering bell.** It follows the water even if nobody has visited the market. A friend who missed the first night can be the one who works out why the gates closed. To test [what brings the group back](waking-valley.md#what-brings-the-group-back), leave one call unanswered. Can a friend who joins later find the other end and answer without directions?
