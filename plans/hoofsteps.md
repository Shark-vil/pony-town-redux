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
- [ ] **SFX09 · Release and report.** Update player help and release notes. Record results, limitations and relevant commits here.

Commit the plan first. Commit the library, preferences, contact and surface playback, spatial mix, and verification with documentation separately. Update this checklist with each milestone. Run focused tests and BrowserMCP checks before closing each implementation milestone.

## Verification log

The existing [audio service](../src/ts/components/services/audio.ts) plays UI and building sounds. The [pony update](../src/ts/client/pony.ts) selects the rendered frame. The [settings dialog](../src/ts/components/shared/settings-modal/settings-modal.pug) already provides the master switch.

**SFX02.** The production manifest contained 254 byte-identical Ogg copies. BrowserMCP fetched and decoded all 254 on the isolated local server. [Source and license details](../LICENSE_SFX.txt) cover the material directories and the four files credited only to PPM/2.

**SFX03.** 21 focused tests passed. BrowserMCP verified the disabled master state, audience dropdown, slider by pointer and keyboard, separate UI mute, OK, Reset followed by Cancel, and reload. Checked the invitation dropdown alongside these controls and constrained the dialog to 320 CSS pixels.

**SFX04–05.** Compared the bottom of each leg sprite plus body offsets with the standing baseline (71 pixels). Opposite pairs touch on zero-based frames 7 and 15. BrowserMCP observed running Web Audio sources for walk and trot, simultaneous wood and clop starts in the house, water transitions at the lake and a single landing after two /fly commands. 27 focused tests passed, including simulated frame rates and colored floors.

**SFX06.** BrowserMCP measured a 0.45 s impulse in the house and 1.25 s in the cave. The open map created no additional convolver. With six moving workload clients, a stationary listener received 24 starts in 1.4 s near spawn and zero in 1.6 s beyond the eight-tile radius. The volume and stereo position changed with distance and direction. The voice-cap and shutdown tests passed. Updated the disconnect and settings fixtures to represent the new audio cleanup.

**SFX07.** A regression test compares the contact markers to the generated front and rear leg sprite bounds. The 30, 60 and 144 Hz simulations each produced six impacts in two seconds across a speed change. In Chrome, BrowserMCP captured seven consecutive canvas samples around Web Audio starts during leftward walking and rightward trotting. The marked samples showed alternating grounded pairs. A separate walk recorded 333, 333 and 334 ms intervals. These checks measure source starts, excluding device output latency.

**SFX08.** One Chrome client and two isolated socket clients ran the party and friend checks. Adapted the workload driver in memory to send invitations to the disposable listener. Friends and party yielded zero remote starts with both requests pending, seven in about two seconds after accepting the party, then two distinct pan values per beat after accepting the friend. Only me muted both. Disabling Player sounds also silenced the moving listener. A separate six-client motion run finished with zero unexpected disconnects. Browser preferences survived reload.

**Idle audio follow-up.** The shared Howler context can suspend after inactivity. After resuming, the mixer keeps the first contact for at most one animation frame and drops it if muted. A regression test covers resume and cancellation. On the isolated winter server, Chrome played snow_run on a trot and snow_walk on a walk after a forced suspension. A synthetic touch drag moved the slider from 10% to 70%. Cancel restored the earlier gain.
