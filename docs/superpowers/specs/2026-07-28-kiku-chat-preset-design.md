# Kiku chat preset design

Date: 2026-07-28

## Goal

Add the artist's pastel cat-themed chat design as a new `Kiku` preset without changing or replacing any existing preset. The preset must work as a transparent OBS chat and may optionally reproduce the complete 1920x1080 room scene from the Illustrator artboard.

The supplied Illustrator file contains one 1920x1080 artboard with separate optional-content layers named `ОВЕРЛЕЙ`, `ЧАТ`, and `англ для показа`. This permits an exact export of the room/frame composition while the live message content remains implemented as responsive HTML, CSS, and SVG.

## Product behavior

### Preset identity

- Add `kiku` as a new theme value and expose it as `Kiku` in the configurator.
- Keep the current `kawaii` theme and every other theme, style pack, asset pack, starter recipe, and layout behavior unchanged.
- Selecting another theme exits Kiku mode normally.
- Loading `theme=kiku` from a URL activates Kiku mode even when the URL contains stale or conflicting visual parameters.

### Scene modes

Kiku supports two scene modes:

1. `transparent`: the default. Only the chat frame, cat-tail and paw motifs, botanical decoration, title plate, and live messages are rendered over a transparent page.
2. `room`: the complete artist scene is rendered as a 1920x1080 backdrop. The live chat is positioned over the blank chat panel in the same place as the source artboard.

The room asset is exported from the `ОВЕРЛЕЙ` layer without the sample chat messages. It is responsive within the browser source using a contained 16:9 composition. Non-16:9 sources letterbox the composition rather than crop it.

### Live chat composition

- Messages form a single left-aligned vertical stack, matching the source design.
- Each message uses a pale periwinkle rounded bubble with a light inset border and restrained lilac glow.
- A compact pink nameplate overlaps the upper-left edge. It displays the real Twitch display name; existing Twitch badges remain available next to the name.
- Leaves, flowers, paw marks, and a small botanical flourish decorate the nameplate and lower-right bubble edge.
- Moderator, VIP, subscriber, and broadcaster state may adjust small decorative accents, but must not replace the display name or introduce the existing premium-card visual effects.
- Text wraps naturally, long words remain safe, Twitch emotes render inline, and the bubble grows vertically for long messages.
- The frame and ornaments scale with the chat region while the message text remains legible.

## Configuration model

### New fields and values

- `theme`: add `kiku`.
- `layoutTemplate`: add `kikuChat` so the renderer has an explicit, testable layout branch.
- `kikuSceneMode`: add `transparent | room`, defaulting to `transparent`.
- `kikuFrameOpacity`: add a percentage control for the cat frame and large ornaments.
- `kikuDecorationOpacity`: add a percentage control for message-level botanical decorations.

The Kiku theme defaults set a faithful palette, typography, spacing, animation, canvas size, and layout. Selecting the `room` mode sets or recommends a 1920x1080 preview canvas. Transparent mode remains suitable for a compact OBS browser source.

### Supported user controls

Kiku deliberately honors these existing settings:

- connection, filtering, badges, emotes, link handling, and message lifetime;
- maximum message count, direction, anchor, safe-area offsets, and maximum message width;
- font family, body font size and weight, line height, letter spacing, text color, and username size/weight;
- message padding, gap, animation in/out, animation speed, and reduced motion;
- Kiku scene mode, frame opacity, and decoration opacity.

These controls are shown in the configurator while Kiku is active. Kiku-specific controls appear together in a clearly labelled section.

### Isolation from conflicting settings

Create a pure `resolveEffectiveOverlayConfig` normalization step that runs after URL parsing and before preview or overlay rendering. When `theme !== 'kiku'`, it returns the configuration unchanged. When `theme === 'kiku'`, it preserves supported fields and forces incompatible visual fields to safe Kiku values.

The forced values cover at least:

