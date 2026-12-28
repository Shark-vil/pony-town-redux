# Local tick and multiplayer baseline

[Reproduction commands](../client-server.md#run-the-local-baseline) · [Plan](../README.md#client-and-server-architecture)

Runs used the game logic from `61bca84` with the local recorder and workload driver. Node.js 24.22.1 ran a combined production login, admin and game process on Windows on a Core i5-12600K with 10 cores and 16 logical processors. MongoDB 8 ran in a separate Docker container and volume. Client processes used the same workstation, seed 52 and a 640 × 360 pixel camera. No production accounts or records were used.

## Live sockets

Each row summarizes three runs. The recorder used a 100 ms tick budget, a 5.5–6 s warm-up and a 6.5 s recording window. The driver ran each scenario for 13 s after admission. Values are ranges of per-run percentiles. The client count denotes simultaneous target connections, so the reconnect scenario made four admissions per run. The queue peaked at one in the reconnect captures.

| Scenario | Clients | Callback p95 (ms) | Start delay p95 (ms) | Chat delivery p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Empty | 0 | 0.388–0.522 | 8.550–8.577 | No probe |
| Stationary | 2 | 0.526–0.833 | 8.538–9.217 | 109.940–110.123 |
| Moving near spawn | 2 | 0.575–0.667 | 8.562–8.703 | 78.952–109.996 |
| Moving at spawn and harbor | 2 | 0.557–0.660 | 8.576–8.734 | No remote receipt |
| Disconnect and rejoin | 2 | 0.554–0.796 | 8.556–8.659 | 110.245–110.514 |
| Two party islands | 4 | 0.810–0.896 | 8.608–8.635 | No remote receipt during travel |
| Moving, section timing disabled | 2 | 0.479–0.657 | 8.542–8.865 | 94.606–109.642 |
| Moving, recorder disabled | 2 | — | — | 109.766–110.006 |

All recorded live runs had 62 tick samples, zero missed deadlines and zero callbacks above budget. Each nearby movement run observed 100 updates from the other player. The separated clients received zero remote movement updates and zero remote local-chat probes. Recorded server payload totals were 5,940–10,886 sent bytes for nearby motion and 1,937–6,040 for spread motion. Island runs observed 24–27 matching tile updates, 20–22 completed map transfers and zero tile deltas crossing between parties. The fixture driver reported no failed admissions in the completed runs.

The final island smoke check also counted edits per party. It observed three and six matching tile deltas respectively, eight trips and zero crossovers. The check covers live deltas. A full comparison of initial tile snapshots remains outside this run.

Across the recorded live windows, process RSS samples spanned 190–283 MiB, heap used 73–120 MiB and external memory 57–63 MiB. Process CPU totals were 16–344 ms per window. The longest observed GC entry was 22.95 ms, and event-loop delay p95 was 15.84–16.10 ms. These are process-wide readings, including login and admin work.

With two Chrome sessions on the local Test server, the recording captured 168 ticks and a 0.481 ms callback p95 with two connected clients. One client walked while the BrowserMCP recipient saw the resulting world and received the other client's unique public line once. The compiled workload exercises the game join and socket protocol. Its latency is application send to receipt on the same workstation.

## Simulation and interpretation

Three flat-map runs per layout with 128 moving entities reported callback p95 of 0.202–0.280 ms clustered and 0.200–0.240 ms spread. The simulation measures in-process world updates. Start delay was substantially larger than callback work in the live captures, and the short recording and control ranges overlap. The baseline gives reproducible scenarios and a comparison point for the architecture changes. Capacity, retained-memory trends and tuning priorities for PERF03 and PERF04 require longer, representative workloads.
