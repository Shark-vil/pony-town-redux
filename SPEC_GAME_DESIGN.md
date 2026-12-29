# Pony Town Redux game design specification

Use this standard for world layout, pixel art, characters, animation, lighting and interactions. [SPEC_UI.md](SPEC_UI.md) covers controls, panels and input. Apply both when a feature crosses the boundary between the world and the interface, such as a placement preview or a minimap.

## Design for a shared social space

Players should recognize their character, find other players and understand where they can walk, gather and interact. Preserve room for groups, chat bubbles and movement around a gathering. Scenery should help players describe a meeting point and find it again.

**Use the current fork as the visual baseline.** Before implementation, choose a comparable local scene and an existing asset at the same scale. Compare silhouettes, palette, detail density, perspective and behavior. A major change in art direction requires an explicit user request. Keep the rules local to the work in scope while the broader refactor is pending.

The supplied local captures show daytime paths, ponds, benches and a torchlit clearing at night. The upstream captures illustrate additional situations such as winter crowds, layered interiors and active building tools. Use them to judge readability and interaction needs. Design original layouts and artwork that fit the fork. Verify available features in the current branch before relying on them.

## Compose a location

Start with the route a player takes into the scene, the place they might stop and the route back out. Judge the composition from a moving player's camera as well as from the full map.

| Situation | Design target | In-game check |
| --- | --- | --- |
| Path or junction | Keep a continuous strip of walkable ground. Put a recognizable landmark near the decision point. Break long edges with small variations in grass and soil. | Approach from each branch. The next route remains visible behind trees and signs. |
| Gathering place | Frame a quiet open area with benches, shrubs, trees or lights. Leave standing room in front of seats and a route around the group. | Place several characters together and display chat bubbles. Check that passersby can still cross. |
| Pond, cliff or forest edge | Give the boundary a continuous readable silhouette. Cluster rocks, leaves and flowers near changes in terrain. Leave quieter stretches between clusters. | Follow the edge and inspect inside corners, tile joins, shadows and collision. |
| Interior | Use floor materials and furniture groups to distinguish circulation, seating and working areas. Keep doors and exits recognizable. | Walk behind furniture, sit where supported and leave through the expected exit. Check the camera near room edges. |
| Seasonal or event dressing | Preserve familiar landmarks and route shapes. Group decorations around existing destinations. | Compare the normal and decorated scene. Check access, lighting and cleanup when the event ends. |

Avoid uniform scattering and repeated decoration at every tile. A fork in a path can be identified by a single signpost and a nearby pond. A dense arrangement of props at that point can obscure both the route and the ponies standing there.

Use [map data](src/maps/) together with [server map construction](src/ts/server/maps/). Check runtime spawns, triggers, seasonal changes and instance ownership before editing terrain. Preserve access to essential doors, boats and spawn points.

## Pixel art and scale

