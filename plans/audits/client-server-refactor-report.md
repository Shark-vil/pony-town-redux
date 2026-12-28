# Client and server refactor

[Plan](../client-server.md#implementation-checkpoints) · [Status](../README.md#client-and-server-architecture)

## Executive summary

IN_PROGRESS. The baseline is `dev` at `7d7ced4`. Browser classes and sprite data reach the server. The shared layer imports rendering code, Angular types and server state. The goal is to keep the current build, release and multiplayer behavior while removing those dependencies. ARCH04, database migration and performance optimization remain separate.

## Milestone history and commit record

| Work | Status | Acceptance | Audit | Commit |
| --- | --- | --- | --- | --- |
| ARCH01 | COMPLETED | Source and emitted graphs, CI, positive and negative fixtures | APPROVED | `e8fa2d8` |
| ARCH02.1 | COMPLETED | Shared text and character processing, equivalent validation | APPROVED | Recorded in the next update |
| ARCH02.2 | PENDING | Map, movement, collision and prediction parity | Pending | Pending |
| ARCH02.3 | PENDING | Server starts without graphics or the full pixel sheet | Pending | Pending |
| ARCH03.1 | PENDING | Shared socket contracts, unchanged packets and server authority | Pending | Pending |
| ARCH03.2 | PENDING | Network, persistence, gameplay and mismatch recovery | Pending | Pending |
| Closure | PENDING | No exceptions, complete regression checks and cumulative audit | Pending | Pending |

## Dependency analysis

The provisional scan in the plan counted local application imports. The first full scan also classifies seven imports of generated sprites as browser dependencies and one erased Angular HTTP type import. Each pair counts once per graph. Emitted imports are a subset of the TypeScript pairs at baseline. The application entry point for game, login and admin is `server/server.ts`. Reachability counts the distinct files under `client/`, `components/` and `graphics/` from that entry across all modes. Graphs describe possible loads, including conditional paths.

| Revision | Direct source | Direct emitted | Browser files reachable from server, source / emitted |
| --- | ---: | ---: | ---: |
| `7d7ced4` | 63 | 53 | 65 / 34 |
| ARCH01 | 62 | 53 | 64 / 34 |
| ARCH02.1 | 49 | 41 | 68 / 35 |

### Entry points at ARCH01

Run `node tools/check-architecture.cjs --map` for the complete adjacency lists, reachable files, cycle paths and the route from each applicable entry to every exception. Counts include the entry itself. The checker treats the shared hash as portable, the changelog as server data and sprite metadata as browser data. The fixtures and build tools may exercise both applications. Application code cannot import those tools or tests.

| Entry under src/ts | Source files | Emitted files |
| --- | ---: | ---: |
| server/server.ts | 220 | 186 |
| bootstrap.ts and bootstrap-es.ts, each | 206 | 205 |
| bootstrap-admin.ts | 244 | 242 |
| bootstrap-tools.ts | 222 | 220 |
| tools/create-sprites.ts | 114 | 18 |
| tools/perf-simulation.ts | 167 | 130 |
| tools/perf-workload.ts | 108 | 14 |

At ARCH01 the temporary list assigns 16 edges to ARCH02.1, 22 to ARCH02.2, 14 to ARCH02.3 and 10 to ARCH03.1. A type-only exception cannot cover a new runtime dependency. New and stale entries fail the check.

## Testing and compatibility evidence

Use Node.js 24.22.1 and TypeScript 3.5.3 on Windows. Run commands from the repository root with `PONY_DEV_CONFIG` set to an ignored disposable loopback configuration. The standard checks are `npm run build`, `node node_modules/typescript/bin/tsc --noEmit`, `npm test` and `npm run lint`. Test totals refer to the compiled Mocha suite.

- Baseline `7d7ced4` passed all four checks with 3,124 passing and 25 pending. Existing Sass deprecation warnings appeared during the build.

## Implementation and independent review

### ARCH01

Moved `ToolsMapInfo` and `ToolsMapOtherInfo` to [common interfaces](../../src/ts/common/interfaces.ts). The emitted modules for the interfaces, tools map and API route matched the baseline byte for byte. Added a TypeScript [dependency checker](../../tools/check-architecture.cjs) and a CI step after sprite generation.

All standard checks passed with 3,124 passing and 25 pending. `npm run check-architecture` passed six tests, including an indirect re-export and decorator metadata, and accounted for 62 temporary exceptions. `node tools/check-architecture.cjs --map` reported 414 modules and 286 source and 84 emitted cycle paths. Paths are depth-first back edges, not a count of all possible cycles.

The first audit returned CHANGES_REQUIRED. It reproduced missing edges for Node `module.require` and for `fs-extra` and `canvas`. The checker now handles direct and bracketed loads, rejects computed targets, and treats unclassified packages as server only. A new regression covers both browser and shared modules. Repeating the architecture command and map export passed. The auditor reproduced the new failures with the original inputs and approved the implementation.

### ARCH02.1

[Text filters](../../src/ts/common/text.ts), [emoji aliases](../../src/ts/common/emoji.ts) and [capability and tag checks](../../src/ts/common/characterRules.ts) now serve both sides. Chat, account and character APIs still validate requests. Moved HTML, icons and DOM transforms to the client and HTTP error conversion to Angular services. The added browser files in the graph are the newly split tags, transforms, HTTP and admin formatting modules, reachable through the existing socket handlers. Only the source graph reaches the transform and admin formatting modules. The emitted graph gained tags and HTTP and lost HTML utilities. Three remaining client pony utility edges concern animation constants and sprite tables. They follow the map and asset work.

- Before moving the code, the four new character rules cases passed against the original functions. A first type check caught a relative error import in the new HTTP helper. Correcting it restored the focused run. With `TS_NODE_FILES=true`, run `node node_modules/mocha/bin/mocha -r ts-node/register src/ts/tests/{common/characterRules,client/clientUtils,client/emoji,server/characterUtils,server/chat,server/api/pony,server/api/account}.spec.ts --exit -R dot` with the paths expanded. All 375 passed. Adding `client/inputManager` and `client/htmlUtils` to the same command gave 393 passing. The standard checks passed with 3,128 passing and 25 pending. All six architecture fixtures passed.
- A local comparison against the original compiled functions covered all 1,114,112 code points, blocks of 32 code points for both cleaners and name validation, 99 emoji records and their aliases, capability types 0–63 and tag permissions. No values differed.
- BrowserMCP used the combined production server on loopback, a disposable MongoDB 8 container and a synthetic account. At 1389 × 666 CSS pixels, the character saved before the move rejoined. On both builds a Cyrillic message with a full-width A and the apple and slight smile aliases showed ASCII A and two emoji images of width 16 and 20. The admin Events page loaded, with no console errors there. `node src/scripts/tools/perf-workload.js http://localhost:18092/ <private-fixture-file> motion 2 5 52` admitted both test clients with 40 and 38 remote moves in two runs, no duplicate or out-of-order probes and no unexpected disconnects. Both the original bundle and the first refactored bundle reported a service worker startup timeout. Worker activation is unverified.
- An initial independent approval noted an optional improvement. The touch input module reached 78 runtime modules through the HTML helpers. Moving `setTransform` into [its own browser module](../../src/ts/client/transform.ts) reduced that count to two. A Node VM check covered standard and WebKit properties and a missing element. All checks and the chat smoke test were repeated for the revised implementation. The auditor repeated the focused tests, comparison and CSS checks and approved the revision.

## Documentation and limitations

The plan and index describe the current scope. ARCH01 updated the [contributor guide](../../AGENTS.md). The [developer changelog](../../DEVCHANGELOG.md) covers both milestones. The internal move has no player-facing release note. The existing MODLOG covers furniture and island editing. Production deployment, real accounts and private player data are excluded. Browser, persistence, multiplayer and final cumulative verification are pending.
