# FW07 disposable range and cart trial

This trial asks whether a fixed-step, kinematic model can handle a practice target and a two-seat cart. It runs only in the [server test fixture](../../src/ts/tests/server/fixtures/range.ts). It leaves production movement and the 100 ms server interval in place. The trial uses an isolated map, mock sessions and generated terrain from the regular build inputs.

## Reproduce

Use the repository's installed dependencies and generated sources. From the repository root, run the following in PowerShell. Use the local disposable configuration if this checkout needs a config override.

```powershell
$env:TS_NODE_FILES = 'true'
node node_modules/mocha/bin/mocha -r ts-node/register src/ts/tests/server/range.spec.ts src/ts/tests/server/move.spec.ts --exit
```

## Results

The 13 range tests and 27 existing move tests passed on Node.js 24.22.1 at base `ff8e499d` with the trial files.

| Check | Observed |
| --- | --- |
| Melee and ranged eligibility | Melee applies 20 damage to the practice target within one tile. It rejects invalid aim, wrong equipment, active cooldown and a different map object with the same ID. Ranged fire consumes a cartridge and an empty magazine blocks subsequent shots. |
| Line of sight and projectile sweep | A one-pixel wall at x = 7 blocks both attacks. A projectile travels from x = 5 to x = 11 in one 20 ms substep, beyond both the wall and target. Removing the wall produces the hit at x = 10. An in-flight shot expires when its shooter travels out of the range. |
| Existing pony movement | The existing collision helper stops ground motion at the wall and slides along it on a diagonal. Flight crosses the wall but cannot land on it. The loaded water terrain halves ground speed and the flying pony keeps full speed. |
| Delayed input and position correction | The existing movement handler accepts encoded input delivered 150 ms late and issues a position correction when a later packet would place the pony on the wall. It ignores another packet while correction is pending. The fixture clears that flag to simulate the client's acknowledgement. A 15.7 s lagged packet then trips the configured lag kick. |
| Catch-up | Two 10 ms contributions give one 20 ms step. A subsequent 4 s stall yields five 20 ms steps and leaves no deferred burst. The fixture advances its cooldown clock only as simulation steps run. |
| Cart motion and boarding | The first of two same-turn seat claims wins. Passenger and stale driver inputs leave steering unchanged. A passenger view identifies both occupants and the two players inherit the cart position with fixed seat offsets. A swept rectangular footprint stops at water and a thin off-center obstacle while the centerline remains clear. |
| Cart lifecycle | Dismount checks terrain and the engine collision map at two exits. Both blocked exits preserve the seat. The active driver has two private cargo slots. Travel clears the affected seat and retains cargo on the range cart. Driver departure stops the cart, clears steering sequence state and allows a replacement while the passenger stays seated. |

## Limits and decision

The fixture models one straight cart lane and one stationary target on a single map. Combat uses local rectangular shapes. Stored cargo survives crew changes in memory. Travel and disconnect use fixture lifecycle methods. Both mock observers read from the same server state. These checks establish local authority and lifecycle behavior. Live recipient delivery, browser prediction and interpolation, acknowledgement handling on the browser, and production disconnect and travel paths require additional checks. The lag and catch-up inputs are scripted.

A matched workload still needs tick and delivery percentiles, missed deadlines, CPU, memory, bandwidth, and corrections under delay and jitter, with both clients observing boarding, blocked shots and driver disconnect. This trial provides no measured basis for changing the interval or evaluating a rigid-body library.

## Two Play clients on 30 December

Used an isolated production build `RaNKjHY6Ea` (stamp 2605733544) of the trial on `ff8e499d` plus the network changes. The temporary registration added a two-player control panel, authenticated requests, private ammo and cargo, a shared status view and a seat guard for movement. It used the [test range](../../src/ts/tests/server/fixtures/range.ts) with a 20 ms substep, five steps maximum. No registration, panel, guard or game data from this install ships with the two default choices. Both players used the normal Play button on separate Edge origins with BrowserMCP. Both logged into `range` with disposable accounts from the restored database `rdx_range`, using `--local`. A was an owner, B an ordinary player.

