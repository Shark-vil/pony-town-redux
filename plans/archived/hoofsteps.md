# Hoofsteps and player sound settings

[Development plan](README.md#sound-effects) · P1

Keep the existing sprite cadence and use the visible contacts to time local audio. Keep preferences in this browser. Use the existing player state, map and party membership. SFX01 was waived. Record the known sources with the asset import.

## Milestones

- [x] **SFX02 · Sound library.** Import all 254 Ogg files through Git LFS, document provenance and check built asset delivery and browser decoding. Activate only dirt, grass, water, snow, wood and stone.
- [x] **SFX03 · Settings.** Under Sound effects add Player sounds, audience, volume and UI and other sounds. Default to Only me. Friends and party includes self, friends and accepted party members. Check legacy settings, keyboard, pointer, narrow layout, OK, Cancel, Reset and reload against the adjacent invitation menu.
- [x] **SFX04 · Contacts.** Mark the ground contacts of the existing trot cycle. Check walk, trot, speed changes, loop wrap, skipped frames, spawn, pause and stopping. Keep sprite timing intact.
- [x] **SFX05 · Surfaces and landing.** Select a sample for the visible terrain, including winter, shallow water, swimming transitions and landing from flight. Check both directions and avoid doubled hits.
- [x] **SFX06 · Mixing.** Filter by audience, apply a radius, attenuation and pan relative to the local pony, bound simultaneous voices and add reverb indoors. Check movement, map changes, disconnect and muting.
- [x] **SFX07 · Timing verification.** Exercise contacts at 30, 60 and 144 Hz in tests. Compare actual browser playback with rendered frames and check transitions.
- [x] **SFX08 · Multiplayer verification.** Check two clients, friends, accepted and pending invitations, audience changes, distance, crowds and persistence. Record live checks separately from simulations.
- [x] **SFX09 · Release and report.** Update player help and release notes. Record results, limitations and relevant commits here.

## Verification log

The existing [audio service](../src/ts/components/services/audio.ts) plays UI and building sounds. The [pony update](../src/ts/client/pony.ts) selects the rendered frame. The [settings dialog](../src/ts/components/shared/settings-modal/settings-modal.pug) already provides the master switch.

**SFX02.** The production manifest contained 254 byte-identical Ogg copies. BrowserMCP fetched and decoded all 254 on the isolated local server. [Source and license details](../licenses/LICENSE_HOOFSTEPS.txt) cover the material directories and the four files credited only to PPM/2.

**SFX03.** 21 focused tests passed. BrowserMCP verified the disabled master state, audience dropdown, slider by pointer and keyboard, separate UI mute, OK, Reset followed by Cancel, and reload. Checked the invitation dropdown alongside these controls and constrained the dialog to 320 CSS pixels.

**SFX04–05.** Compared the bottom of each leg sprite plus body offsets with the standing baseline (71 pixels). Opposite pairs touch on zero-based frames 7 and 15. BrowserMCP observed running Web Audio sources for walk and trot, simultaneous wood and clop starts in the house, water transitions at the lake and a single landing after two /fly commands. 27 focused tests passed, including simulated frame rates and colored floors.

**SFX06.** BrowserMCP measured a 0.45 s impulse in the house and 1.25 s in the cave. The open map created no additional convolver. With six moving workload clients, a stationary listener received 24 starts in 1.4 s near spawn and zero in 1.6 s beyond the eight-tile radius. The volume and stereo position changed with distance and direction. The voice-cap and shutdown tests passed. Updated the disconnect and settings fixtures to represent the new audio cleanup.

**SFX07.** A regression test compares the contact markers to the generated front and rear leg sprite bounds. The 30, 60 and 144 Hz simulations each produced six impacts in two seconds across a speed change. In Chrome, BrowserMCP captured seven consecutive canvas samples around Web Audio starts during leftward walking and rightward trotting. The marked samples showed alternating grounded pairs. A separate walk recorded 333, 333 and 334 ms intervals. These checks measure source starts, excluding device output latency.

**SFX08.** One Chrome client and two isolated socket clients ran the party and friend checks. Adapted the workload driver in memory to send invitations to the disposable listener. Friends and party yielded zero remote starts with both requests pending, seven in about two seconds after accepting the party, then two distinct pan values per beat after accepting the friend. Only me muted both. Disabling Player sounds also silenced the moving listener. A separate six-client motion run finished with zero unexpected disconnects. Browser preferences survived reload.

**Idle audio follow-up.** The shared Howler context can suspend after inactivity. After resuming, the mixer keeps the first contact for at most one animation frame and drops it if muted. A regression test covers resume and cancellation. On the isolated winter server, Chrome played snow_run on a trot and snow_walk on a walk after a forced suspension. A synthetic touch drag moved the slider from 10% to 70%. Cancel restored the earlier gain.

**SFX09.** BrowserMCP opened the updated [Help](../src/ts/components/app/help/help.pug) and [Changelog](../CHANGELOG.md) in the production build. The final winter game tab reported no console errors. See the [developer release notes](../DEVCHANGELOG.md) for the audio changes.

### Wooden decks and grass follow-up

31 December 2026, `framework/foundation` at `63bf7652` with the local [authoring changes](framework-log.md#blueprint-authoring-base-scenery-and-cliffs). In Town Play on a disposable owner account, logged Web Audio buffer starts after matching decoded buffers to the production asset manifest. Used the same 60% player volume and running speed on the baseline and the new build.

| Route | Observed |
| --- | --- |
| Town east bridge, eastbound from (107.5, 37.8) | Approach and exit were dirt. The bridge center is `WalkableWater` in spring and `WalkableIce` in winter. Spring baseline played `water_through2`/`3`; the revised bridge played `squeakywood_walk1`/`3` with clops. A winter crossing also used wood. |
| Town harbor pier, eastbound from (7.1, 72.6) and westbound from (7.3, 72.6) | The walkable-water deck changed from `water_through` to `squeakywood_walk` and the normal clop. Town water by (126.2, 59.7) still played `water_through1`. |
| Private Island main pier, eastbound from (43.6, 20.2) | The final production build played `squeakywood_walk2`/`3` and clops. |
| Town grass, eastbound from (60.2, 23) | The unpainted spring grass played `grass_run1`–`3`, including in a fresh page and on repeat. Gain was about 0.48 with no clop layered. The same route in winter played `snow_run1`/`2`. |
| Cave stone brick, eastbound from (10.5, 5.5) | The baseline played `concrete_run1`–`3` at about 0.48 with a second clop at 0.384, starting 35 ms into that sample. The cave has its own reverb. |

The builders now identify the wooden footprints in Town and Island map metadata. Grounded steps and landings use wood only on deck tiles that are still walkable water or ice. Swims and splashes keep their water path. Region tiles, rendering, collision and water depth stay unchanged.

The grass route did not reproduce stone routing or layering. FFmpeg measured the three active grass walk variants at 0.415–0.479 s with peaks from −16.1 to −10.8 dB, compared with 0.145–0.244 s and −6.6 to −2.1 dB for concrete. No samples or mix settings changed. A listening comparison remains open, as do a recorded landing on a deck and a live check on the Island's smaller dock. Unit coverage checks deck landings, adjacent water, splash/swim bypass, season, and the builder footprints.

## Implementation report

Completed locally on `dev` on December 29, 2026. The plan landed in `4651f5c`, the library in `e67576d`, settings in `b93185d`, contacts and surfaces in `93f71d5`, and spatial mixing in `b9df42f`. Timing and multiplayer checks followed in `95bf531` and `8446f91`. The final runtime revision was `8f8ee7a`.

### Playback and settings

1. [PonyTownGame](../src/ts/client/game.ts) keeps the existing Sound effects switch. Older preferences keep their master setting. Both subgroups default to enabled, with Only me and 60% player volume. The [settings dialog](../src/ts/components/shared/settings-modal/settings-modal.ts) saves browser preferences on OK and restores the previous mix on Cancel. No server messages or save formats changed.
2. [updateEntities](../src/ts/client/worldMap.ts) compares the animator before and after the pony update. [hoofContact](../src/ts/client/hoofSounds.ts) uses the existing 24 fps cycle. Walking and trotting share the same contact cadence. Speed changes the sample selection and gain. Hidden tabs and updates of 250 ms or longer skip contacts to avoid replaying a backlog.
3. [hoofMix](../src/ts/client/hoofSounds.ts) measures from the local pony. Remote gain starts at 55% of the equivalent local hit and follows a quadratic fade to zero at eight tiles. Stereo position follows horizontal displacement. The mixer allows up to eight simultaneous remote sources. Local hits remain available.
4. [HoofAudio](../src/ts/components/services/hoofAudio.ts) loads 39 variants for the six enabled surfaces. Wood and stone layer a short clop. Other surfaces stay silent. Houses and caves share one reverb per active map. Muting, switching maps or disconnecting stops the sources and disconnects the reverb.

### Checks and limits

- The production build, TypeScript check, lint and compiled architecture check passed with zero module boundary violations. The compiled suite had 3,260 passes and 25 pending. Tool tests had 32 passes and one skip. See [contacts and mixing](../src/ts/tests/client/hoofSounds.spec.ts), [audio lifecycle](../src/ts/tests/services/audio.spec.ts) and [settings](../src/ts/tests/services/settingsService.spec.ts).
- Browser checks used desktop Chrome, disposable accounts and an isolated local server. Synthetic touch input and a narrow dialog covered the controls. Physical mobile devices, speaker latency and subjective balance still need listening checks. Playback depends on Web Audio and browser Ogg decoding. A sample that has yet to load is skipped.
- The [hoofstep notice](../licenses/LICENSE_HOOFSTEPS.txt) records the WTFPL v2 attribution for 250 matching files. The individual terms for the three active PPM/2 clops and the unused falldown.ogg remain unconfirmed. Review those four files before public distribution.
