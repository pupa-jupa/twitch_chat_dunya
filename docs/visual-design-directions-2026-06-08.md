# Visual design directions - 2026-06-08

Scope: visual-only research for TwitchChatOverlay. No application code or production assets were changed.

## Current state observed

The product is a React/Vite/Tailwind single-file OBS chat overlay with a dense configurator, live/demo preview, URL-exported settings, style packs, scene profiles, message presets, special-event styling, and draggable raster/CSS chat-skin assets.

The current look is useful and feature-rich, but visually heavy in the default preview: violet Twitch accents, strong role colors, glow/shimmer/rainbow-capable event states, high-contrast text shadows, and decorative generated packs that lean ornamental, cozy, fantasy, floral, or iridescent. This is expressive, but not yet the sterile, modern, refined direction requested.

Design goal for the next visual pass: reduce decorative noise, preserve OBS readability, and move the system toward controlled neutral surfaces, precise typography, restrained accents, and lightweight assets that do not fight stream content.

## Design direction 1: Sterile Broadcast

Tone: clean broadcast graphics, transparent UI, surgical spacing, quiet confidence.

Best fit: gameplay scenes, high-motion backgrounds, creators who want chat visible without becoming a character skin.

Design-system proposal:

- Palette: near-black `#07080A`, carbon `#121418`, mist `#F4F6F8`, cool gray `#AEB7C2`, accent cyan `#7DD3FC`, alert amber `#F3C969`.
- Message surface: solid or very low-opacity glass, 6-8px radius, 1px border at 12-18% opacity, no noise, no pattern, no animated gradient.
- Typography: keep body at 15-16px minimum; use a cleaner non-playful face. Current supported fonts make `Open Sans` or `Inter` the safest immediate choice, but a future asset/style pass should consider `IBM Plex Sans`, `Suisse-style grotesk`, or `Aptos` if bundled locally.
- Username: no gradient, no pill by default; use color-corrected Twitch color with muted saturation. For roles, add a 2px left rail rather than glow.
- Motion: `fadeIn` or subtle `slideUp`, 180-260ms, no particles, no shimmer except high-value events.
- Recommended config shape:
  - `sceneProfile: gameplay`
  - `stylePack: softStudio` as the closest existing base, but darker and less soft
  - `visualAssetPack: none`
  - `layoutTemplate: compactLine` or `classicBubble`
  - `readabilityMode: safe`
  - `enableParticles: false`, `enableRainbowBorder: false`, `enableShimmer: false`

Asset plan:

- `bubble-skin`: optional hairline rounded rectangle with transparent center, exported as WebP/PNG but preferably replicated as CSS border.
- `message-ornament`: tiny role tick, dot, or bracket marker, 24-32px max, monochrome with optional accent tint.
- `chat-frame`: four subtle corner calibration marks, not a full ornamental frame.
- `divider`: 1px rule with a short center notch for ticker/horizontal mode.
- `nameplate`: compact rectangular broadcaster label for BRB/chatting scenes.

Integration notes:

- This direction should mostly be CSS/config presets; raster assets are optional. That lowers URL/data-URL risk and OBS GPU cost.
- It should become either a new `stylePack` plus optional `visualAssetPack`, or a starter recipe that composes existing settings without adding assets.

## Design direction 2: Gallery Glass

Tone: museum display case, pale glass, precise highlights, modern luxury without fantasy ornaments.

Best fit: just-chatting, art streams, calm layouts, scenes with dark or blurred backgrounds.

Design-system proposal:

- Palette: translucent smoke `rgba(248,250,252,0.14)`, ink `#E9EDF2`, graphite `#252A31`, pearl `#F7F3EA`, muted teal `#8DB9B2`, soft lilac `#C9B8E8`.
- Message surface: glass mode, 10-12px blur cap, 10-14px radius, subtle inner highlight, no grain unless opacity is below 16%.
- Typography: medium-weight body, username on separate line for `streamerCard`; avoid uppercase except labels.
- Username: neutral body text with a small accent underline. Avoid full-name gradients; they currently read more "event premium" than sterile.
- Events: use compact labels with quiet tint. Hero events should be disabled or limited to massgift/high bits.
- Motion: opacity/vertical drift only. Reduced motion should be visually acceptable, not a degraded state.
- Recommended config shape:
  - `sceneProfile: chatting`
  - `stylePack: botanicalGlass` as current closest base, but with `messageBackgroundNoise: false`
  - `visualAssetPack: sageGlass` only if the ornament opacity is lowered and frame size is constrained
  - `chatFrameStyle: glass`, `chatFrameOpacity: 12-18`
  - `messageDecorationOpacity: 35-55`, `chatFrameDecorationOpacity: 32-50`