1. Join trial at (4, 6). A moved to the firing mark (5, 3.5). A sight shot and projectile 670 ms apart left the target at (10.25, 3.5) on 100 HP. Both panels counted two blocks at the one-pixel fence at x = 7. A had one round left. Clear wall and fire again. Both saw 80 HP and one hit. A saw zero rounds and the next shot failed.
2. Move A to (4, 7.5) by the cart at (3, 7). Both claimed seat zero in the same arbitration window. Two claims produced one driver, A. B boarded seat one, dismounted and boarded again. B's steering and storage requests failed. A stowed one crate. A received `cargo: 1`, B received the unavailable sentinel `-1`. Both saw the same occupants and the eastbound cart at x = 5.24 with speed 4, stopped at 5.25.
3. Drive west and reload A during motion. B received x = 4.87, velocity −2.4 then 4.58, −3.2 then 4.58, 0 with no driver and passenger 2 after 107 ms. After 1.1 s the cart had stayed there. B dismounted and A rejoined without a seat.

The 18 browser click-to-status samples were 2–6 ms on loopback. Before reversing, the two observed channels had received/sent 10,605/739 and 10,091/507 bytes (26 and 24 received mode frames). These are short UI observations. Use the controlled runs below for timing comparisons.

## Controlled workload

Windows 10 Pro 19045, i5-12600K, Node 24.22.1, isolated MongoDB, two authenticated socket clients. Trial order was zero, fixed, jitter, jitter, fixed, zero. The harness split send and receive into FIFO queues per connection. For jitter, update the unsigned 32-bit seed 52 by `Math.imul(seed, 1664525) + 1013904223` for each scheduled frame. Schedule at the later of the last due time and now plus `45 + seed % 71` ms. The fixed profile adds 80 ms each way. Earlier attempts with unordered delivery and a fixed close timeout failed in the harness. The recorded series preserved order, matched session and sequence, waited for closure and checked for outstanding calls.

Every trial made 17 control requests, recorded 112 callbacks, matched all 222–224 snapshots and observed the block, seat race, passenger and stopped cart after driver disconnect. The two 20 s runs per profile gave these ranges of per-run p95 values.

| Measurement | Loopback | Fixed | Jitter |
| --- | ---: | ---: | ---: |
| Snapshot delivery (ms) | 3 | 93–94 | 124 |
| Control round trip (ms) | 4.55–5.66 | 186.16–186.17 | 232.08–247.63 |
| Predicted x vs current authority (tiles) | 0.069–0.071 | 0.306–0.320 | 0.386–0.388 |
| Remote interpolation error in x (tiles) | 0.037–0.039 | 0.363–0.368 | 0.415–0.424 |
| Residuals above 0.1 tile per run | 0 | 0 | 25–29 |

The headless model reconciled on the server's position and mode snapshots. It interpolated remote positions with a 200 ms display delay. Samples bracketed the desired time in 79–81% of cases. With the same timed inputs, the cart stopped at x = 3.01 for loopback and fixed delay and 2.61 for jitter. The traces distinguish 2–3 actual walking corrections from 218–220 deliberate seat and mark updates. Across six runs p95 callback duration was 0.567–0.717 ms, p95 start delay 8.59–8.80 ms, missed deadlines zero, game CPU 234–391 ms and p95 RSS 176–178 MiB. The tick windows received 560–903 B and sent 38,818–41,311 B each. The local replay below uses a new series with separated seats.

Keep the server interval and default movement. The straight lane needs a swept footprint and controlled seats. No tested case needed a rigid body. The visible trial used server snapshots. The prediction and interpolation figures describe a headless model under ordered delay. There is no packet-loss, wide-area or rendered interpolation measurement. The fixture still owns travel checks and the browser exercise covered a disconnect.

## Moving obstacle and map transfer

The later fixture adds a short rail at x = 8, relative motion for crate contact, a quarter-tile target displacement per hit, a maximum of eight registered participants, equipment changes and an identity check for each player. The disposable Play adapter admitted two at once. It copied the test rules unchanged into the temporary mode. Server marks and map switches used the existing correction and travel paths. Public signs represented crate and target. A confirmed hit moved the target marker and sent the normal placement sound to ready observers. There is no combat handler in town.

