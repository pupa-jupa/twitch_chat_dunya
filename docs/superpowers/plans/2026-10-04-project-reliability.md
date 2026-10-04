# TwitchChatOverlay: Implementation Plan

> **For agentic workers:** use independent delegated tasks with bounded file ownership; use systematic-debugging and test-driven-development for behavior changes, and requesting-code-review before integrating.

**Goal:** preserve the project in a private repository, map it, and repair confirmed end-to-end reliability and usability defects.

**Architecture:** keep React/Vite single HTML output. Move IRC/session ownership into testable modules; normalize untrusted config inputs centrally; use a pure reducer for configuration transitions.

**Tech Stack:** React 19, TypeScript 5.9, Vite 7, Tailwind 4, Vitest 4, npm, anonymous Twitch IRC over WebSocket.

**Spec:** `../specs/2026-10-04-project-reliability-design.md`.

## Global constraints

- Existing client/OBS product and artist artwork remain the product boundary.
- No OAuth/backend required for the existing read-only chat.
- npm is the sole package manager; preserve major versions. Verified compatible security updates: Vitest 4.1.11 and transitive Nano ID 3.3.19.
- Runtime output is `dist/index.html`; generated logs/tooling/dependencies stay outside Git.
- Subagents use gpt-6.1-sol and explicit task-appropriate reasoning.

## Task 1: source preservation and baseline

- [x] Create `Le-Who/twitch_chat` with private visibility, initialize main/origin, ignore local output and secrets.
- [x] Commit and push the original sources as `a798844` before behavior edits.
- [x] Read source/config/tests/scripts/assets/docs; run baseline tests/typecheck/build. Baseline: 152 tests green, two TypeScript errors.

## Task 2: IRC decoder and session lifecycle

Files: `src/hooks/useTwitchChat.ts`, `src/utils/twitchIrc.ts`, `src/utils/twitchChatClient.ts`, their tests.

Consumes: `ChatMessage`/BOTS. Produces: `createTwitchChatClient(options,onChange,dependencies?)`, session connect/disconnect/updateOptions/dispose/getSnapshot/setMessages; `parseIRCLine`, `toChatMessage`.

- [x] Reproduce clear-all, localized login timeout, duplicate ID, option reconnect, missing reconnect and event metadata.
- [x] Red-run protocol and controllable socket/timer tests; implement bounded history and dedupe, joined status, capped retry, deadlines/watchdog, cleanup, native events.
- [x] Verify focused tests and actual anonymous JOIN/PONG without sending chat content.

## Task 3: config boundary and workspace behavior

Files: `normalizeOverlayConfig.ts`, `cssColor.ts`, `OverlayPage.tsx`, `configuratorModel.ts`, `configuratorPersistence.ts`, `ConfiguratorV2.tsx`, associated tests.

Consumes: unknown URL/JSON/storage; defaults/preset maps. Produces: normalized `OverlayConfig`, atomic config/snapshot state and safe persistence/clipboard result.

- [x] Red-run invalid URL presets/types/bounds/channel and StrictMode/Kiku/recipe tests.
- [x] Normalize inputs before preset dispatch; preserve explicit overrides and compatible URL exports.
- [x] Keep Kiku snapshot through switching, saving and reload; distinguish partial operational import from explicit workspace replacement.
- [x] Add manual clipboard/import paths and accessible controls; flush autosave on pagehide.

## Task 4: renderer and responsive preview

Files: `ChatOverlay.tsx`, `ChatMessage.tsx`, `DemoMessages.ts`, `resourceLifecycle.ts`, `messageStyleEngine.ts`, `kikuPreset.ts`, `index.css`, tests.

- [x] Red-run collapsed-message identity/event isolation, Unicode positions, preview scale and CSS color regressions.
- [x] Use latest ID for updated aggregates; keep event cards separate; align code point offsets across demo, flags and Kiku chunks.
- [x] Convert drag screen delta to canvas delta; share color opacity behavior; make the mobile page scroll with a usable preview.
- [x] Remove unreferenced legacy Configurator and fix metadata/favicon.
- [x] Verify real browser desktop/mobile, transitions, import/copy, pointer hit testing and production HTML over HTTP; collect screenshots/QA evidence. Direct file navigation was blocked by browser automation, so file/OBS runtime is explicitly unverified.

## Task 5: build, docs and final integration

Files: package/lock, extractor declaration, `.github/workflows/ci.yml`, README, `docs/*`, generated asset README.

- [x] Fix baseline extractor TypeScript failure; enforce typecheck before build; remove stale pnpm lock; add locked-install CI and HTML artifact.
- [x] Write current project map, developer/test/deployment contracts, complete config reference and asset provenance/pipeline limits.
- [x] Independent review, resolve meaningful findings; run clean npm install, full tests/typecheck/build and diff checks. Final local result: 28 files / 266 tests PASS; reference check PASS; single HTML 5,337,048 bytes.
- [x] Commit/push final work; verify private remote, clean working tree and CI outcome. Implementation `c3abab4`; GitHub CI run `37200965552` passed on Ubuntu / Node 22 and uploaded the HTML artifact. Direct file/OBS runtime and the unpatched dev-only braces advisory are documented limitations.