Asset plan:

- `bubble-skin`: transparent rounded glass contour with one diagonal specular edge, no flowers, no pearls, no large asymmetry.
- `message-ornament`: small frosted tab or beveled lozenge, not a pendant.
- `chat-frame`: minimal corner glass caps; no full rectangle unless used in BRB.
- `nameplate`: frosted capsule with two tiny anchors.
- `divider`: thin translucent line with a short highlight glint.

Integration notes:

- Existing generated `sage-glass` is closest but still ornate. It can be used as inspiration, not as the final sterile target.
- Backdrop blur and glass can be expensive in OBS; diagnostics already warn for blur above 12, particles, and animated gradients. Keep blur <= 10 and avoid animated assets.

## Design direction 3: Editorial Mono

Tone: premium magazine captions, restrained ink, strong hierarchy, almost no decoration.

Best fit: creators who want elegant chat as text design rather than a UI widget.

Design-system proposal:

- Palette: warm paper `#F3F0E8`, black ink `#161616`, taupe `#8A8175`, rule gray `#C8C1B8`, accent red-clay `#A85E50` or blue-black `#243447`.
- Message surface: no full bubble for compact mode, or paper chip at 90-94% opacity for card mode.
- Typography: current `Georgia` in `editorialInk` works as a direction but may feel old-fashioned. A future local font bundle could use a modern serif for names and a neutral sans for body.
- Username: separate line or inline bold, no pills, no gradients.
- Events: use labels as text/rules, not badges with icons. Role styles should be low intensity.
- Motion: `fadeIn`, 200ms, no bounce/pop.
- Recommended config shape:
  - `sceneProfile: gameplay` or `horizontal`
  - `stylePack: editorialInk`
  - `visualAssetPack: neutral` initially, later replace with new editorial mono assets
  - `layoutTemplate: compactLine` for gameplay, `streamerCard` for chatting
  - `reducedMotion: true`

Asset plan:

- `bubble-skin`: thin paper edge / rule set, no image required for MVP.
- `message-ornament`: small vertical rule cap or square index marker.
- `chat-frame`: optional margin ruler/crop mark set.
- `nameplate`: editorial lower-third label.
- `divider`: typographic rule, 1-2px, reusable in ticker.

Integration notes:

- This direction is the lowest-risk to integrate because it can reuse existing `editorialInk`, `minimalInk`, and CSS border mechanics.
- Main risk is readability on bright scenes; use `readabilityMode: safe` or a subtle dark backing when `bubbleBackgroundMode: none`.

## Concrete asset generation plan

Generate one new sterile asset family first, not three. Recommended first family: `sterile-broadcast`, because it is the most generally useful and has the lowest integration cost.

Target folder shape should mirror existing generated packs:

```text
src/assets/chat-skins/generated/sterile-broadcast/
  source-sheet.png
  source-sheet-alpha.png
  chat-frame.png
  chat-frame.webp
  bubble-skin.png
  bubble-skin.webp
  message-ornament.png
  message-ornament.webp
  nameplate.png
  nameplate.webp
  divider.png
  divider.webp
  corner-cluster.png
  corner-cluster.webp
```

Required art constraints:

- Transparent exports, WebP plus PNG.
- No embedded text in raster assets.
- No full opaque bubble fills; leave center transparent so text remains controlled by CSS.
- Maximum ornament visual footprint: 48px in-app default, but source can be larger for scaling.
- Avoid flowers, bows, pearls, moons, crystals, kawaii details, heavy gold trim, rainbow iridescence, and broad gradients.
- Prefer simple linework, frosted panels, crop marks, notches, ticks, hairline brackets, and subtle surface highlights.
- Asset alpha should be clean at 1x OBS scale against dark, bright, chroma, noisy, and game preview backgrounds.

Suggested prompt brief for image generation:

