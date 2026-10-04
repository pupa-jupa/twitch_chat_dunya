# Performance stability and OBS deployment design

Date: 2026-07-28

## Goal

Eliminate the confirmed browser memory and CPU growth at its source, restore continuous preview updates while dragging sliders or the native color picker, and document a production OBS workflow that does not require the development server to remain running.

## Confirmed causes

### Kiku SVG instance growth

Kiku currently injects both Illustrator sources into an inline SVG sprite and renders every card through two `<use>` instances: one for the card and one for its role marker. Chromium expands each `<use>` into a large internal SVG shadow tree.

Measured in the development build:

- the ordinary preview used about 430 DOM nodes;
- 15 Kiku cards used about 94,000 DOM nodes;
- after 200 message replacements, 15 visible cards remained but the DOM counter reached about 181,000 nodes after forced garbage collection;
- private browser memory grew from about 780 MB to 954 MB;
- those 200 replacements took about 92 seconds.

The same Illustrator SVG referenced as an external SVG `<image>` was parsed once and shared. Thirty SVG image elements used about 6,600 nodes. After 200 replacements the counter remained stable (6,624 before and 6,604 after).

### Infinite default animations

The paused ordinary preview consumed roughly 55% of one CPU core during a ten-second sample. System reduced-motion only lowered this to about 42% because the animated `.gift-legendary::before` pseudo-element remained active. Disabling animations, including pseudo-elements, reduced the measured CPU delta to zero during the same sample.

### Control update architecture

Range and color inputs currently avoid expensive preview renders by keeping a local draft and committing only after pointer release, blur, or native picker close. This hides the rendering cost but creates delayed feedback. It does not address the SVG instance growth or uncontrolled animation work.

### Local production URL

The configurator currently builds the overlay URL from `window.location.origin` and `window.location.pathname`. For a page opened through `file:///`, `window.location.origin` is `null`, so the generated production URL is invalid.

## Design

### 1. Shared external Illustrator resources

The original SVG files remain the authoritative artwork and remain vector assets.

- Import the message and overlay SVG files as resource URLs, not `?raw` strings.
- Remove the inline sprite, `dangerouslySetInnerHTML`, symbols, and Kiku artwork `<use>` instances.
- Render artwork through SVG `<image href={assetUrl}>` elements inside the existing SVG coordinate system.
- Preserve all existing view boxes, masks, line-card crops, role-marker crops, `foreignObject` geometry, opacities, and accessible labels.
- Continue using the mask that removes the template marker before placing the role-specific marker crop.
- Let Vite inline the resource into the single production HTML during `npm run build`.

This retains Illustrator fidelity while allowing Chromium to parse and cache one shared image resource instead of cloning thousands of SVG nodes per card.

### 2. Frame-coalesced real-time controls

Controls update the preview continuously again.

- A reusable frame coalescer retains the newest pending value and emits at most once per animation frame.
- Range inputs schedule the current value from every `input`/React `onChange` event.
- Native color picker movement schedules every valid color in the same way.
- The text color field keeps a local draft so partial invalid hexadecimal input remains editable; every valid value updates the preview in real time.
- Pointer release, blur, Enter, or picker completion flushes the newest value immediately.
- Unmount cancels any pending animation frame.

The control itself therefore remains responsive at input speed, while the expensive preview receives no more updates than the browser can paint.

### 3. Render-path reductions

- Memoize resolved effective configuration, diagnostics, and the generated overlay URL.
- Avoid native event-listener effects for color input; use React events and the shared frame coalescer.
- Retain the current bounded message arrays.
- Do not defer preview changes until interaction completion.

### 4. Timer, pointer, and socket lifecycle

- Track and cancel both the hide timer and its follow-up animation timer in each message.
- Ensure decoration drag listeners are removed on pointer up, pointer cancel, lost capture, and component unmount.
- Associate each Twitch keep-alive interval with its own socket, clear it before reconnect, and prevent an old socket's `onclose` from clearing a newer socket's interval.
- Stop the configurator demo scheduler while the document is hidden and resume with one scheduler when visible.
- Clear copied-state timers on replacement and component unmount.

### 5. Animation CPU limits

- Legendary gift and platinum Bits effects use a finite iteration count instead of running for the lifetime of the message.
- Explicit user-selected animated gradients and rainbow effects may remain continuous.
- Both the config reduced-motion mode and `prefers-reduced-motion` disable animations and transitions on elements and their `::before`/`::after` pseudo-elements.
- README recommends 30 FPS for the OBS Browser Source unless the user explicitly needs 60 FPS animation.