- Work at native sprite resolution. The [world grid](src/ts/common/constants.ts) uses **32 × 24 art pixels per tile**. This is a ground measurement. Use a nearby pony, bench, door or tree to judge the size of a tall sprite. Browser screenshots include additional scaling.
- Match the existing elevated view. Show enough of the top and front of a prop to explain its shape. Keep verticals upright and align its base with the ground plane. Compare the contact point against adjacent objects.
- Build the silhouette first. Use connected clusters of pixels, material-colored outlines, grouped midtones and small highlights. Reserve the strongest edges for parts that need to read at play scale. Avoid noisy single-pixel texture across large surfaces.
- Use irregular but connected edges for grass, dirt, water and stone. Inspect repeated tiles in a patch large enough to reveal seams, obvious stamps and abrupt changes in texture. Test corners and transitions in both directions.
- Keep sprite edges crisp through existing pixel rendering and palette paths. Use soft falloff for light where the renderer supports it. Avoid baking scene-wide lighting or a permanent night tint into reusable art.
- Edit the relevant [asset sources](assets-source/) and follow the [asset workflow](README.md#adding-assets). Preserve existing sprite IDs, palette mappings, animation anchors and saved selections. Follow [asset licensing](README.md#licensing) and record attribution where required.

## Color, lighting and depth

Use a few related values per material. The local daytime scene uses soft greens, warm sand, cool water and darker foliage to separate overlapping forms. Keep strong accents sparse enough that a brightly colored pony, an item or a selection marker still stands out.

| Condition | What should remain legible |
| --- | --- |
| Daylight | Paths against grass, water edges, tree trunks, feet and contact shadows. Reserve patches of low detail around active areas. |
| Dusk and night | Preserve ground boundaries and dark character silhouettes under cool ambient light. Place warm pools of light at useful destinations and turns. Keep quieter dark gaps between sources. |
| Snow or bright terrain | Separate pale characters and objects with edge contrast, cool shadows and variation in ground values. Check white interaction indicators against the brightest patch. |
| Interior or cave | Let local lights explain their source and nearby surfaces. Check warm and cool areas together, especially at doors and around overlapping lights. |

Use the existing [game clock](src/ts/common/timeUtils.ts), [season colors](src/ts/client/environmentClock.ts), [client lighting](src/ts/client/game.ts) and [drawing order](src/ts/client/draw.ts). Check a light with its source active and inactive when supported. Avoid stacked halos that wash out the character or hide the floor.

Anchor each object where it meets the ground. Match its collider to the solid footprint and its interaction bounds to the reachable target. A canopy may overlap a path while the trunk blocks movement. Verify front, back and side approaches using the existing [entity definitions](src/ts/common/entities.ts), [colliders](src/ts/common/colliders.ts) and [client views](src/ts/client/entityViews.ts).

## Characters and motion

- Preserve the player's chosen colors, markings and proportions. Check pale, dark and saturated characters against the scene. Include asymmetric designs and more than one supported character scale when changing wearable art.
- Follow [pony drawing](src/ts/client/ponyDraw.ts) and existing [animation sources](assets-source/animations/). Check both facing directions, head turns and relevant standing, walking, sitting, lying and flying frames. Inspect hair, eyes, wings, accessories and held items where they overlap.
- Keep feet planted during contact frames and accessories attached through motion. Watch complete loops and transitions for jumps, sliding, flicker or a one-frame change in depth.
- Use restrained ambient movement. Leave conversation and player actions readable in a crowd. Check effects with multiple nearby sources and avoid repeated work for invisible objects.

## Interactions and overlays

An interaction should communicate the target, the action and the result. Use the existing selection and feedback conventions. Preserve a way to cancel before committing a placement. A server rejection must leave the player with an accurate view of the world.

- **Building.** Match the catalog preview to the actual object or floor variant. Show the footprint at the intended location. Distinguish a valid position, a blocked position and a selected object through shape or text as well as color. Keep the target visible beside the tool panel. Verify the result after placement and cancellation.
- **Navigation.** At minimap scale, prioritize connected routes, boundaries, entrances and the player's location. Simplify fine decoration. Keep map zoom controls distinct from world zoom and check marker alignment when changing maps.
- **Conversation.** Check names, bubbles, status icons and tool hints above busy scenery. Preserve room around the controlled character with chat expanded and the action bar visible. Route panel styling and input through the [interface standard](SPEC_UI.md#match-the-existing-interface-before-implementation).

These are acceptance criteria for the affected feature. The [development plan](plans/README.md) tracks availability and remaining implementation work.

## Review a visual change

1. Capture the existing example and the changed scene at comparable camera positions, game scale, viewport and lighting. Identify the local reference in the review.
2. Inspect at normal play scale first, then zoom in to check pixel edges, seams and anchors. Include a narrower viewport for changes that affect framing or overlays.
3. Walk the affected routes, approach objects from both sides and test the relevant interaction. Check the busiest and quietest parts of the scene, including day and night where supported.
4. For shared changes, verify the result from another client. For persistent edits, reload a disposable save. For heavy effects, compare the same scene and entity count before and after.
5. Report the conditions actually observed, any deliberate departures from the existing style and any remaining verification gaps. Keep private chat and account details out of published captures.