> Create a transparent PNG asset sheet for a sterile modern OBS Twitch chat overlay. Include six separate UI ornaments on a flat chroma-key background: a hairline rounded chat frame, a transparent message bubble border, a small message marker, a compact nameplate frame, a thin divider rule, and a corner calibration cluster. Style: refined broadcast design, frosted graphite glass, precise thin lines, subtle cyan-gray highlights, premium minimal interface, no text, no characters, no flowers, no fantasy ornament, no gold, no glow-heavy effects.

After generation:

- Process chroma key to alpha.
- Crop into the six standard slots.
- Export PNG and WebP.
- Update `src/assets/chat-skins/generated/manifest.json`.
- Add imports and pack values in `src/utils/chatSkinAssets.ts`.
- Add the pack option label in `VISUAL_ASSET_PACK_OPTIONS`.
- Add tests that pack application resets drag offsets and maps custom URLs correctly.

## Design-system additions for future implementation

Recommended new names:

- `stylePack: sterileBroadcast`
- `stylePack: galleryGlass`
- `stylePack: editorialMono`
- `visualAssetPack: sterileBroadcast`
- optional starter recipe: `broadcast`

Recommended setting defaults for a sterile preset:

```json
{
  "stylePack": "sterileBroadcast",
  "visualAssetPack": "none",
  "messageStylePreset": "classic",
  "bubbleBackgroundMode": "solid",
  "messageBg": "#090B0F",
  "messageBgOpacity": 72,
  "textColor": "#F4F6F8",
  "customUsernameColor": "#9AC7D8",
  "messageBorderColor": "rgba(174,183,194,0.22)",
  "messageBorderWidth": 1,
  "messageBorderLeft": false,
  "messageBorderRadius": 7,
  "messagePadding": 9,
  "messageShadow": "none",
  "textShadow": "dark",
  "textGlowIntensity": 0.55,
  "messageBackgroundNoise": false,
  "messagePattern": "none",
  "animatedGradient": false,
  "nicknameGradient": false,
  "enableParticles": false,
  "enableRainbowBorder": false,
  "enableShimmer": false,
  "roleStyleIntensity": "low",
  "motionPreset": "soft",
  "animationIn": "fadeIn",
  "animationSpeed": 220
}
```

## Integration risks

- Type unions are explicit. Adding `stylePack` or `visualAssetPack` requires updating `OverlayConfig` types, option arrays, pack maps, and tests together.
- URL export serializes every config field. New pack values must remain short and stable; uploaded data URLs can make OBS URLs too large.
- Generated pack assets are currently wired as `custom` URLs inside visual packs. This works, but every new pack increases bundle size because assets are imported into the app.
- `bubbleSkinPreset: custom` uses `background-size: 100% 100%`; ornate bubble art can distort. Sterile bubble skins should be border-like and stretch-tolerant.
- `smsBubble` mirrors decorations and uses protruding badges. Any new message ornament must be tested in both mirrored and normal positions.
- Glass styles rely on `backdrop-filter`; OBS/browser performance can degrade if combined with particles, animated gradients, shimmer, and many messages.
- Some current CSS effects use strong `!important` special-event classes. Sterile presets must explicitly disable or tone down `enableShimmer`, `enableRainbowBorder`, and role/card effects to avoid visual clashes.
- Current default fonts are loaded from Google Fonts. OBS/offline/local-file use can fail or delay fonts; a refined direction should either tolerate fallback fonts or bundle local font assets.
- The configurator UI itself is dark/violet and visually separate from sterile output. A future full UI refresh should distinguish "configurator chrome" from "overlay style", otherwise the user may expect the configurator to preview the same sterile design language.

## Files reviewed

- `README.md`
- `package.json`
- `src/App.tsx`
- `src/index.css`
- `src/components/ConfiguratorV2.tsx`
- `src/components/ChatOverlay.tsx`
- `src/components/ChatMessage.tsx`
- `src/types/chat.ts`
- `src/utils/chatSkinAssets.ts`
- `src/utils/overlayConfigTools.ts`
- `src/utils/messageStyleEngine.ts`
- `src/utils/configuratorModel.ts`
- `src/assets/chat-skins/generated/README.md`
- `src/assets/chat-skins/generated/manifest.json`
- `src/assets/chat-skins/generated/obs-pack-contact-sheet.png`
- `output/playwright/qa-v2-start-desktop.png`

## Files changed

- `docs/visual-design-directions-2026-06-08.md`
