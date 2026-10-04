# Kiku chat preset implementation plan

**Design:** `docs/superpowers/specs/2026-07-28-kiku-chat-preset-design.md`

## 1. Establish baseline

- Run the existing unit suite and production build.
- Confirm the browser automation prerequisite is available.
- Record current preset behavior through existing tests before extending unions or defaults.

## 2. Add the Kiku configuration contract (TDD)

- Write failing tests for the new Kiku theme defaults, scene fields, supported-setting preservation, incompatible-setting isolation, and non-Kiku pass-through.
- Add `kiku`, `kikuChat`, and the Kiku configuration fields to `OverlayConfig` and `DEFAULT_CONFIG`.
- Implement a focused `kikuPreset` module with `KIKU_THEME_VALUES` and `resolveEffectiveOverlayConfig`.
- Wire the Kiku defaults into theme application without changing existing theme outputs.
- Re-run focused and full unit tests.

## 3. Make URL and preview behavior deterministic (TDD)

- Write failing URL parsing tests for conflicting Kiku parameters and invalid scene modes.
- Parse the new fields and apply effective-config normalization after explicit URL values.
- Use the same resolver for the configurator preview and generated overlay URL.
- Add pure scene-presentation helpers for transparent and room modes and test them before integrating UI.

## 4. Add production artwork

- Export the isolated `ОВЕРЛЕЙ` Illustrator layer at 1920x1080 without sample messages.
- Optimize it as a bundled WebP room backdrop.
- Verify the output dimensions and absence of the chat sample layer.

## 5. Build the Kiku live-chat renderer (TDD)

- Write failing server-render tests for Kiku frame landmarks and Kiku message semantics.
- Add scalable SVG/CSS motifs for the cat panel, title plate, tail, paws, vines, flowers, nameplate, and bubble ornaments.
- Add a dedicated Kiku frame branch to `ChatOverlay` and a dedicated Kiku message branch to `ChatMessage`.
- Preserve dynamic display names, Twitch badges, emotes, wrapping, events, reduced motion, and supported sizing controls.
- Re-run focused and full tests.

## 6. Adapt the configurator (TDD where logic is testable)

- Write failing tests for Kiku scene-control behavior and canvas recommendations.
- Add the separate `Kiku` theme option without altering existing options.
- Add Kiku controls for transparent/room mode, frame opacity, and message-decoration opacity.
- Surface which existing controls remain supported and hide incompatible visual sections while Kiku is active.
- Ensure switching away from Kiku retains stored non-Kiku values.

## 7. Browser verification and refinement

- Run the app and inspect the configurator in a real browser.
- Capture transparent Kiku chat at a compact OBS size and room mode at 1920x1080.
- Exercise short, long, role, emote, and event messages and preset switching.
- Compare captures to the supplied Illustrator artboard and refine spacing, scale, palette, and decoration placement.

## 8. Completion verification

- Run the complete unit suite.
- Run the production single-file build.
- Confirm new assets are bundled and existing presets remain selectable.
- Audit every acceptance criterion in the approved design against tests, runtime output, and screenshots.