### 6. File-safe overlay URLs

Introduce one URL builder shared by the configurator and the Open Overlay action.

- Start from the full current `location.href`.
- Remove existing search and hash parts.
- Add every effective configuration value plus `mode=overlay` through `URL.searchParams`.
- Preserve valid `http:`, `https:`, and `file:` schemes.
- Opening the production `dist/index.html` therefore produces a valid `file:///.../dist/index.html?...` URL.

### 7. README production and development workflows

The README will clearly distinguish two modes.

#### Recommended production mode

1. Run `npm install` once and `npm run build` after code changes.
2. Keep the generated `dist/index.html` in a stable directory.
3. Open that file in a normal browser, configure the chat, and copy the generated overlay URL.
4. In OBS, add a Browser Source, leave **Local file** disabled, and paste the complete `file:///.../index.html?...` URL into the URL field so query parameters are retained.
5. Set Width and Height to the exact preview canvas dimensions shown by the configurator: for example Kiku transparent `950×790` or Kiku room `1920×1080`.
6. Enable **Shutdown source when not visible** to unload inactive scenes.
7. Leave **Refresh browser when scene becomes active** disabled normally; use refresh only when a deliberate reset/reconnect is wanted.
8. Use custom frame rate 30 FPS by default and 60 FPS only when required.

Neither `npm run dev`, a terminal, nor an open Chrome tab is needed during the stream. OBS loads the self-contained HTML itself. If the file is moved, the Browser Source URL must be updated.

#### Development mode

1. Run `npm run dev`.
2. Configure the overlay at the printed localhost address.
3. If OBS uses a `http://127.0.0.1:5173/...` URL, the dev-server terminal must remain running for the entire stream or test.
4. The Chrome configurator tab may be closed after the URL is copied.
5. Development mode is for iteration and debugging, not the recommended streaming deployment.

#### Optional production HTTP mode

`npm run build` followed by `npm run preview -- --host 127.0.0.1` serves the production build over localhost. In this mode the preview-server terminal must remain running. This is an alternative for environments that disallow `file:///` Browser Source URLs.

## Error handling and compatibility

- If the file URL cannot be constructed, the configurator must not produce a `null/...` URL.
- Existing HTTP development URLs must retain their current query format.
- Existing Kiku rendering geometry and all non-Kiku presets must remain visually unchanged.
- The live Twitch connection still uses the same anonymous read-only IRC protocol.
- The production file remains a single self-contained HTML artifact.

## Verification

### Automated tests

- Kiku rendering contains external SVG `<image>` resources and no raw sprite or artwork `<use>` clones.
- Existing Kiku masks, crops, role markers, line templates, room mode, and transparent mode remain present.
- Frame coalescer emits only the latest value once per frame, flushes the final value, and cancels on disposal.
- Range and color control source paths use continuous frame-coalesced updates rather than release-only commits.
- URL builder produces correct HTTP and Windows `file:///` URLs.
- Timer/socket cleanup helpers cover replacement and unmount.
- Reduced-motion CSS includes pseudo-elements.
- Full test suite and production build pass.

### Browser verification

- Side-by-side screenshots of Kiku transparent and room modes match the pre-change geometry.
- A 200-message Kiku churn test keeps visible card count bounded and keeps post-GC DOM nodes near the external-image baseline rather than growing toward 100,000+.
- Heap, DOM counter, browser working set, and CPU samples are recorded before and after churn.
- Continuous range and color movement visibly changes the preview during the interaction.
- A paused ordinary preview no longer consumes sustained CPU from default infinite premium animations.
- The built HTML opens as a production artifact and generates a valid file URL with `mode=overlay` and all selected settings.

## Acceptance criteria

- No release-only slider or color-picker behavior remains.
- Kiku artwork remains vector-based and uses the original Illustrator source.
- After 200 message replacements, current DOM node count remains bounded and does not grow by tens of thousands after forced GC.
- Default paused preview has no sustained premium-animation CPU loop.
- No identified timers, pointer listeners, or ping intervals survive their owning component/socket lifecycle.
- README gives complete, non-contradictory dev, local production, HTTP production, and OBS steps.
- The recommended production workflow requires no running dev server during a stream.
