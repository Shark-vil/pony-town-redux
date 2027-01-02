# F05 · Open the first available map in Tools

[Plan and status](../README.md#confirmed-defects) · [Reproduction on both revisions](../audits/client-server-refactor-report.md#tools-map-on-first-open)

## Current behavior

On a combined login and game process with `--tools`, sign in and open `/tools/map`. The [label](../../src/ts/components/tools/tools-map/tools-map.pug) displays **main**. [ToolsMap.ngOnInit](../../src/ts/components/tools/tools-map/tools-map.ts) loads the map list but leaves `selectedMap` empty. The [map route](../../src/ts/server/routes/api-tools.ts) requires an exact ID. The first request and **Reload** both return HTTP 400. Choosing **main** from the list draws it.

## Acceptance

- Use the actual main ID from the list, falling back to an available map when necessary. Keep the displayed selection and requested ID together. Cover an empty list without making an invalid request.
- Preserve authorization and the server's handling of unknown IDs. Test the initial request and switching to a different map.
- Verify in BrowserMCP that first open, **Reload**, explicit selection and both preview modes draw the selected map without new console errors.
