import { resolve } from 'node:path'
const game = resolve(import.meta.dirname, '..')
export default {
  "plugin": [resolve(import.meta.dirname, "reference.mjs")],
  "name": "Redux server SDK",
  "entryPoints": [resolve(game, 'src/ts/server/sdk.ts').replaceAll('\\', '/')],
  "tsconfig": resolve(game, 'tsconfig.json'),
  "readme": "none",
  "navigationLinks": {
    "Guides": "/",
    "API guide": "/reference.html",
    "Engine reference": "/engine/index.html",
    "Network messages": "/network.html",
    "Place a sign": "/sign.html",
    "Gather wood": "/gather.html",
    "Reload a rule": "/reload.html",
    "Edit a map": "/editor.html",
    "Bind an action": "/actions.html",
    "Prepare a sprite": "/studio.html",
    "Build a locked chest": "/blueprint.html",
    "Gather two branches": "/pine.html",
    "Add a server-only mode": "/mode.html"
  },
  "excludeInternal": true,
  "externalSymbolLinkMappings": {
    "pony-town": { "PonyInfo": "/engine/interfaces/common_interfaces.PonyInfo.html", "Point": "/engine/interfaces/common_interfaces.Point.html" }
  },
  // The engine reference owns these types. The guide links both sides of a registered operation.
  "intentionallyNotExported": ["ServerEntity", "CreateEntityMethod", "World", "ServerMap", "IClient", "Rect", "Contract", "Message", "BuildSound", "Offer", "MapObject"],
  "disableGit": true,
  "sourceLinkTemplate": "/source/src/ts/server/{path}.txt",
  "basePath": game
}
