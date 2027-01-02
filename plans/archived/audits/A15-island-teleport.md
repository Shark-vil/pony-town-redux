# A15 · Reproduce the island summon

[Confirmed defects](../README.md#confirmed-defects) · [Fix](../tasks/F10-cross-map-teleport.md)

## Reproduction

On the local server based on revision `333b391`, sign in as an owner and as a disposable player in a separate browser session. Take the owner to their private island and leave the other player on the main map. As the owner, run `/tp here <account>`.

The owner receives a success message. The target stays on the main map because `teleportTo` applies the island coordinates to the target's current map. The expected result is for the target to reach the owner's exact island instance.
