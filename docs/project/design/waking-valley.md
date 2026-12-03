# The Waking Valley

This is the narrative design record. The [playing guide](../../playing.md) owns current mechanics, and [the playtest plan](../playtest.md) owns what to verify now.

Four friends inherit a neglected farm at the edge of an overgrown valley. The caretaker needs the spring flowing again. A shy creature in the clearing can open the old irrigation gate once it trusts the group. The way the players solve the problem determines what the village wakes up to.

The local first chapter implements Iona, the offering, the two water routes, both mornings, and both evolution forms. The group shares one companion in this chapter. The creature models are reusable GLB assets. The game uses authored dialogue that reacts to shared choices, and the journal records the outcomes for late joiners. Both branches passed the multiplayer story tests. A friend-group browser playtest is next.

The whiteboard draws on the creature-collecting and farm-life genres. The prototype uses an original valley, creatures and art. Draft visual direction is hand-drawn 2D characters and creatures in a simple 3D environment, with a fixed tilted camera. Test whether the sprite reads against terrain, whether obstacles hide it correctly, and how much drawing one creature needs.

## Early design draft

The 2026-11-04 brainstorm drafts (valley premise and overnight game-master loop, structured dialogue with game effects, creature befriending and farm jobs, different roles for friends in one world) stay in the private project archive. They are historical, not a current spec.

## The valley beyond the farm

**Draft story.** Long ago, the valley's caretakers learned to read the creatures' seasonal migrations. When the spring changed course, they followed it, found new habitats, and opened routes between settlements. Then came a flood. Someone closed the gates for good, and the settlements lost touch. Each time the group restores a route, they find a piece of the old network and a different account of why it was cut off. The long story asks which places the group will reconnect and what responsibilities they take on by doing it.

The farm is where friends regroup and see what has changed since their last outing. The valley beyond it gives them a reason to leave. Begin with a few authored destinations anyone can learn and remember. Seasonal water levels, migrating creatures and local requests can change what those same places offer. Later, generate parts of the trails and what players find along them. Give each major destination a recognizable landmark, an authored dilemma, and a consequence that can reach home.

The prototype has four original 3D base characters and twelve wardrobe options across face, hair, clothing and accessories. The dressing room offers rotation and a face close-up. The co-op scene projects the same models into the isometric map view, and the four base models are available as GLBs. The farm's south path leads to Willowbank Trail and onward to Lantern Reach, a larger route with lantern cairns and a shuttered shrine. Five landmarks can be recorded in the shared journal. Reedwake's chapter ending opens a shortcut to the far side of Willowbank.

Mosskip, Glowmoth and Cindernewt are personal companions separate from the shared rillkin. Each player can befriend a starter, earn XP through turn-based practice and recruit other creatures they have bested. Each companion has its own XP and learns a signature move at level 2. The prototype caps levels at 5 and holds the roster for the life of the room.

## First playable day

1. Start the friends together by the existing south plot. Caretaker Iona shows them the dry irrigation channel. The golden crop is ready to harvest, so players can learn the existing interaction immediately.
2. A creature called a *rillkin* has been leaving wet tracks around an abandoned sluice. Someone can follow the tracks while someone else brings the crop. The rillkin retreats when approached. Place the crop on a flat stone and step back to gain its trust.
3. The rillkin leads the group to the sluice. There's enough water for one channel on the first night. Let each player see both choices and their immediate tradeoff before the group confirms.
4. At dawn, show the change on the map before Iona comments on it. The rillkin can now water one plot in exchange for food. End with one lead the group can pursue next session.

| Choice | Next morning |
| --- | --- |
| Send water to the clearing | A wetland path reopens and fresh creature tracks lead toward the old shrine. The group still waters the home plots by hand. |
| Send water to the farm | Irrigated beds unlock an early delivery to a nearby settlement. The shrine route waits for another way to restore the clearing. |

Give both choices a tangible benefit. During the playtest, ask the players what changed, why they think it changed, and what they want to do next.

## What brings the group back

