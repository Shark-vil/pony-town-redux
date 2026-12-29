import { resolve } from 'node:path'
const game = resolve(process.env.REDUX_GAME || '../game')
export default {
  "name": "Redux server SDK",
  "entryPoints": [resolve(game, 'src/ts/server/sdk.ts').replaceAll('\\', '/')],
  "tsconfig": resolve(game, 'tsconfig.json'),
  "readme": "none",
  "navigationLinks": {
    "Guides": "/",
    "Place a sign": "/sign.html",
    "Gather wood": "/gather.html",
    "Gather two branches": "/pine.html"
  },
  "intentionallyNotExported": ["ServerEntity", "CreateEntityMethod", "World", "ServerMap"],
  "disableGit": true,
  "sourceLinkTemplate": "/source/src/ts/server/{path}.txt",
  "basePath": game
}
