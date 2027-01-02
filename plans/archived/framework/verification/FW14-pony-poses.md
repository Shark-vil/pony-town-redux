# FW14 · Verify the fall with every mane and tail

[Roadmap](../README.md) · [Priorities and status](../../README.md#mode-authoring-and-verification)

## Verification question

Do all supported hairstyles remain attached, correctly layered and recognizable from the first falling frame through the resting pose? [collapse and fallenFace](../../../src/ts/client/ponyAnimations.ts) supply the animation. [PonyFallen handling](../../../src/ts/client/pony.ts) applies it to the character. [drawPony](../../../src/ts/client/ponyDraw.ts) composes the existing hair and tail layers. This is a coverage task. No particular clipping defect has been established.

## Proposed fixture

1. Enumerate legal front mane, back mane and tail choices from the current character catalogue, including the empty choice. Construct reproducible synthetic ponies with contrasting coat and hair palettes. Record the catalogue revision and IDs. Fail the coverage check when a new legal option has no case.
2. Render every choice individually in both directions for every frame and the settled pose with the production drawing path. Include a standing reference. Use fixed timing and native pixel scale. Keep sprite anchors, shadow and untrimmed canvas visible in diagnostic sheets.
3. Add a combination pass for long hair, large tails, hats, horns, wings, layered accessories and equipment. Publish separate counts for individual options, pairs and combinations actually exercised. Never present a sample as an exhaustive Cartesian product.
4. Compare head and tail anchors, occlusion order, detached pixels, unexpected cropping and frame jumps. Use automatic comparisons to flag candidates. Review flagged frames against native standing and lying poses using the [game design standard](../../../SPEC_GAME_DESIGN.md). Store reproducible fixture inputs and approved references separately from local captures.

## In-game acceptance

- Use Browser MCP with two clients. Confirm a player and a zombie enter the fall from movement and an interrupted attack. Check both directions, near the viewport edge, by a wall and in front of another pony. Compare normal and enlarged zoom in daylight and during a wave.
- Observe the final frame until cleanup. Check that the body cannot continue attacking or be selected as a live target. Verify revival, transfer, reconnect and the loss of the fallen pose. Compare what the observer sees with the owning client.
- Extend [pony drawing](../../../src/ts/tests/client/ponyDraw.spec.ts), [Survival animation](../../../src/ts/tests/client/survival.spec.ts) and [server lifecycle](../../../src/ts/tests/server/survival.spec.ts) checks. Record supported counts, skipped combinations and any renderer differences.
- Follow the [audit procedure](../../README.md#unconfirmed-issues-and-audits) to record the character recipe, frame, facing, zoom and expected result for any reproducible defect. Add a focused regression before changing offsets or layers. Recheck ordinary standing, walking and lying poses. Keep original animation contributions and underlying sprite licenses distinct.
