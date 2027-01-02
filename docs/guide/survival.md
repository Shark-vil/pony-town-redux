# Zombie Survival

Defend Night Mart in the ruins of Manehattan. Each party gets a private district on the same server. Use the lobby to compare a [Blueprint graph](#try-the-practice-signs) with its TypeScript implementation.

## Start a local server

Use a disposable database and the [game setup](https://github.com/Shark-vil/pony-town-redux#prerequisites). Stop the running game. Keep the existing town ID and its default mode. Use the root `config.json` with a loopback host for local play. The configuration template already includes the `siege` entry. If you have an older configuration without it, add this object to the `servers` array. Use the same free port in all three fields.

```json
{
  "id": "siege",
  "mode": "survival",
  "name": "Zombie Survival",
  "desc": "Defend Night Mart in Manehattan through seven waves. Match progress resets on return.",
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

The block darkens during each attack. The instrumental track *Nightwatch* loops through **Defend** and the island playlist returns between waves. Pause and volume work during the attack. Previous and Next become available again when the playlist returns. Nearby growls come from the direction of the zombies. **Player sounds** controls hoofsteps, including quieter footsteps from nearby zombies. The audience selector applies to other players. **UI and other sounds** controls weapon draws, melee hits, purchases, construction, blows against boards and the final crack.

## Try the practice signs

Stand near the three lobby signs. The middle one explains the game. Click the **west** sign for **Blueprint practice** or the **east** sign for **SDK practice**. A green target walks one tile. Your private panel offers **Cancel** for three seconds. Stay near the sign for a clear shot. **Target down!** confirms the death event and the lobby controls return. Repeat and cancel to see the target disappear without a hit. Another player occupying the spawn prevents the attempt. The exercise costs no match credits.

With Edit and Bind access, open **Map editor → Inspect**. Click the west sign or choose **Blueprint practice** in **Inspect object**, then choose **View Blueprint**. The board opens a local copy of the running graph. Pan, zoom or select nodes to inspect their connections and values. Use **Download copy** to keep it. Edits to the copy do not change the live sign. The east sign runs TypeScript.

Both signs use [the same registration and SDK implementation](/source/src/ts/modes/survival/server/practice.ts.txt). The builder installs the [west graph](/source/src/ts/modes/survival/server/practiceBlueprint.ts.txt) with `MapLogic.addGraph` and the east behavior with `MapLogic.add`. Both versions check the original target after the delay so a cancelled shot cannot close a new panel. Compare [their shared test](/source/src/ts/tests/server/survival.spec.ts.txt).

[Download the schema 2 binding](/source/practice.json) to inspect it in [Blueprint](./logic.md). Use a test copy with Edit and Bind access for import. The binding contains the graph. The sign's position, five-tile Use range and combat definitions belong to the map. The west example needs clear ground from (11, 15) to (11, 16), a `target` NPC and a `pistol` that defeats it in one hit. For live firing use the installed sign in Play. Studio preview has no live player session or combat definitions.

## Defend Night Mart

1. **Form a party or play solo.** Select another player and choose **Player options → Invite to party**. They accept in **Notifications**. Everyone clicks **Ready**. A pending invitation, a missing teammate or a changed roster prevents an old vote from starting a match. Solo players start immediately.
2. **Prepare.** You have 40 seconds before waves one and seven and 30 seconds before each other wave. Each player starts with 100 HP, a pistol, 12 rounds, a bat and 40 credits. Use the crate or **Open supplies** beside it. Eight rounds cost 10 credits. A [barricade](#cover-the-four-doors) costs 20 credits.
3. **Aim.** During **Defend**, click or tap an enemy or aim at any open point. The server follows the direction up to the weapon's range or a wall. A miss costs ammunition. **Fire** and **Swing** aim at the closest visible enemy in range. Use **Draw** to switch between your firearm and melee weapon. Switching preserves ammunition and cooldown. Tab and Enter operate the panel. Escape releases focus.
4. **Survive.** A zombie bite costs 20 HP, a runner bite 12 and a brute bite 28. At zero HP your pony falls and stays down until the next break. Fallen zombies disappear after four seconds. Each of the first three deaths per wave costs every player up to five credits. No balance drops below zero.
5. **Regroup.** Survivors recover up to 25 HP, capped at 100. Spectators return on clear ground with 100 HP. Take 40 extra credits and eight extra rounds into each new preparation, or 16 rounds before the last wave. Gear and surviving defenses carry over. If you're out of ammo, **Draw bat** or **Draw axe** is free.
6. **Return.** Clear wave seven to win. A wipe or an expired defense timer ends the run in defeat. After five seconds the party returns to the lobby unready. Leaving the server gives up your seat. Credits, weapons, defenses and the private arena expire with the match.

### Cover the four doors

During **Prepare**, choose **Open supplies → Buy barricade kit · 20**. Follow the blue markers to an entrance. Stand within three tiles and leave the doorway clear. Click or tap **Install west barricade** at the west entrance, or use the matching button at another entrance. A red preview explains why the door is blocked. You keep the kit until installation, even across waves. You can carry one kit at a time.

To stay at the crate, choose **Build from crate…** or **Use kit from crate**, pick a door and confirm **Build**. The crate uses a carried kit first. Without a kit, it charges 20 credits only after both sections are clear.

Stay in the store or on the three-tile strip of pavement around it. The [perimeter](/source/src/ts/modes/survival/shared/district.ts.txt) stops walkers and flyers. Shots and zombies can cross it. The roof of each station conceals arrivals until they walk out. Follow the [streets](/source/src/ts/modes/survival/server/routes.ts.txt) from the northwest arch to the west door, northeast to north, southeast to east and southwest along the tram tracks to south.

Barricades also block bullets. Leave a firing lane open and cover it from the central aisle. An ordinary [wall](/source/src/ts/modes/survival/server/defenses.ts.txt) withstands three strikes and a barricade five. Inside the shop, a blocked zombie resumes [route finding](/source/src/ts/modes/survival/server/path.ts.txt) for up to 24 expansions per tick.

| Wave | Preparation | Solo | Two players | Four players | Threat |
| --- | --- | --- | --- | --- | --- |
| 1 | 40 s | 4 | 5 | 7 | Zombies with 40 HP approach from west and east |
| 2 | 30 s | 6 | 9 | 12 | All four doors come under attack |
| 3 | 30 s | 9 | 14 | 20 | Runners with 30 HP move at 2.85 tiles per second |
| 4 | 30 s | 12 | 20 | 28 | Less time between arrivals |
| 5 | 30 s | 15 | 25 | 36 | Brutes with 80 HP join the attack |
| 6 | 30 s | 21 | 36 | 52 | Twice as many runners per group of five |
| 7 | 40 s | 29 | 51 | 73 | All four approaches at the fastest pace |

The [wave plan](/source/src/ts/modes/survival/server/rules.ts.txt) counts players still in the match at the start of each attack. Larger groups face more enemies with shorter intervals, down to 200 ms. At most 32 enemies are active at once. The [round controller](/source/src/ts/modes/survival/server/run.ts.txt) allows at least 90 seconds to clear the wave and extends the timer to account for reinforcements crossing the district.

| Weapon | Available | Damage | Range in tiles | Cooldown | Targets |
| --- | --- | --- | --- | --- | --- |
| Pistol | Start | 20 | 8 | 480 ms | First on the line |
| Bat | Start | 25 | 1.75 | 520 ms | Nearest in the swing |
| Rifle | Wave 2, 40 credits, adds 4 rounds | 40 | 11 | 580 ms | First on the line |
| Fire axe | 30 credits | 45 | 2 | 760 ms | Up to three in the swing |
| Piercer | Wave 3, 60 credits, adds 4 rounds | 65 | 14 | 820 ms | Up to three on the line |

As a unicorn, move the cursor to steer your floating weapon, even behind you. On a touchscreen, tap to aim and attack. Nearby players see your weapon turn. Other ponies hold a horizontal mouth grip, swing the bat or axe with their head and carry long guns on a saddle. In standard Town the main map offers **Settings → Admin · Armory** to admins and owners. Choose a standard weapon, click open ground to test it and choose **Holster** to remove it. This preview has no damage targets. Changing character, leaving the map or switching to player view ends the preview.

## Add a weapon to a mode

Start with the [standard catalogue](/source/src/ts/common/weapons.ts.txt). A map chooses which entries to register and issue. Survival extends it in [shared/weapons.ts](/source/src/ts/modes/survival/shared/weapons.ts.txt). For example, a short melee attack can use the existing bat pose.

```ts
import { standardWeapons, Weapon } from '../../../common/weapons';

export const weapons = {
	...standardWeapons,
	club: { damage: 30, range: 1.5, cooldownMs: 650, rounds: 0, melee: true, hits: 2 },
} satisfies Record<string, Weapon>;
```

1. Install the catalogue in the map's [combat definitions](/source/src/ts/modes/survival/server/rules.ts.txt). Choose starting items or a purchase rule in the server controller. Keep prices and button labels consistent with the server.
2. Register `weaponMessages(mode)` in the [channel contract](/source/src/ts/modes/survival/shared/messages.ts.txt). Use [shareWeapons and reportAttack](/source/src/ts/server/weapons.ts.txt) for nearby equipment and attack events. Call `Combat.attack` with the actor's current handle, equipped key, aim point and eligible NPC handles. Validate the map, phase and eligibility on the server. Keep each equipment snapshot to eight weapon groups or fewer and within the channel's 1,024-byte limit.
3. Map the same key in the [client view](/source/src/ts/modes/survival/client/index.ts.txt). Use `club: standardViews.bat` to reuse the art, or add a new left-facing palette sprite in `assets-source/sprites-palette` and run `npm run build-sprites`. The [poses](/source/src/ts/client/weapons/equipment.ts.txt) support melee, pistol and rifle shapes. Set `bore` to the muzzle row measured in pixels from the top of a firearm sprite. The [effects](/source/src/ts/client/weapons/effects.ts.txt) and [sound cues](/source/src/ts/client/weapons/sound.ts.txt) live only for that map session.

Rebuild the client and servers together. Version 3 of `survival:fire` replies directly to the shooter. Nearby teammates receive `survival:shot` v3. Both include the endpoint and a bounded list of confirmed impacts, including lethal hits. Equipment v3 pairs each player ID with a bearing at the same index in `angles`. The `aim` command sends a turn in 256 steps clockwise from the right. It only changes the pose. Server-confirmed shots determine the tracer. The wave snapshot uses version 3 for up to 32 targets. The personal kit uses version 5 for door previews, a prepaid kit and the closest entrance. Nearby players receive `survival:built` v1 on installation and `survival:strike` v2 distinguishes broken boards from ordinary hits. Reload stale clients.

## Register combat on a map

Call `mapLogic(world, map).registerCombat(definitions)` once per live map. The trusted builder defines the catalogue. Both SDK behaviors and typed schema 2 nodes use [one implementation](/source/src/ts/server/combat.ts.txt) and the [same collision sweep](/source/src/ts/common/trace.ts.txt). See the [node reference](./sdk-and-blueprint.md#node-reference) for exact pin names. All new operations and the death event use version 1.

| Definition | Limits |
| --- | --- |
| `health` | Starting and respawn health from 1 to 10,000 |
| `spawns` | Named groups of 1–128 in-map tile vectors. Each attempt picks the first vacant, walkable point. |
| `npcs` | Name, pony appearance, health and speed from 0.1 to 6 tiles per second. Set `swims: true` to allow movement through water at half speed. Spawning still requires dry ground. |
| `weapons` | Damage from 1 to 10,000, range above zero through 32 tiles and cooldown from 100 to 60,000 ms. Firearms take 1 to 10,000 rounds. Melee uses zero rounds. Directional attacks accept one to three hits. |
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
| `shoot(actor, key, target, aim)` | `player.shoot` | Use an equipped firearm and aim at an owned NPC using a tile vector within 0.65 tiles of its current position. Only a clear, in-range hit spends one round and applies damage. |

Use `done` and `refused` to handle actions. A refused spawn returns null. Other actions return false on refusal. Reads of missing or unauthorized combat references return null. NPCs use object pins. Check **Exists** before reading **Get position** after a delay. A reference grants no access to a different participant, owner object or map. Removing the owner, travelling, changing character or disconnecting retires the session. See the [failure cases](/source/src/ts/tests/server/combat.spec.ts.txt).
