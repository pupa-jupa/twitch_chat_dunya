# Kiku workspace implementation plan

**Goal:** исправить вылет и дать одну рабочую страницу с применяемыми настройками и редактированием композиции Kiku.

**Architecture:** выделить общие UI controls и KikuSettingsPanel из V2; сохранить config reducer и normalizer. Component transforms живут в Kiku renderers, editable composition API передаётся только preview. Emote fallback — React component state.

**Spec:** `../specs/2026-10-07-kiku-workspace-design.md`.

## Задачи и владельцы

- [x] Root: воспроизвести CDN error → showEmotes=false → removeChild/empty app; read-only capability review нашёл opacity/emote/CSS/locked-control несовпадения.
- [x] Renderer: failing createRoot regression → React-owned emote fallback; совместить mentions/body emphasis с emote token rendering.
- [x] Composition: numeric defaults/normalization/URL; shared target metadata and cleanup; frame/chat/card transforms; supported effects actually rendered.
- [x] Root UI: failing workspace tests → shared controls, switch geometry, единая Kiku page, numeric/edit/reset и исправленные ограничения; одинаковые demo/live filters.
- [x] Root integration: forward editor API; regenerate reference; browser every switch/effect, failed CDN, zoomed drag, scenes, JSON/URL, responsive; review and full verification.
- [x] Documentation/integration: обновить актуальные контракты и предыдущий отчёт; commit/push и remote CI. Реализация `9089a9e`, CI run `37553980147` success; 33 suites / 289 tests, typecheck, reference и single HTML build проходят.

Root owns ConfiguratorV2/controls/panel/index.css/ChatOverlay wiring/package files. Renderer owns emote portion ChatMessage + tests. Composition owns Kiku components/model/types/normalizer + tests. Shared ChatMessage forwarding добавляет root после уведомления renderer. Subagents gpt-6.1-sol high: reconciliation, SVG transforms и независимое cross-layer review; документация medium после реализации.
