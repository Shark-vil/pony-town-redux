# DB01 · Migrate persistence from MongoDB to PostgreSQL

[Plan and status](README.md#next-work-in-order) · [Contributor guide](../AGENTS.md) · [Documentation standard](../SPEC_DOCS.md)

## Implementation prompt

Act as the lead TypeScript engineer and PostgreSQL architect for Pony Town Redux. Deliver a working PostgreSQL server, a repeatable importer for existing MongoDB installations, and a verified recovery procedure. A fresh install must run without MongoDB. Existing players must retain their identities, credentials, characters, saves, relationships and permissions. Preserve gameplay, moderation, administration, operator tools and existing clients.

Work from the repository root on Node.js 24. Read the applicable contributor instructions, [setup](../README.md#prerequisites), [database configuration](../README.md#setting-up-database), [local manager](../README.md#manage-a-local-test-server) and [multi-process setup](../README.md#starting-as-multiple-processes). Check `git status --short` and protect unrelated changes. Recheck the baseline below against the current branch. Keep the refactor within persistence and affected callers. Do not implement unrelated backlog items.

Use disposable databases, synthetic records and private test configuration. Never write to the original MongoDB installation, reuse its volume for PostgreSQL, or publish secrets, session payloads, logs or player records. This task authorizes implementation and rehearsal only. Obtain explicit authorization for commits, pushes, deployment or live cutover. When commits are authorized, make focused commits after verified stages.

## Execution and independent review

Maintain a persistent implementation checklist and evidence log. Spawn a separate PostgreSQL architect and QA auditor for the five gates below. The auditor works read-only against the code, inspects the original and changed paths independently, runs checks on isolated data and examines actual results. The lead implements fixes.

| Gate | Evidence required for review |
| --- | --- |
| 1. Baseline | Inventory, behavior tests, source fixtures and MongoDB measurements before replacing any code |
| 2. Design | Field mapping, schema, constraints, query plans to test, transaction boundaries, cutover and recovery design before implementation |
| 3. Implementation | Versioned SQL migrations, typed callers, concurrency and failure handling, PostgreSQL runtime and infrastructure |
| 4. Rehearsal | Import, reconciliation, restart, restore, regression, browser and performance results independently reproduced for critical paths |
| 5. Readiness | Final diff, operator instructions, remaining risks, audit resolutions and draft migration report |

Record the auditor's verdict at each gate. For each finding give severity, file and symbol, reproduction or evidence, impact, recommended fix and retest result. Resolve critical and high findings and repeat review before advancing. If the auditor becomes unavailable, try to restore independent review and record any gap. Continue independent work where possible. A missing review leaves the gate open. Carry the task through verification and the final report.

## 1. Establish the source contract

At `e4fa61c` on `dev`, [db.ts](../src/ts/server/db.ts) exports nine Mongoose models. The session store and a raw collection also need inspection. Trace each reader, writer, background job, cache, CLI command and test double through its callers. Inspect actual collection names, indexes, projections, virtuals, hooks, defaults, upserts, atomic updates and expiry behavior on an isolated instance. Check raw driver calls and aggregation outside the models. Record request frequency and which process owns each write.

Produce a field-level mapping before writing SQL. For each source path record its target, type, nullability, default, conversion, key, ownership, deletion behavior and reconciliation check. Account for absent fields, explicit nulls, empty arrays, array order, numeric precision, date units, enums, flags and unknown legacy fields. Use these contracts as the minimum scope.

| Source and callers | Behavior to preserve and test |
| --- | --- |
| `Account`, `Auth` · [normalizeLoginName](../src/ts/server/passwordAuth.ts), [saveRegistration](../src/ts/server/accountUtils.ts), [auth routes](../src/ts/server/routes/auth.ts) | Preserve normalized Latin and Cyrillic logins separately from display names, optional login uniqueness, hidden password hashes, provider and openId uniqueness, disabled and banned identities. Replace MongoDB duplicate-key handling by constraint. Race password and OAuth registrations on an empty installation. Only one eligible account gets local owner. Check proxy, loopback, opt-out and role revocation. Import must never trigger registration. |
| `Session`, [MongoStore](../src/ts/server/server.ts), [clearSessions](../src/ts/server/api/admin.ts) | Trace the actual Express store, Passport user ID, cookie secret, string session IDs, expiry, renewal, logout and admin revocation across processes. Test multiple sessions for one account and isolation from others. Preserve valid sessions and expiry through cutover. Never revive expired sessions. |
| `passwordFailures` · [lockSeconds](../src/ts/server/passwordProtection.ts), [sign-in plan](password-sign-in-and-cookies.md) | This raw collection bypasses Mongoose models. Preserve keyed IP digests, rolling timestamps and active locks. Across two login processes, three credential failures across nicknames within 15 minutes lock password sign-in for five minutes. Further attempts must not extend it. Exclude CAPTCHA and service errors. Check expiry at request time and clean up stale rows separately. |
| `Character` · [pony API](../src/ts/server/api/pony.ts), [updateCharacterState](../src/ts/server/db.ts) | Preserve owner-scoped operations, limits, counts, last character, linked site, encoded `info` and state keyed by server name. Concurrent saves for different servers must survive. Verify customization with [A01](audits/A01-character-saves.md) before changing storage. |
| Account map fields · [commands](../src/ts/server/commands.ts), [house restoration](../src/ts/server/world.ts), [manageMapSlot](../src/ts/server/mapSlots.ts) | Run [A02](audits/A02-house-saves.md) first. Keep `savedMap` and `savedIsland` separate from named `houseSlots` and `islandSlots`. Include fields excluded by default projections. Preserve slot order, holes, names, inaccessible saves after supporter downgrade and revision per list. Race first saves and stale confirmations. Only one write at the same revision may succeed. Verify leader checks, cooldown and unchanged layout on invalid input. |
| `FriendRequest`, `HideRequest`, `SupporterInvite` · [FriendsService](../src/ts/server/services/friends.ts), [findFriendIds](../src/ts/server/db.ts), [supporter invites](../src/ts/server/services/supporterInvites.ts) | Pending friend invitations live in memory. A stored friend pair represents accepted friendship in either direction. Test simultaneous reversed inserts. Preserve directional hides, their dates and names, ignores, invite state and limits. |
| `Origin`, `Event`, account history · [mergeAccounts and splitAccounts](../src/ts/server/api/merge.ts), [account removal hook](../src/ts/server/db.ts) | Trace embedded origins separately from origin records. Preserve bans, mute and shadow values, notes, logs, counters, supporter data and merge history. Specify what moves, survives or is deleted for each relation. Check collisions, self-links, optional references and historical IDs before adding cascades. |
| [createLiveEndPoint](../src/ts/server/liveEndPoint.ts), [LiveList](../src/ts/server/services/liveList.ts), [admin API](../src/ts/server/api/admin.ts) | Verify incremental updates, deletion notifications, reassignment and cache refresh. Test more than one page sharing the same `updatedAt`, JavaScript millisecond precision and concurrent commits. Existing chat lookup recognizes 24 lowercase hex digits. Check old and newly created IDs through logs, URLs, CLI, API and sockets. |

Keep externally visible IDs stable. Prefer retaining existing ID strings where callers depend on them. Document deterministic mappings and reverse lookup for any internal replacement. Keep numeric wire IDs, bit layouts and save codecs intact. Test an older record and a new save/load cycle. Preserve undecodable originals. Distinguish database data from files in `store/`, settings, logs and transient world state.

## 2. Design the PostgreSQL schema and workload

Choose a supported PostgreSQL version and TypeScript driver or query library compatible with [package.json](../package.json), the compiler, CommonJS entry points and Docker. Justify the choice against actual queries and migrations. Keep access to parameterized SQL and explicit transactions. Reuse focused data access functions where they fit. Replace leaked Mongoose documents, query types, projection strings and error codes at their callers. Avoid a generic MongoDB emulation layer.

Model ownership and relationships with primary, foreign and composite keys, uniqueness, nullability, checks and explicit deletion policies. Compare identity columns and UUIDs only where compatible with the ID contract. Choose types from source ranges and semantics, including `timestamptz`, binary data, arrays, enums and reference tables. Reserve JSONB for cohesive flexible data that benefits from structured access. Preserve opaque encoded strings where parsing or reserialization would lose information. Keep whole documents out of generic payload tables and avoid decomposing every map tile. Version all database objects in reproducible migrations. Test clean bootstrap, upgrades, concurrent startup and failed migration recovery.

For each significant option record the query or invariant, expected benefit, cost, evidence and decision to adopt, defer or reject.

- Compare set-based joins, conditional aggregates, CTEs, window and lateral queries, keyset pagination, JSONB operations, batch writes and `COPY` with existing cursors, application filtering and repeated queries. Consider recursion only for recursive data. Remove avoidable round trips and N+1 reads.
- Evaluate SQL functions, procedures, views, materialized views, generated columns and triggers individually. Prefer constraints and explicit statements. Document function contracts, errors, privileges and trigger side effects. Use PL/pgSQL only for justified procedural work. For materialization specify freshness, refresh costs and indexes. Keep gameplay in TypeScript.
- Compare B-tree, composite, partial, expression and covering indexes with GIN, GiST or BRIN where data warrants them. Include write cost. Inspect polling, lookups, relationship traversal and [buildGiftsLeadersMessage](../src/ts/server/maps/mainMap.ts). Capture `EXPLAIN (ANALYZE, BUFFERS)` on representative disposable data only.
- Evaluate prepared statements, extended statistics, full-text search, row-level security, partitioning, TOAST, autovacuum, replicas and external pooling against measured needs. Require a concrete use case for extensions such as `pg_trgm`, `pg_stat_statements` or PostGIS. Treat `LISTEN/NOTIFY` as a transient signal. Avoid new services, including Redis, without a demonstrated requirement.

## 3. Implement and integrate

1. Keep SQL readable, parameterize values, allowlist dynamic identifiers and map failures to existing safe application errors. Retain authorization, ownership, map, range and limit checks on the server. Recheck state after asynchronous work. Keep sensitive columns out of normal projections and error reports.
2. Use one checked-out connection per transaction. Make merge, split, deletion and related ownership or count changes atomic. Inject failure midway and prove full rollback. Publish cache changes, kicks and notifications only after commit. Define recovery if delivery fails. Test independently running processes, since an in-process queue cannot serialize them all.
3. Select isolation per workflow. Evaluate conditional writes with `RETURNING`, upserts, optimistic revisions and ordered row locks before broader locking. Justify advisory locks or `SKIP LOCKED` for specific jobs. Keep transactions short, prevent deadlocks and bound retries to safe, retryable units. Test duplicate requests and ambiguous commit outcomes.
4. Keep movement, animation, effects and [world updates](../src/ts/server/world.ts) independent of database round trips. Persist acknowledged durable changes before success. For deferred writes assess dirty tracking, batching, debounce, checkpoints, stale writes, bounded queues, backpressure and shutdown flushes. Document any loss window. Budget connections across login, admin and game processes. Test outage, reconnection and pool exhaustion.
5. Update [server startup](../src/ts/server/server.ts), [CLI](../cli.js), [configuration](../config-template.json), [generator](../docker/init-config.cjs), [database initialization](../docker/init-mongo.js), [Dockerfile](../Dockerfile), [Compose](../compose.yaml), [development Compose](../docker/compose.dev.yaml), [local manager](../tools/dev-server.cjs), [manager tests](../tools/dev-server.test.cjs) and [CI smoke test](../.github/workflows/docker.yml). Cover local and Docker modes, existing private configs, health checks, readiness after migrations, named volumes and restart. Provide safe self-hosted defaults and separate schema and runtime privileges where practical. Retain MongoDB packages only in isolated import tooling once parity is verified. Update lockfiles, typings and mocks.

Test the [configuration loader](../src/ts/server/config.ts) with `PONY_DEV_CONFIG` and the manager's `PONY_DEV_DB` override. Document how to replace `PONY_DEV_MONGO_PORT` and the old `db` URI. Never overwrite an existing private config or regenerate its secrets during upgrade. Verify that an old URI produces actionable guidance before startup can initialize a different database.

## 4. Rehearse import and recovery

1. Prefer offline migration during maintenance. Document how to stop every writer and drain pending saves. Back up the source, configuration and related files privately. Restore into isolation and verify the backup before proceeding. Check actual versions. The [manual setup](../README.md#prerequisites) names MongoDB 5.0.24 while [Compose](../compose.yaml) uses 8.0. State and test supported inputs.
2. Build a read-only source inspector and importer with a write-free dry run. Validate schema and data versions, IDs, duplicates, orphans, legacy formats and unsupported values. Fail safely on an unexpected source or target. Report redacted record references and reasons. Preserve rejected data for recovery and block cutover on unexplained discrepancies. Never silently drop, truncate, default or merge conflicting records.
3. Stream bounded batches with progress, consistent snapshot identity and safe checkpoints or a documented clean restart into an empty target. Interrupt mid-batch and rerun. Prove no lost or duplicated rows. Avoid dual writes or change capture without an uptime requirement.
4. Reconcile per-entity counts adjusted for mapping, keys, ownership, links, ordered data, representative field values and payload checksums. Validate credentials through sign-in and saves through application readers. Verify expired versus active records at a common reference time. Restore a PostgreSQL backup into a separate instance and repeat reconciliation.
5. Rehearse switching all processes, running smoke checks with writes restricted and reopening traffic only after verification. Define abort criteria. Before new writes, prove rollback to the preserved source. After new writes, stop writers, preserve PostgreSQL changes and rehearse reconciliation or forward recovery before service resumes. Switching the connection string alone can lose data.

## 5. Verify and deliver

Run the repository build and test commands from the root. Use `npm ci` for a fresh install and `npm run build-sprites` for the initial build or changed sprites. Record versions, commands, exit codes, failures and any baseline differences.

```powershell
npm run build
node node_modules/typescript/bin/tsc --noEmit
npm run lint
npm test
node --test tools/dev-server.test.cjs
git diff --check
```

Extend the [server suites](../src/ts/tests/server), including [password authentication](../src/ts/tests/server/passwordAuth.spec.ts), [character writes](../src/ts/tests/server/api/pony.spec.ts), [friends](../src/ts/tests/server/services/friends.spec.ts), [map slots](../src/ts/tests/server/mapSlots.spec.ts), [building](../src/ts/tests/server/building.spec.ts) and [live updates](../src/ts/tests/server/liveEndPoint.spec.ts). Add real PostgreSQL integration tests and representative MongoDB import fixtures to CI. Exercise every contract above, invalid writes, fresh install, upgrades, restart and recovery. Add regressions for significant audit findings. Preserve existing assertions.

Use BrowserMCP through the normal UI on fresh and imported installations. Verify registration, login, reconnect, character creation, editing and deletion, shared friendship and hides, map save and reload after restart, moderation and denied access. Check a second client for shared state, inspect console errors and record flags and roles. Exercise combined and separate server processes. Report unavailable tools or unverified external providers explicitly.

Compare MongoDB and PostgreSQL on the same hardware, fixture sizes, workload mix, warm-up and concurrency. Record median, p95 and p99 request and query latency, throughput, CPU, memory, round trips, pool waits, transaction duration, lock contention, batch efficiency, startup time, import rate and storage size. Investigate material regressions. Separate measured results from expectations and explain missing measurements.

Publish one dedicated architecture guide with schema relationships, naming, SQL decisions, durability, troubleshooting and future migration rules. Include a Mermaid ER diagram where useful. Link it from [AGENTS.md](../AGENTS.md) with concise persistence rules. Update the [operator README](../README.md), [local tools guide](local-tools-guide.md) and affected release documentation. Provide tested setup, upgrade, backup, restore, cutover and rollback commands with safe placeholders. Refresh links affected by removed source files.

Write `POSTGRESQL_MIGRATION_REPORT.md` at the repository root. Summarize the original and final architectures, field mapping, adopted and rejected features, simplified code, benchmark and reconciliation results, tests, independent findings and resolutions, deployment instructions, limitations, significant authorized commits and readiness verdict. Link detailed evidence instead of duplicating it.

Close DB01 in the index only after all five reviews, PostgreSQL-only runtime checks, compatibility tests, migration and recovery rehearsals, builds and documentation pass. Resolve all critical and high findings and critical performance regressions. Link the verified change and report. Distinguish readiness from an authorized, executed and verified production migration.
