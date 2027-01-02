# Zombie Survival

Select `"mode": "survival"` on a separate server. Leave town and its save ID alone. Build the new sprites with `npm run build-sprites`, then follow [Start a local server](../../../../docs/guide/survival.md#start-a-local-server). No staff role, editor flag or development build is needed for Play.

## Play

Choose **Enable sound effects & music** in the lobby for the combat sounds and the *Nightwatch* loop. This updates the [browser's game settings](../../../../docs/guide/survival.md#turn-on-combat-audio). During a wave the district darkens, zombies growl and lunge, and confirmed hits leave brief blood stains. Listen for approaching hoofsteps and boards breaking. [Install a barricade](../../../../docs/guide/survival.md#cover-the-four-doors) beside a marked entrance or directly from the crate.

Invite through Player options and accept in Notifications, or play alone. Choose **Ready** when the whole party is in the lobby. The two practice signs are optional. West runs a [Blueprint](server/practiceBlueprint.ts), east runs its [SDK counterpart](server/practice.ts). Either spawns a target, moves it and takes one shot after three seconds. **Cancel** removes the target.

At Night Mart, use **Open supplies** near the crate. Preparation lasts 40 seconds before waves one and seven and 30 seconds before the others. Buy ammunition, board a door or upgrade a weapon. During **Defend**, aim with a click or tap, including on open ground. Unicorns can turn a floating weapon with the cursor while facing either way. Nearby players can see the direction. **Fire** and **Swing** target the nearest visible zombie in range. Use **Draw** to switch between ranged and melee weapons. Cover four entrances for seven waves. The horde grows with the size of your party. A bat or its axe upgrade stays available even at zero ammunition. A wipe or timeout ends the run. See [the full rules](../../../../docs/guide/survival.md#defend-night-mart).

## Change the demo

| Task | Source |
| --- | --- |
| Change the voting and launch conditions | [Lobby installer](server/index.ts), [party membership](../../server/services/party.ts) and [travel](../../server/world.ts) |
| Tune waves, starting gear, enemy stats or safe seats | [Server definitions](server/rules.ts) and [round controller](server/run.ts) |
| Change prices, UI payloads or the opening style | [Shared contract](shared/messages.ts), [controls](client/index.ts) and [equipment](../../client/weapons/equipment.ts) |
| Tune shot feedback, bites and audio | [Combat effects](../../client/weapons/effects.ts), [sound mix](client/sound.ts) and [samples](../../../../assets/sounds/survival/) |
| Extend the standard kit | [Weapon catalogue](../../common/weapons.ts), [Survival additions](shared/weapons.ts) and [mode integration guide](../../../../docs/guide/survival.md#add-a-weapon-to-a-mode) |
| Adjust Night Mart artwork | [Object keys](shared/entities.ts), [views and lights](client/entities.ts) and [license](../../../../licenses/LICENSE_SURVIVAL.txt) |
| Move the shop or change route finding | [District layout](server/layout.ts), [shop and perimeter](shared/district.ts), [approach routes](server/routes.ts), [wall damage](server/defenses.ts), [chase](server/horde.ts) and [A*](server/path.ts) |
| Use combat from another map | [SDK and Blueprint guide](../../../../docs/guide/survival.md#register-combat-on-a-map), [combat implementation](../../server/combat.ts) and [collision sweep](../../common/trace.ts) |
| Verify the change | [Run and practice tests](../../tests/server/survival.spec.ts), [SDK tests](../../tests/server/combat.spec.ts) and [rendering tests](../../tests/client/survival.spec.ts) |

Keep the player limit within the available clear seats. If you move an entrance, update the matching preview, collision checks and external spawn points. Arena state lives only in that map's controller. Use the existing [mode registry](../server.ts) and [client registration](../client.ts) for new modes.