- **A familiar place changes.** After the sluice choice, a wet spring might send a new creature through the already familiar clearing. The track pattern tells players where to look. On a dry spring, the rillkin leads toward a shaded pool instead.
- **A relationship becomes a capability.** Knowing a creature's habits helps the group earn trust. A trusted creature can help with a farm job or act as a guide to a route it uses in the wild. Players can pick what the creature helps with and still visit it in its habitat.
- **An old decision creates a new problem.** An irrigated farm produces surplus and brings in a traveling seed merchant. The merchant's offer may create a conflict with a neighbor who needs the same water. The group can broker a deal, change the sluice later, or find a new source upstream. NPCs can disagree without one choice being a morality score.
- **A friend can miss a session.** Advance seasons by nights the room has played. On return, a player can see the valley journal entry and one visible change near home. Save major group choices for the players who are present and clearly show what they are agreeing to.

## Creature evolution ideas

Try a companion whose form reflects what it has experienced with the group. The first rillkin line could branch into two forms that each open a different way to play.

| Draft form | How it might emerge | What it changes |
| --- | --- | --- |
| Reedwake | Spend time with the rillkin following tracks and restoring shallow pools. | It guides the group across flooded ground and helps them find creatures that visit the reeds. |
| Rainmantle | Tend irrigated beds with the rillkin and take it along on a dry-season seed delivery. | It can store water and release it at a dry plot or a spring-fed mechanism. |

Show the direction of change through behavior and appearance. A companion that spends time at the edge of the wetland might start growing flattened feet and wading ahead of the group. Let the players choose when to commit to a form after seeing a clue about what it enables. Iona can comment on experiences she remembers, and the new form can make an authored route or story lead eligible. Keep the evolution conditions in game rules so the group can learn them through play.

The first sluice choice can open opportunities for either path over time. Keep evolution, capture or befriending, combat, and personal versus shared companions open for discussion. The first encounter can test whether the group cares about the creature before adding either form.

## Ideas to try after the first loop

| Idea | Smallest version worth playing |
| --- | --- |
| Trust through observation | The creature follows the sound of running water but retreats if approached head-on. One player tends the crop while another notices where the creature feels safe. Try a feeding spot and a visible trust reaction before adding more personalities. |
| A creature changes what the farm can do | The first companion waters one chosen plot each morning. A second could clear a root that opens a shortcut. Give each companion one action the players can see and plan around. |
| A shared decision at dusk | Let players propose where the water goes from a map at the gate. Show which choice the room is about to commit, then let the story react to that single decision. For the first build, the room leader confirms when everyone is ready. |
| The valley remembers | Put one visible change in the environment alongside the morning dialogue. The reopened spring brings tracks to the clearing, or irrigating the farm makes the caretaker hang a delivery sign. Let later dialogue refer to those facts. |

## Adaptive story

The prototype supports optional Gemini asides from Iona at dawn, evolution, and the chapter ending. Each request uses the current authored scene and shared journal facts. The room replicates the accepted line, drops replies that arrive after a scene change, and continues with authored dialogue when the provider is unavailable. The provider and room behavior were tested with fake responses. A live dialogue comparison is still open.

- Keep a shared valley journal of consequential facts. Record what happened, where, and which NPCs witnessed it or heard about it. Iona can thank the group for opening the farm channel. A distant merchant can learn about the surplus through a delivery or a rumor. Both can interpret the same fact differently.
- Give each NPC a motive, a concern, and a small set of actions the game supports. A model can improvise how Iona asks for help or propose one of the current leads. The game verifies whether that lead exists, whether Iona knows about it, and whether the group has met its prerequisites before it appears in the journal.
- Author the premise, named places, NPC motives, event prerequisites and consequences. Record relevant game facts such as whom the group helped, which creature joined and where the water went.
- Start with an authored morning for each branch. For the generation experiment, send Gemini a compact summary of in-game events, the NPC's voice and the eligible event IDs. Let it draft a short line and optionally propose an eligible event. Every event has authored text. [Gemini structured output documentation](https://ai.google.dev/gemini-api/docs/structured-output)
- The server checks the response shape, eligibility and current world state before committing one event per room and day. Cache the committed outcome so a reconnect or retry shows the same result. Use the authored event if the response times out, conflicts with world facts, or fails validation.
- Compare the two treatments using the same player choices. Look for a clearer sense of consequence, more convincing NPC dialogue, and a follow-up the players want to pursue. Record response time, fallback rate and cost per played day.

Later story ideas from the board include NPCs remembering the group's actions, clues opening routes, creature care changing farm jobs, and rival approaches to restoring or developing the valley. Try these as consequences of play once the first morning makes sense.
