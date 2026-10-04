# Chat Overlay Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand TwitchChatOverlay into a broader OBS chat identity builder with layout templates, scene profiles, role/event rules, readability guards, filters, composition controls, and config sharing.

**Architecture:** Keep the app single-file and URL-configured. Add small config engines under `src/utils` for style packs, scene profiles, content transforms, and diagnostics; keep React components focused on rendering and controls.

**Tech Stack:** React 19, Vite, Tailwind CSS, TypeScript, Vitest.

---

### Task 1: Test New Config Engines

**Files:**
- Create: `src/utils/overlayConfigTools.test.ts`
- Modify: `src/utils/messageStyleEngine.test.ts`

- [x] Write failing Vitest coverage for scene profile application, style pack application, link filtering, diagnostics, and URL parser coverage.
- [x] Run `npm test -- src/utils/overlayConfigTools.test.ts` and confirm RED before implementation.

### Task 2: Extend Config Schema

**Files:**
- Modify: `src/types/chat.ts`
- Modify: `src/components/OverlayPage.tsx`

- [ ] Add config fields for layout templates, scene profiles, chat frame, density, username pill/color correction, role/event styles, motion, emote/badge presentation, readability, filters, and diagnostics.
- [ ] Add defaults that preserve the current visual output.
- [ ] Parse every new field from URL query params.

### Task 3: Implement Utility Engines

**Files:**
- Create: `src/utils/overlayConfigTools.ts`
- Modify: `src/utils/messageStyleEngine.ts`

- [ ] Implement `applySceneProfile`, `applyStylePack`, `sanitizeMessageText`, `buildConfigDiagnostics`, `getMessageDisplayFlags`, and style helpers.
- [ ] Keep the functions pure and directly testable.

### Task 4: Integrate Runtime Rendering

**Files:**
- Modify: `src/components/ChatOverlay.tsx`
- Modify: `src/components/ChatMessage.tsx`
- Modify: `src/index.css`

- [ ] Add chat frame and anchor composition.
- [ ] Add layout template behavior and message density.
- [ ] Add content filters, link handling, mention highlighting, badge/emote modes, event templates, staggered reveal, reduced motion, and role accents.

### Task 5: Add Configurator Controls

**Files:**
- Modify: `src/components/Configurator.tsx`

- [ ] Add controls for style packs, scene profiles, layout templates, frame, readability, filters, badges/emotes, events, roles, and power-user import/export/diagnostics.
- [ ] Keep existing quick workflow intact: configure, preview, copy URL.

### Task 6: Verify And Document

**Files:**
- Modify: `README.md`

- [ ] Document new grouped feature set and core URL parameters.
- [ ] Run `npm test`, `npx tsc --noEmit`, `npm run build`, and Browser QA against the configurator flow.
