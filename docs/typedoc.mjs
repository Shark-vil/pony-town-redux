import { resolve } from 'node:path'
const game = resolve(import.meta.dirname, '..')
export default {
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
    "Gather two branches": "/pine.html",
    "Add a server-only mode": "/mode.html"
  },
  "excludeInternal": true,
  "intentionallyNotExported": ["ServerEntity", "CreateEntityMethod", "World", "ServerMap", "IClient", "Contract", "Message"],
  "disableGit": true,
  "sourceLinkTemplate": "/source/src/ts/server/{path}.txt",
  "basePath": game
}
