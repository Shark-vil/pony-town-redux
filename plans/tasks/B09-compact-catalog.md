# B09 · Switch to a shorter building catalog

[Plan and status](../README.md#building) · [Catalog layout](../../src/ts/components/shared/build-box/build-box.scss)

The full catalog opens by default. At `3e9e9ca`, its compact toggle reduces card width and combines options, but the two rows of items take up nearly as much vertical space as the full catalog. The category grid is taller.

## Acceptance checks

- Open the full catalog on a fresh client. Switch to Compact catalog and use the same control to restore the full view.
- Fit categories, objects, floors and walls into one shorter scrolling row of icons. Keep accessible names and hover tooltips. Compare panel height on a desktop and a narrow viewport.
- Keep the active tool, item and search when switching layouts. Check options, preview and placement.
- Toggle via mouse, keyboard and touch. Check map settings and the saved maps dialog.

## Verification

In Chrome at 1140 × 820 CSS pixels, the full catalog measured 206.5 pixels high and the compact catalog measured 122.5. At 390 × 540, the respective heights were 244.5 and 188.5. At 640 × 335 with touch emulation, the cushion's options could still be opened and applied.

In the icon-only layout, category tiles are 56 pixels wide and item tiles are 88 pixels wide. The browser verified that labels are hidden on categories, objects, floors and walls in compact mode and that the buttons retain their accessible names and tooltips. The full view still shows the labels.

The full view opened first. Switching with Enter and Space kept the bed's selected angle. Placing and undoing the bed restored the starting object count. The Cushion search results survived switching layouts. Carpet and Stone brick options remained usable, including after narrowing the viewport with the wall palette open. Map settings and Saved Maps opened from the same controls.
