# F06 · Release active drag listeners when a control closes

[Plan and status](../README.md#confirmed-defects) · [Reproduction on both revisions](../audits/client-server-refactor-report.md#disposing-an-active-drag)

[AgDrag.ngOnDestroy](../../src/ts/components/shared/directives/agDrag.ts) calls the function returned by `handleDrag`. During an active drag that function only removes the start handlers. A later window movement still invokes the callback. Reproduced with DOM event targets in Node. The effect of closing a real dialog during a drag needs a browser check.

## Acceptance

- Remove the active move, release, cancellation and blur listeners on disposal. Keep disposal safe before, during and after a drag. Do not notify a destroyed owner.
- Extend [input event tests](../../src/ts/tests/client/inputEvents.spec.ts) to cover disposal before release for mouse, touch and pointer input. Preserve the existing release coordinates and normal blur handling.
- In BrowserMCP check an active control that can close during a drag. Verify that a new instance responds once and that ordinary resizing still works.
