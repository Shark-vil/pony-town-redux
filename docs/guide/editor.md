# Edit a map

Join the intended server in **Play**. Start on a disposable map with two accounts. The first needs the `admin` or `owner` role. Either role opens **Settings → Map editor** on any map in development and production, including the current house or island. No tools site, beta flag or developer role is required.

Map and Blueprint fill the browser window. **Tools** hides the map sidebar and brings it back. In Blueprint, toggle **Nodes** or **Inspector** for more room. On narrow screens the panels move under the canvas. Swipe across the top row or use Tab to reach more buttons. The zoom buttons change only the canvas. Browser zoom still scales the whole interface.

**Back** returns to the selected object. Reopen Blueprint to continue an unapplied edit, or choose **Discard Blueprint edits**. Close the map with the × button or Escape. Check the discard prompt before leaving a changed draft.

## Give a creator access

Check the server ID, map, instance and revision in the header. Bring the creator to that instance. Choose **Access**, find their character, check **Edit**, then **Save access**. They can open Map editor here. To change their rights, select **Bind** or **Publish** separately. Clear Edit and save to revoke the grant. Saving closes their private draft, so let them finish first. Existing party, house and building permissions remain independent.

Edit allows private drafts. Add Publish to apply a revision or roll it back. Add Bind to [set a Use action](./actions.md), move, duplicate or edit a bound copy, change a boat route, or remove a bound group. If another administrator saves first, select **Refresh players** before changing access. If closing is rate-limited, wait a second and try again. The editor closes after the server acknowledges the discard.

## Try a private draft

1. Turn on **Pan** and drag the view, or move with the arrow keys. Hold Shift to jump eight tiles. Use the zoom buttons or scroll. Turn off Pan.
2. Choose **Terrain → Paint → Brick** and drag across two tiles. In **Objects**, search for a table, select it and tap the grid. With keyboard focus on the grid, press Enter to use the tool at the white square.
3. In **Inspect**, name the copy, select **Solid tile** and set Use range to 2 tiles. Click **Apply**. Drag the copy, or type coordinates and click **Apply**. Choose **Reset fields** to cancel unapplied changes. Try Remove, Undo and Redo. The selector identifies each copy even if two overlap.
4. Choose **Playtest**. The map grid receives focus. Walk up to the table with the arrow keys. You can also tap the ground. You should stop at the solid tile. The second player should see no new table or movement. This preview checks collision locally. Live scripts and rewards stay outside the preview.
5. Choose **End playtest** to return to the grid. Choose **Cancel → Discard** to return to the game. Reopening starts a fresh draft. Leaving the map, losing permission or disconnecting also drops the draft.

## Add an invisible wall

Search **Objects** for **Invisible wall**. Place one striped tile at a time. Adjacent tiles form a continuous barrier. **Collision → Sprite** blocks walkers, flying ponies and shots. The stripes disappear during **Playtest** and in the published map. Try walking across the line before publishing it. Use **Inspect** to move or remove a tile later. Only the map editor offers this object.

## Duplicate a placed object

In **Inspect**, select a copy. Apply or reset any changes, then choose **Duplicate**. The editor selects the new copy two tiles to the right, or to the left near the edge. Drag it clear of any overlap or set **X** and **Y**. Applying coordinates moves the view and keyboard cursor to that copy. Undo removes just that duplicate. Redo brings it back with the same ID.

A decorative copy needs Edit. Direct Use, Use v1 and Logic also need Bind. The duplicate keeps its settings, arguments, trigger size and wires. It gets a fresh placement ID, its own one-use claims and trader stock, and the initial values of object variables. Map and player variables still use their shared scopes. A Use v1 graph takes the new ID. A Logic key stays on the original. **Find by key** still points to the same targets. Use **Self** for behavior that should act on each copy separately.

## Remove base scenery

In **Inspect**, tap a registered object or choose it from **Inspect object**. Large maps have a search field. Try `tree-q4w` in Town or select `pine-west` in Expedition. A selected tree outlines its stump, crown and any trunk, web or spider. In an overlap, use the list to select the exact site.

