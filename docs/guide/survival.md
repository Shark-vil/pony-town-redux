# Zombie Survival

Defend an island cabin in a private match while other parties play on the same server. Use the lobby to compare a [Blueprint graph](#try-the-practice-signs) with its TypeScript implementation.

## Start a local server

Use a disposable database and the [game setup](https://github.com/Shark-vil/pony-town-redux#prerequisites). Stop the running game. Keep the existing town ID and its default mode. Use the root `config.json` with a loopback host for local play. The configuration template already includes the `siege` entry. If you have an older configuration without it, add this object to the `servers` array. Use the same free port in all three fields.

```json
{
  "id": "siege",
  "mode": "survival",
  "name": "Zombie Survival",
  "desc": "Co-op · Defend an island cabin. Leaving ends your participation. Match progress resets on return.",
  "port": 8094,
  "host": "localhost:8094",
  "local": "localhost:8094",
  "path": "/siege/ws",
  "flags": {}
}
```

From the game root, use the [local server manager](https://github.com/Shark-vil/pony-town-redux#manage-a-local-test-server) with the root test configuration. The manager builds missing assets and starts all configured entries.

```sh
./server.sh start
```

On Windows, run `.\server.cmd start` in PowerShell. Open the URL printed by the manager. Sign in, choose a character, select **Zombie Survival** beside **Play** and join. Normal accounts can play on a production build. Use separate browser profiles with disposable accounts to try two players. To remove the demo, remove its server entry and restart the managed servers. Choose town again if the last server is unavailable.

### Turn on combat audio

Choose **Enable sound effects & music** in the lobby or during preparation. If one channel is already on, the button offers the other. This saves the game's sound preferences in this browser. The shortcut sets muted music to 40% and leaves a nonzero volume alone. To control the two separately, use **Settings → Music** and the **Sound effects → UI and other sounds** checkboxes in game settings.

The cabin darkens during each attack. The instrumental track *Nightwatch* loops through **Defend** and the island playlist returns between waves. Pause and volume work during the attack. Previous and Next become available again when the playlist returns. Nearby growls come from the direction of the zombies. A bite sounds different from a strike against boards.

## Try the practice signs

Stand near the three lobby signs. The middle one explains the game. Click the **west** sign for **Blueprint practice** or the **east** sign for **SDK practice**. A green target walks one tile. Your private panel offers **Cancel** for three seconds. Stay near the sign for a clear shot. **Target down!** confirms the death event and the lobby controls return. Repeat and cancel to see the target disappear without a hit. Another player occupying the spawn prevents the attempt. The exercise costs no match credits.

With Edit and Bind access, open **Map editor → Inspect**. Click the west sign or choose **Blueprint practice** in **Inspect object**, then choose **View Blueprint**. The board opens a local copy of the running graph. Pan, zoom or select nodes to inspect their connections and values. Use **Download copy** to keep it. Edits to the copy do not change the live sign. The east sign runs TypeScript.

Both signs use [the same registration and SDK implementation](/source/src/ts/modes/survival/server/practice.ts.txt). The builder installs the [west graph](/source/src/ts/modes/survival/server/practiceBlueprint.ts.txt) with `MapLogic.addGraph` and the east behavior with `MapLogic.add`. Both versions check the original target after the delay so a cancelled shot cannot close a new panel. Compare [their shared test](/source/src/ts/tests/server/survival.spec.ts.txt).

[Download the schema 2 binding](/source/practice.json) to inspect it in [Blueprint](./logic.md). Use a test copy with Edit and Bind access for import. The binding contains the graph. The sign's position, five-tile Use range and combat definitions belong to the map. The west example needs clear ground from (11, 15) to (11, 16), a `target` NPC and a `pistol` that defeats it in one hit. For live firing use the installed sign in Play. Studio preview has no live player session or combat definitions.

## Defend the cabin

1. **Form a party.** Select another player and choose **Player options → Invite to party**. They accept in **Notifications**. Each member chooses **Ready**. Use **Cancel ready** to withdraw before launch. The lobby shows ready names. Pending invitations, missing teammates and a changed roster prevent an old vote from launching a match. Playing alone starts immediately.
2. **Prepare.** Everyone starts with 100 HP, 12 pistol rounds and 40 credits. Use the central crate or **Open supplies** while nearby. Eight rounds cost 10 credits. Choose a stone entrance for a 20-credit barricade, inspect the preview, then build or cancel. An occupied, blocked or already barricaded entrance refuses the purchase. The rifle costs 40 credits from wave two and replaces the pistol with 12 rounds.
3. **Defend.** Click or tap a zombie, or use **Fire** for the nearest clear target. Shots require a live target in range and line of sight. A pistol needs two hits at up to eight tiles. A rifle needs one at up to eleven. The server enforces cooldowns of 480 and 640 milliseconds respectively. Rejected shots cost nothing. Tab and Enter operate the panel. Escape releases keyboard focus.
4. **Survive.** A bite costs 20 HP. At zero HP the player spectates inside the same cabin. Each death costs everyone five credits, down to zero. Survivors keep their health. On the next preparation, spectators return at a clear position with 100 HP. All remaining players get 40 credits and four rounds. Gear and surviving defenses carry over.
5. **Return.** A wipe or 90 seconds without clearing a wave ends the run in defeat. Clearing wave three wins. After five seconds the party returns to the lobby unready. Leaving the server gives up your seat. Rejoin in the lobby and wait for the remaining players, or form a new party. The empty cabin and its resources are discarded. Match state is never loaded from a character save.

| Wave | Preparation | Solo enemies | Time between spawns |
| --- | --- | --- | --- |
| 1 | 20 seconds | 3 | 1.8 seconds |
| 2 | 18 seconds | 5 | 1.45 seconds |
| 3 | 18 seconds | 7 | 1.15 seconds |

Each extra member adds one enemy per wave, up to 12. Change the [wave table](/source/src/ts/modes/survival/server/rules.ts.txt) and [prices](/source/src/ts/modes/survival/shared/messages.ts.txt), run `npm run build` and restart both processes. [The controller](/source/src/ts/modes/survival/server/run.ts.txt) separates the shared phase from each defender's supplies. [The view](/source/src/ts/modes/survival/client/index.ts.txt) uses the channel's local panel for buttons and lets a private Logic prompt take priority. Nearby viewers see the [weapon and flash](/source/src/ts/modes/survival/client/equipment.ts.txt).

[The horde](/source/src/ts/modes/survival/server/horde.ts.txt) walks directly when clear and swims after players who leave the shore. When blocked, each enemy resumes [A*](/source/src/ts/modes/survival/server/path.ts.txt) for up to 24 expansions per tick, even as the target moves. An exhausted search switches to the first obstacle on the direct approach. Ordinary walls withstand three strikes and barricades five. [Removal](/source/src/ts/modes/survival/server/defenses.ts.txt) changes real collision and invalidates routes.

Rebuild the client and servers together after updating the [Survival channel](/source/src/ts/modes/survival/shared/messages.ts.txt). The arena uses a version 2 `survival:fire` request. Its result confirms a shot to the shooter even when other effects fill the event budget. Nearby teammates receive a version 2 `survival:shot` event. Both carry the actual impact position so a lethal hit still draws after the target disappears. The version 1 `survival:strike` event distinguishes bites from wall damage. The [effects](/source/src/ts/modes/survival/client/effects.ts.txt) and [sounds](/source/src/ts/modes/survival/client/sound.ts.txt) last only in the current map. A stale client must reload.

## Register combat on a map

Call `mapLogic(world, map).registerCombat(definitions)` once per live map. The trusted builder defines the catalogue. Both SDK behaviors and typed schema 2 nodes use [one implementation](/source/src/ts/server/combat.ts.txt) and the [same collision sweep](/source/src/ts/common/trace.ts.txt). See the [node reference](./sdk-and-blueprint.md#node-reference) for exact pin names. All new operations and the death event use version 1.

| Definition | Limits |
| --- | --- |
| `health` | Starting and respawn health from 1 to 10,000 |
| `spawns` | Named groups of 1–128 in-map tile vectors. Each attempt picks the first vacant, walkable point. |
| `npcs` | Name, pony appearance, health and speed from 0.1 to 6 tiles per second. Set `swims: true` to allow movement through water at half speed. Spawning still requires dry ground. |
| `weapons` | Damage and starting rounds from 1 to 10,000, range above zero through 32 tiles and cooldown from 100 to 60,000 milliseconds |
| `onShot` | Optional server callback after a successful shot. It receives the firing client, weapon key, target ID and position as one object, and the lethal flag. Both practice signs use this hook. |

Each registry holds up to 64 definitions. Keys start with a lowercase ASCII letter and contain up to 32 lowercase letters, digits, hyphens or underscores. Use integers for health, damage, rounds and cooldown. Sessions and NPCs share a 128-entry limit. An object can own 16 live NPCs. A map accepts up to 16 spawns per tick. NPCs expire after two minutes.

| SDK call or handler | Blueprint node | Result |
| --- | --- | --- |
| `enterCombat(actor)`, `leaveCombat(actor)` | `player.enterCombat`, `player.leaveCombat` | Enter from the actor's live Use in range. This spends the same one attempt as a registered operation or Finish Use. Leaving removes that object's session and owned NPCs. |
| `health(ref)`, `damage(ref, amount)` | `player.health`, `object.health`, `player.damage`, `object.damage` | Read HP or apply 1–10,000 damage. A dead player has zero HP. A dead NPC disappears. |
| `Behavior.death` | `event.death` | Fires once at zero. Actor is the participating player. Source is the defeated NPC's retired reference, or null for player death. Queued events and delays for that combat session expire when the player leaves it. |
| `respawn(actor, key)` | `player.respawn` | Restore a dead player at a safe point in the registered group. Refuses an occupied group. |
| `spawnNpc(kind, at)`, `moveNpc(ref, at)` | `object.spawnNpc`, `object.moveNpc` | Spawn on vacant ground and use the returned object reference. Start a clear straight leg of up to eight tiles. A later obstruction stops movement. |
| `equip(actor, key)`, `ammo(actor)`, `refill(actor, rounds)` | `player.equip`, `player.ammo`, `player.refill` | Equip a different registered weapon or refill up to 10,000 rounds. Changing equipment keeps the cooldown. |
| `shoot(actor, key, target, aim)` | `player.shoot` | Aim at an owned NPC using a tile vector within 0.65 tiles of its current position. Only a clear, in-range hit spends one round and applies damage. |

Use `done` and `refused` to handle actions. A refused spawn returns null. Other actions return false on refusal. Reads of missing or unauthorized combat references return null. NPCs use object pins. Check **Exists** before reading **Get position** after a delay. A reference grants no access to a different participant, owner object or map. Removing the owner, travelling, changing character or disconnecting retires the session. See the [failure cases](/source/src/ts/tests/server/combat.spec.ts.txt).