1. In production `mF1wVPe6vn` (1044691852) on the two earlier origins, A joined with three cartridges. B was beyond the two-tile join radius at the previous dismount. After walking north B joined too. A's sight shot at the wall left 100 HP, one block, two rounds for A and three for B. Clear wall. A's distant push failed. B went to the north mark and pushed. Both saw the crate move from y = 2 through 2.8 to 3.125. A's projectile brought the block count to two.
2. B pushed from the south. The next projectile moved the target center from x = 10.25 to 10.5 and left 80 HP. Another shot failed at zero ammo. B went to the melee mark. The first strike gave both 60 HP and x = 10.75. A second strike after 90 ms failed. A separate [substep test](../../src/ts/tests/server/range.spec.ts) starts the crate short of the ray. It enters the ray during the 20 ms step and blocks the shot.
3. A won the two-claim race. B rode, received neither cargo nor steering access and left for the depot. B's private and shared views disappeared. A saw the empty seat and kept one crate. Returning to the range required joining again. A left at x = 4.58, speed −3.20. At the 140 ms observation B had speed zero and no driver. A rejoined, claimed the wheel, saw the crate and drove west. Reloading A stopped the cart at 3.91. B could dismount. A rejoined with an empty seat. A fresh trial participant starts with three rounds on this disposable map.
4. In the first layout the riders nearly hid each other. Put them at ±0.375 tile from center within the original swept footprint. Rebuilt as `jbe5vxffB_` (113558141). B claimed first and won, A became passenger, A's stow failed and B had one crate. Both screenshots showed two distinct heads above the cart. Both saw a blocked projectile and the cart stop at 5.25. B's depot transfer stopped it at 4.58. B reclaimed the wheel and cargo, drove west and reloaded. A saw speed zero at 3.91 after 205 ms and again another 1.21 s later, then dismounted. B rejoined without a seat. On each build the owner temporarily selected daylight and restored the observed in-game time. The browsers logged status failures and service worker registration aborts across server restarts. No range errors appeared in either console or server log.

Before the stale seat fix a focused test read occupant 14 between a character change and the next substep. After checking identity on view, the old character, the replacement and the observer immediately lose that seat record. Equipment changes preserve ammunition and cooldown. Invalid positions, repeated entry and ineligible movement states fail. Seventeen range and 27 movement tests passed. The two separate Play adapter tests also passed. Compiled architecture checked 494 modules. The separate map, interface, station controls and correction hooks remain outside the release.

## Matched replay with separated seats

Retested `jbe5vxffB_` with the same 20 s input script and delay profiles. The driver now sits 0.375 tile to the right of the cart center. Subtract that offset when applying native position corrections to the predicted cart and when comparing it to the authoritative driver. The remote interpolation comparison uses pony coordinates at both ends. The driver steers east or west on two-second boundaries and disconnects during motion. Each run issued 17 controls. The measured client sequence took 17.24–18.63 s. Tick recordings used 12 s after 4.5 s warm-up.

| Profile | Tick p50 / p95 / p99, ms | Delivery p50 / p95 / p99, ms | Control p95, ms | CPU, ms | RSS p95, MiB | Received / sent, B | Walking corrections |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Loopback 1 | 0.424 / 0.817 / 0.957 | 2 / 3 / 3 | 19.42 | 376 | 175.7 | 560 / 46,566 | 3 |
| Fixed 1 | 0.443 / 0.795 / 0.891 | 92 / 93 / 93 | 186.47 | 219 | 178.7 | 885 / 43,780 | 2 |
| Jitter 1 | 0.448 / 0.749 / 0.850 | 108 / 124 / 124 | 231.96 | 328 | 175.4 | 888 / 44,318 | 2 |
| Jitter 2 | 0.610 / 0.842 / 0.953 | 108 / 124 / 124 | 248.52 | 312 | 173.6 | 884 / 43,780 | 2 |
| Fixed 2 | 0.355 / 0.697 / 0.777 | 93 / 93 / 97 | 187.59 | 266 | 174.6 | 885 / 43,780 | 2 |
| Loopback 2 | 0.409 / 0.759 / 0.887 | 2 / 3 / 13 | 5.36 | 327 | 176.1 | 560 / 46,566 | 3 |

The six trials matched all 1,338 snapshots and recorded 673 callbacks with no missed deadlines or overruns. Start delay p95 was 8.60–8.79 ms. Each trial included 218–220 intentional corrections to seat or station positions. Driver prediction error p95 was 0.071 tile on loopback, 0.310–0.313 with fixed delay and 0.390–0.397 with jitter. The corresponding remote interpolation error was 0.036–0.043, 0.362–0.364 and 0.424–0.427 with 79–81% coverage. Only jitter exceeded the 0.1-tile reconciliation threshold, 18 and 17 times. Each observer saw a blocked shot, one driver, a passenger and a stopped cart on disconnect. Both client views closed once. No outstanding requests, clients or server handlers awaiting a response remained.

For local replay on this test machine, use the disposable database `rdx_costs` on loopback port 27843 and set `NODE_PATH` to `C:/rdxlab/rangetest/node_modules`. Run `node cart-side-run.cjs range-suite replay-side 20` followed by `node cart-side-summary.cjs replay-side` from `C:/rdxlab/costs`. Use a fresh output name. The timing harness and disposable accounts are outside the game source. These data support keeping the current movement and server interval. The constrained sweep handled the tested cases without rigid bodies.