- `layoutTemplate: kikuChat` and a non-bento vertical layout;
- no foreign style pack, visual asset pack, bubble skin, message decoration, or chat-frame decoration;
- no tilt, particles, shimmer, rainbow border, animated gradient, background pattern/noise, foreign nickname gradient, or custom message accent treatment;
- no existing subscriber, moderator, broadcaster, Bits, hero-event, or premium-card skin overrides;
- no conflicting glass/backdrop or raster bubble treatment.

Normalization is the final step after explicit URL values are merged, so parameters such as `theme=kiku&visualAssetPack=auroraLoft&enableShimmer=true` still render the Kiku design. The same resolver is used for the configurator preview and exported overlay URL to prevent preview/OBS differences.

Irrelevant controls are hidden or disabled with a short explanation while Kiku is active. Their stored values are not destroyed, so switching away from Kiku does not unexpectedly erase a user's configuration.

## Components and assets

- Add a focused Kiku preset/resolver module containing defaults, supported fields, and conflict normalization.
- Add a Kiku frame component for the transparent cat panel, title plate, tail, paws, vines, and flowers. Use CSS and inline SVG so the frame scales cleanly and remains compatible with the single-file build.
- Add a Kiku message component or isolated branch in `ChatMessage` for the bubble, nameplate, role accents, text, badges, emotes, and event labels.
- Export an optimized 1920x1080 WebP room background from the artist's `ОВЕРЛЕЙ` layer and keep the diagnostic source render outside the production bundle.
- Add the room backdrop at the overlay-page level, behind `ChatOverlay`, so transparent mode remains truly transparent.
- Add Kiku settings to the existing configurator rather than creating a separate application screen.

## Data flow

1. The user selects Kiku or opens an overlay URL with `theme=kiku`.
2. Theme application loads faithful Kiku defaults while preserving operational settings such as channel and filters.
3. URL parsing merges explicit values, then the effective-config resolver neutralizes incompatible Kiku fields.
4. Both the configurator preview and OBS overlay consume the same effective configuration.
5. The overlay page selects transparent or room background composition.
6. The chat renderer selects the `kikuChat` frame and message branch and renders live Twitch data.

## Error and compatibility behavior

- If the room backdrop fails to load, the chat continues on a transparent background.
- Existing URLs without Kiku fields parse exactly as before.
- Old Kiku URLs missing new fields receive defaults from `DEFAULT_CONFIG`.
- Invalid scene-mode query values fall back to `transparent` through config normalization.
- Reduced-motion mode removes nonessential decorative motion.
- The Kiku renderer must not require network-loaded artwork; all visual assets are bundled.

## Testing

Use test-driven development for all production changes.

Unit tests must demonstrate:

- selecting Kiku produces its dedicated layout and defaults;
- existing themes and packs retain their previous outputs;
- supported user settings survive effective-config normalization;
- every listed conflicting visual parameter is neutralized in Kiku mode;
- non-Kiku configurations pass through unchanged;
- URL parsing applies Kiku isolation after explicit conflicting values;
- Kiku scene-mode parsing and invalid-value fallback work;
- the room and transparent overlay branches are selected correctly.

Browser verification must cover:

- transparent chat at a compact OBS size;
- full room composition at 1920x1080;
- normal, moderator, VIP, subscriber, and broadcaster messages;
- short, multiline, long-word, emote, and event content;
- configurator controls and live preview consistency;
- switching from Kiku to an existing preset and back;
- production build and single-file output.

## Acceptance criteria

- `Kiku` appears as a new preset and no existing preset is removed or visually changed.
- The transparent chat visibly matches the supplied design's cat frame, pastel palette, message shapes, nameplates, and botanical/paw decorations.
- The optional room mode reproduces the supplied 1920x1080 composition without sample messages baked into the chat region.
- Conflicting visual URL/config parameters cannot alter the Kiku identity.
- Relevant customization controls work and irrelevant controls do not mislead the user.
- Preview and OBS output use the same effective settings.
- Tests and production build pass with no new warnings.
