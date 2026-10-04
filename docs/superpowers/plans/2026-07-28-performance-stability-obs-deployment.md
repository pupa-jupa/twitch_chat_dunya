# Performance stability and OBS deployment implementation plan

**Design:** `docs/superpowers/specs/2026-07-28-performance-stability-obs-deployment-design.md`

## 1. Lock the Kiku external-resource contract (TDD)

- Update `src/components/KikuRendering.test.tsx` so the rendered Kiku frame and message cards require SVG `<image>` elements whose `href` values point at the original Illustrator resources.
- Assert that rendered output contains no inline Kiku sprite, `dangerouslySetInnerHTML` payload, artwork symbols, or artwork `<use>` clones.
- Keep the existing geometry assertions for the frame view box, message-template crops, masks, role markers, transparent canvas, and room canvas.
- Run the focused test and confirm it fails because the current renderer still emits inline symbols and `<use>` instances.
- Change `KikuFrame.tsx` and `KikuMessage.tsx` to import the Illustrator SVG files as resource URLs and place them with `<image>` while preserving the current coordinates, masks, crops, opacity controls, labels, and dynamic HTML text.
- Re-run the focused Kiku tests and production build before moving on.

## 2. Add a reusable frame coalescer and restore live controls (TDD)

- Add a focused test module for a small frame-coalescing primitive with injected `requestAnimationFrame`/`cancelAnimationFrame` functions.
- Cover newest-value wins, at-most-once-per-frame delivery, immediate final flush, and cancellation on disposal.
- Confirm those tests fail before adding the helper.
- Implement the helper in `src/utils/frameCoalescer.ts` with no React dependency.
- Add source/render tests proving range and color controls schedule valid values during every input event and flush on completion rather than committing only on pointer release or picker close.
- Refactor `InputRange` and `InputColor` in `ConfiguratorV2.tsx` to share the coalescer, keep editable local drafts, continuously preview valid values, flush the latest pending value on release/blur/Enter/change, and dispose their queued frame on unmount.
- Memoize the effective preview configuration, diagnostics, and overlay URL so input-rate updates do not repeat unrelated work.

## 3. Make overlay URLs valid for HTTP and local production files (TDD)

- Add URL-builder tests for localhost HTTP, HTTPS, POSIX-style file URLs, Windows `file:///C:/...` URLs, existing query/hash removal, encoded values, and `mode=overlay`.
- Confirm the file test fails because `location.origin` is `null` for local files.
- Implement a pure shared builder that starts from the complete current `location.href`, clears search/hash, and applies the effective configuration through `URL.searchParams`.
- Use the helper for the displayed/copied URL and the Open Overlay action.
- Preserve the existing HTTP query parameter contract and validate the generated URL through a built `dist/index.html` page.

## 4. Close message, drag, demo, copy, and socket lifecycles (TDD)

- Add focused tests around any extracted lifecycle helpers; use source-contract assertions only where browser resources cannot be represented reliably in the existing server test environment.
- In `ChatMessage.tsx`, track both hide timers, cancel both on replacement/unmount, and remove drag listeners on pointer up, pointer cancel, lost capture, and unmount.
- In `ConfiguratorV2.tsx`, clear replaced copied-state timers and pause the demo scheduler while the document is hidden, resuming with exactly one scheduler when visible.
- In `useTwitchChat.ts`, bind each ping interval to its owning WebSocket, clear it before reconnect, and prevent an old socket callback from mutating the current socket's keep-alive state.
- Exercise mount/unmount and replacement paths with focused tests before running the full suite.

## 5. Bound default animation CPU work (TDD)

- Add CSS contract tests requiring finite default iterations for legendary gift and platinum Bits effects.
- Require both configuration-driven and `prefers-reduced-motion` selectors to cover elements plus `::before` and `::after` pseudo-elements.
- Confirm the tests fail against the current uncovered pseudo-element animation.
- Change only default premium effects to finite iterations; preserve explicitly selected continuous rainbow/animated-gradient effects.
- Re-run CSS tests and sample a paused ordinary preview in Chromium to confirm no sustained premium-animation loop remains.

## 6. Rewrite deployment documentation

- Replace the contradictory quick-start/OBS sections in `README.md` with three explicit workflows: self-contained local production file (recommended), development server, and optional production preview server.
- State exactly which terminal/server must remain running in each mode and that a normal browser tab is never required after copying the URL.
- Document the full `file:///.../dist/index.html?...` OBS URL procedure with Local file disabled so query parameters are retained.
- Use the configurator's exact canvas recommendation rather than the old hard-coded `400×600`; include Kiku transparent `950×790` and room `1920×1080` examples.
- Recommend 30 FPS, Shutdown source when not visible enabled, and Refresh browser when scene becomes active disabled unless a deliberate reconnect/reset is wanted.

## 7. Browser and production verification

- Check the Playwright prerequisite and start a disposable local dev server.
- Capture Kiku transparent and room screenshots and compare their geometry with the pre-change reference/output artifacts.
- Drive at least 200 Kiku message replacements, force garbage collection when available, and record visible-card count and DOM-node count before and after.
- Exercise range and color changes and verify that the preview changes before interaction completion.
- Sample the paused ordinary preview after premium entry effects finish and record CPU/memory observations.
- Run `npm run build`, open the self-contained `dist/index.html`, and verify the copied URL preserves the `file:` scheme, all effective settings, and `mode=overlay`.
- Stop the disposable server and close the browser session.

## 8. Completion audit

- Run the complete `npm test` suite and record the exact passing count.
- Run a fresh `npm run build` and confirm the single-file artifact is produced.
- Re-read the approved design and check every acceptance criterion against a test, browser observation, or built-artifact inspection.
- Report any remaining gap explicitly; do not claim completion unless the full verification evidence is fresh.