1. Drag the crown to move the tree, or change **X** and **Y** and select **Apply**. The parts stay together. Set a label and choose **Sprite** for the usual collision or **Walk through** for the whole group. A single decoration can also use **Solid tile**.
2. Select **Duplicate**. The new group has its own ID. Move it away from the original and check both in **Playtest**. Duplicates share the 150-copy limit with placed objects and cliffs. All duplicated scenery together can add at most 150 parts. This counts the largest seasonal group. The editor keeps returning webs and spiders within the map even in summer. Decorations without collision can hang over an older terrace.
3. **Remove base scenery** hides the entire original in the draft. **Remove** on a duplicate removes only that copy. Try Undo and Redo. Publish to change the live instance and roll back to recover the previous groups. Before cropping, move or remove any group that crosses the new edge.

The [map registrations](/source/src/ts/server/editorScenery.ts.txt) cover Town's tree groups, loose stumps, saplings, benches and selected barrels, rocks, lanterns and boxes, Expedition's three large pines, both rocks and torches, and the island pier barrel. The builder supplies the artwork and attachments for the current template. You can rename or move a group without changing the registered sprite. Use a separate placed copy for custom Blueprint behavior.

Try `bench-south-east`. Drag either the seat or the back to move both together. The back carries the collision. **Walk through** removes it for the group. A decorative sapling can grow on raised ground. Choose **Solid tile** to give it a solid footprint away from the cliff.

Try `fence-barrels` for a wooden enclosure or `wall-north-west` for a stone wall with four lamps. Drag a rail, post or mounted lamp to move the group. The barrels inside have their own names. **Duplicate** counts every part against the limit of 150 extra scenery parts. Move the copy clear of the original. Search by site name to find both. A reload can change the finish of a wooden post. Its shape stays the same.

With Edit and Bind, choose `fence-cat` or `wall-graveyard`. Moving a fence also moves its cat. **Walk through** removes the fence collision and keeps the cat. Boop the cat in Play after publication. A duplicate has its own animation and reaction timer. Moving or restoring a group starts a new cat at that site. Removing the group cancels a pending reaction.

On a decorated fence such as `fence-center-west`, use **Christmas holly** to include the mounted sprigs. They follow the fence and appear only during Christmas. **Solid tile** affects only the fence. The sprigs always let players through. Each sprig on a duplicate reserves one part all year. An earlier version 5 override without this option stays undecorated and keeps its original cost. Select the option and apply it to add the sprigs, or restore the original to use the template settings.

With Edit and Bind, choose `carrot-field` to move the fence and its growing area together. The preview takes a snapshot of the growing plants when you open the editor. Playtest and resizing refresh it. Only fence parts count toward the duplication limit. Paint **Dirt** at the destination before publishing. Plants moved onto another surface disappear. Repainting beneath a stationary plant leaves it in place. New carrots sprout only on Dirt outside winter.

Clear **Grow carrots** to empty the field on publication. A duplicate starts empty. Both fields share the usual planting timer and a combined limit of 100 plants. Players can pick ripe carrots within reach. Restoring a field or rolling back restores its growth settings. Plants cleared or picked stay gone. After a server restart fields grow from seed again.

Private island scenery still belongs to the building tools. Scattered plants, seasonal event decorations, roaming animals, fixed cliffs and unregistered scripts remain under mode control.

## Move a box of lanterns

With Edit and Bind, choose `market-lanterns` in Town. Search for **Box of lanterns** to find all 13 sites. Set **Label** and **Use range** from 1 to 4 tiles. Keep the original label by leaving the field empty. After publishing, have a visitor click the box within range to take a lantern and click again to put it away.

The Cave has `upper-lanterns`, `supply-lanterns` and `crystal-lanterns`. The last site gives a crystal lantern when the visitor holds a crystal and a regular lantern otherwise. Duplicates keep their source's action. The box on a private island still belongs to the building tools.

## Move a mine cart

Select `mine-cart` outside the Town mine or `cart-siding` in the Cave. Each of the seven empty Cave carts keeps its front, back and opening together. Use **Walk through** to remove its collision. The rails stay in place.

With Edit and Bind, select **Cart of crystals** at the west or east site. Duplicate the cart and move it beside the tracks. Set **Use range** to 1–3 tiles. After publication, click the crystals to take one. The cart body keeps its collision and has no separate pickup. Removing the copy clears both parts.

## Edit a sign

