# Zombie Survival

Select `"mode": "survival"` on a separate server. Leave town and its save ID alone. Build the new sprites with `npm run build-sprites`, then follow [Start a local server](../../../../docs/guide/survival.md#start-a-local-server). No staff role, editor flag or development build is needed for Play.

## Play

Choose **Enable sound effects & music** in the lobby for the combat sounds and the *Nightwatch* loop. This updates the [browser's game settings](../../../../docs/guide/survival.md#turn-on-combat-audio). During a wave the island darkens, zombies growl and lunge, and confirmed hits leave brief blood stains. Barricade impacts scatter wood.

Invite through Player options and accept in Notifications, or play alone. Choose **Ready** when the whole party is in the lobby. The two practice signs are optional. West runs a [Blueprint](server/practiceBlueprint.ts), east runs its [SDK counterpart](server/practice.ts). Either spawns a target, moves it and takes one shot after three seconds. **Cancel** removes the target.

In the cabin, stand near the crate and use **Open supplies** during preparation. Buy ammunition, choose a stone entrance and confirm a barricade, or save 40 credits for the rifle in wave two. During **Defend**, click a zombie or use **Fire** for the nearest clear target. At zero HP, spectate until the next preparation. Finish three waves to win. A wipe or timeout ends the run. Rejoining puts you back in the lobby without your old seat or gear. See [the full rules](../../../../docs/guide/survival.md#defend-the-cabin).

## Change the demo

| Task | Source |
| --- | --- |
| Change the voting and launch conditions | [Lobby installer](server/index.ts), [party membership](../../server/services/party.ts) and [travel](../../server/world.ts) |
| Tune waves, starting gear, enemy stats or safe seats | [Server definitions](server/rules.ts) and [round controller](server/run.ts) |
| Change prices, UI payloads or the opening style | [Shared contract](shared/messages.ts), [controls](client/index.ts) and [equipment](client/equipment.ts) |
| Tune shot feedback, bites and audio | [Combat effects](client/effects.ts), [sound mix](client/sound.ts) and [samples](../../../../assets/sounds/survival/) |
| Move the cabin or change route finding | [Island layout](server/layout.ts), [wall damage](server/defenses.ts), [chase](server/horde.ts) and [A*](server/path.ts) |
| Use combat from another map | [SDK and Blueprint guide](../../../../docs/guide/survival.md#register-combat-on-a-map), [combat implementation](../../server/combat.ts) and [collision sweep](../../common/trace.ts) |
| Verify the change | [Run and practice tests](../../tests/server/survival.spec.ts), [SDK tests](../../tests/server/combat.spec.ts) and [rendering tests](../../tests/client/survival.spec.ts) |

Keep the player limit within the available clear seats. If you move an entrance, update the matching preview, collision checks and external spawn points. Arena state lives only in that map's controller. Use the existing [mode registry](../server.ts) and [client registration](../client.ts) for new modes.