With Edit and Bind, choose `trailhead` in Expedition or `town-info` in Town under **Inspect**. A sign keeps its original artwork and collision. Set the position, **Label** and **Use range** from 1 to 5 tiles. Enter a one-line **Message** of up to 96 characters. Clearing the field restores the mode's message. Only the player who clicks sees the filtered reply. Use **Apply**, then publish on a test map and check from inside and outside the range.

**Duplicate** gives a sign its own message and position. **Restore original** resets the original's settings and location. Town's `letter-sign` and `rose-sign` keep their item actions. You can move, rename, duplicate or remove them. The mode still chooses the item. See [Place a sign](./sign.md) for the builder code.

## Edit an Expedition interaction

1. With Edit and Bind, choose `wood-tree`, `branch-pine` or `wood-chest` in **Inspect**. The chest has two controls. The box deposits and the sign withdraws. Moving or removing either moves or removes both.
2. **Label** changes the first part. **Use range** accepts 1–4 tiles for the group. A shorter built-in range still applies. Use **Apply** and **Duplicate**, then move the copy. The registered collision and rules stay with each part.
3. Check positions in **Playtest**. The preview shows the ready group even if a player just harvested it. Only a published map runs [the actual rules](./gather.md#register-a-movable-group). Test both chests in Play. Moving the original keeps its wood. The duplicate starts empty.
4. Removing a group stops its interactions and automatic returns. In the same map session a restored original or rolled-back copy keeps its contents, branch count and return deadlines. A harvested tree returns at its new position when the deadline has passed and the spot is free. Restarting creates fresh runtime state. The file stores only the authored settings.

The mode registers the callbacks. The inspector cannot replace those rules with a graph. Place a separate object to bind a custom Blueprint.

## Move a river bridge

In Town choose `river-bridge` in **Inspect**. The support leg anchors ten planks, a shadow, two invisible rails and the wooden footstep surface. Drag a plank or set **X** and **Y** to move the group in whole tiles. On the original map try X 114.4375 and Y 30.5. Keep all three columns and four rows over unpainted water. Both walking rows must clear fixed rocks. The shore fences and the named spawn stay on land.

**Duplicate** looks for a free span nearby. Check the banks at both ends in **Playtest**. Publish and cross from both sides in Play. Moving or removing a bridge restores the original water or ice underneath. Terrain painted in an older editor stays on its own cells. If you have painted the exposed river, choose **Terrain → Paint → Clear paint** and drag over the affected cells before returning the bridge. This removes only the selected paint in one undoable step. Use **Restore original** for the template crossing or roll back the publication.

## Move a pier or boat

1. In **Inspect**, choose `harbor-pier` in Town or `return-pier` or `lone-boat` on the island. Drag a plank or the boat, or change X and Y and select **Apply**. The group moves in whole tiles relative to its original anchor. Keep the deck and hull over open water on the original map. Leave room beside other docks and outside the private building area.
2. **Duplicate** tries nearby water. Check the place it selects. The deck, sign, lights, hull, invisible walls, trigger and wooden footstep surface move together. Collision stays fixed to the parts. **Label** names the boat. An original pier carries its barrel unless the barrel has its own edit or removal. Restore the pier before restoring its barrel. A duplicate includes a fresh barrel.
3. **Travel to Party Island** or **Travel to Town** controls the sign, trigger and arrival. Changing a travel group requires Bind, even when travel is off. The small boat has no route. **Playtest** checks movement. Travel itself starts only in the published map.
4. Keep one return pier active before publishing the island. To replace it, duplicate it first. Visitors arrive at the active original or the first active copy by permanent ID. Without a Town pier, returning visitors use the regular Town spawn. Check the new route in both directions in Play. Try **Resize → Roll back last publication** to restore the previous route.

The map tool reserves the boat and deck surface for the pier. Private building slots keep their floors and building permissions under an unmoved pier. Moving one checks the map template for open water. The changed surface covers the slot floor until you restore the original location. Frozen lake tiles keep the wooden surface through a season change.

The [dock builder](/source/src/ts/server/editorDocks.ts.txt) owns the destinations. A graph cannot redirect a ferry or supply a trigger. The bridge and shore barrels remain separate from the Town boat.

## Restore one object or the map

Choose the smallest scope that fits.

- **Inspect → Reset fields** drops unapplied changes to the selected copy.
- **Inspect → Restore original** returns a changed original to its template position, label and collision. **Inspect → Removed scenery** lists hidden originals. Choose a name and confirm **Restore object**. If the site was cropped, expand that edge first.
- **Resize → Reset draft** returns to the publication you opened. **Undo** brings your edits back, even if the opening layout has fallen out of the undo list.
- **Resize → Restore map defaults** shows the map, instance, original size and counts to clear. Confirm to remove the editor layer in the draft. The mode still supplies its configured terrain, current seasonal surface, generated scenery and original objects. The command keeps grants, other instances and private building slots. A reload uses the template built for that session.
- **Cancel → Discard** closes the draft and drops its history. **Resize → Roll back last publication** replaces the live layout with the previous publication and refreshes players immediately after confirmation.

Restoring a site or the template supports Undo and Playtest. Publish separately to apply the change for everyone. The server rechecks Bind for affected scripts, player positions and exits. A failed check leaves your draft open. On the confirmation, press Esc or **Keep editing** to go back without changing the map.

A layout reset leaves saved Logic variables, player records and global mode state alone. Publishing stops the replaced graphs and cancels their pending work. A restored copy can read saved values under its original key. Back up the map and its state before replacing either on disk.

If a direct Use action or a schema 1 operation is available only in the previous layout and the build no longer supplies it, the current layout can still load. Publishing will refuse to overwrite that recovery copy. Restore compatible registrations and versions, restart and retry.

## Raise a terrace

1. On a disposable Expedition map, choose **Terrain → Raise**. Start five tiles east and one north of the spawn. Drag six tiles across and four down. The light area includes the south wall. Dark shapes show the cliff collision. The inspector explains a rejected rectangle. Release once to change the private draft. Esc, losing focus or cancelling a touch drops a drag.
2. Open **Step** and tap the third tile of the raised north edge. Walk in from the north in **Playtest**. The other edges stop a walking pony. Tap the step again to close it. Leave a clear approach and at least two adjacent raised tiles along the edge. This is a single change of height, with no slope or portal.
3. Choose **Lower** and drag inside the terrace to cut a hole. Undo and Redo change the whole rectangle. Raise the hole again or join another rectangle to the terrace. Shared walls disappear. Lower the whole area to restore the previous paint or the current seasonal surface. **Paint** can change that surface after lowering.
4. Check the corners and south face in **Playtest**. Ask another player to stand well away before publishing. Release and publication each check the footprint. A player can move after you start a draft, so a publication can still be refused. Town reserves seasonal sites. Houses and islands reserve the furniture, walls and scenery that can return with the template.

The [edge generator](/source/src/ts/common/elevation.ts.txt) uses the existing 0.5-high dirt tile and seasonal cliff pieces. A south face extends up to three rows beyond the top. Short faces fit smaller gaps and the map edge. A tiny hole may hold only the wall. Narrow tips may have too little walking space for a pony. The tool supports a single raised level. Further levels would need new terrain, traversal and collision rules and a compatible save format.

Each rectangle covers at most 144 cells. Raised and painted cells count separately toward the same 4,096 limit. Each generated piece uses one of the 150 object slots. The editor saves the raised cells and north steps, then rebuilds all edges on load and resize. Map records with elevations in either publication require version 4 support. Older versions of the server reject those records. Back up the entire record before changing server versions.

## Build a cliff edge by hand

Use the manual controls for existing layouts and custom combinations. Automated edges belong to the raised cells. They leave older cliff copies and **Paint → Elevated dirt** independent.

Search **Objects** for `cliff`. Choose a middle face, ends and the matching corners or side trim. At placement, the editor snaps cliff anchors to half-tile X and whole-tile Y, like the Town builder. Keep **Collision → Sprite** to use each piece's existing shape.

Paint the ground behind the edge separately in **Terrain**. Town uses ordinary grass and dirt with the cliff artwork and colliders. **Elevated dirt** is the raised tile variant used in the cave. For a small example place a row of three south faces, then paint a dirt strip immediately north of the anchors. Leave an approach around one end and walk both sides in **Playtest**. The editor does not create a portal or a ramp when you place a cliff.

## Resize and publish

1. Choose **Resize → East**, enter `1` in **Regions** and select **Expand → Preview resize**. A green strip shows the extra eight tiles. **Apply resize** changes your draft. Try Undo and Redo. West and north move the original coordinates by eight per region. East and south leave them unchanged.
2. Place a barrel on the new strip. Choose **Shrink → Preview resize** on the same edge. Review the red strip, tile counts and copies by name or ID. **Cancel resize** keeps the strip. **Confirm crop** removes it in one undoable step. Move any affected player clear first. Pick another edge if it cuts a fixed object, spawn, door, trigger, return point or private building area.
3. Leave an expansion in the draft. Choose **Publish → Confirm publication** with Publish permission. Everyone on this instance gets a fresh map and any other drafts there close. Walk the new edge with a second player. On town or Expedition press N to check the minimap. Reconnect and check the new size.
4. To undo a publication, open a fresh draft and choose **Resize → Roll back last publication → Confirm rollback**. This publishes the previous layout as a new revision. It rechecks players and exits and leaves current grants in place.

Keep spawns and doorways clear of solid objects. If a player moves into the crop or is changing maps, wait for them to clear it and try again. A rejected publication leaves the draft open. Reopen after a competing publication. The editor allows 1,024 regions in total, 150 placed copies and 4,096 painted tiles. Region dimensions must fit signed 16-bit pixel coordinates.

## Recover a saved map

Public and personal layouts and grants survive restarts in `settings/map-editor`. Back up this directory along with the database. The key covers server, mode, map and instance. A party layout lasts for the party’s lifetime, including an idle map unloading. A later party with the same number starts fresh.

The server builds the mode map first. It then applies the published dimensions, paint, scenery removals and placed objects. Records without scenery removals still load in the original format. New removal records store the permanent names supplied by the map builder, so identical objects at the same coordinates remain distinct. Version 5 records changed groups and independent duplicates in either revision. Preserve the same site names and registered anchor types when upgrading. An unknown source, unsupported version or changed anchor stops installation and protects both revisions. Seasonal terrain changes underneath the paint. A temporary change such as missing grass keeps its remaining time across publication. Repainting that cell with a different tile replaces it immediately. A house or island slot still stores furniture, walls and floors in its original building area. Loading an old slot keeps the editor layer. A private house loads its legacy owner save after the publication, just like loading a named slot. If independently saved furniture overlaps a cliff, both remain visible. Move the furniture with the building tools or lower the elevation before publishing again. A character saved before a west or north resize follows the original position, or returns to a spawn if that position was cropped.

If the mode now owns a Logic ID, key or variable address used by the rollback, the visible layout can still load. The server refuses to rotate away that rollback, including on a paint-only publication. Access changes preserve both layouts. Restore the matching mode registrations and retry.

If a save fails, check write access and free space. Stop the server before inspecting the revision and any leftover `.tmp` file. Copy both to a backup first. Restore a matching build and a valid record for that instance, then restart. A rejected record leaves the original file untouched and the base map playable. Resolve the load warning before publishing or changing grants.

Follow the [bounds and collision checks](/source/src/ts/server/editorLayout.ts.txt), [versioned storage](/source/src/ts/server/editorStorage.ts.txt) and [furnished slot regression](/source/src/ts/tests/server/mapSlots.spec.ts.txt).

See the [editor controls](/source/src/ts/components/shared/map-editor/map-editor.ts.txt), [map preview](/source/src/ts/client/mapPreview.ts.txt), [request types](/source/src/ts/common/mapEditor.ts.txt), [server checks](/source/src/ts/server/mapEditor.ts.txt) and [tests](/source/src/ts/tests/server/mapEditor.spec.ts.txt). Return to the [guide index](./index.md) or <a href="/api/index.html" target="_self">browse the server SDK</a>.

If your connection drops during a publication, rejoin through Play and read the revision before trying again. A failed delivery to one player can leave other players on the new revision. A failed registration or disk write leaves the previous revision active.

If you see **Revision saved but not fully installed**, stop the affected game process. Preserve the revision file and database before restarting with the matching build. Pending actions and old mode tickets have been cancelled. A partially activated map stops accepting SDK interactions. Its Logic timers, delayed commands and stored object references stop working until recovery. The server still saves variable changes made before the interruption. The file includes both the accepted layout and its predecessor. Verify the version, check both players and use **Roll back last publication** if necessary. A stale process cannot replace the newer record. For a party map the layout exists only in memory. A restart ends that party's layout.
