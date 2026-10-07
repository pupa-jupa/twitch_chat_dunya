# Разработка и проверка сборки

Проект — клиентское приложение React 19, TypeScript, Vite 7 и Tailwind CSS 4. Backend и база данных не нужны. Production-сборка содержит код, стили и импортированные локальные ресурсы в одном `dist/index.html`.

## Окружение и установка

Зависимости фиксируются в `package-lock.json`. Диапазон Node.js в `package.json`: `^22.12.0 || >=24.0.0`; CI использует Node 22. Требование Vite к Node 20.19+/22.12+ описано в [официальной документации](https://vite.dev/guide/). Проект выбирает Node 22.12+ или 24+, учитывая также engines установленного Vitest.

В корне репозитория:

```powershell
node --version
npm --version
npm ci
```

`npm ci` устанавливает зафиксированные версии и проверяет согласованность lockfile с `package.json`. Второй lockfile для pnpm удалён. Правила изменения зависимостей: [сборка и ассеты](../CODING_STANDARDS.md#сборка-и-ассеты).

## Команды

| Команда | Что выполняет |
| --- | --- |
| `npm run dev` | Запускает Vite dev server; адрес печатается в терминале |
| `npm run typecheck` | Запускает `tsc --noEmit` для исходников, тестов и Vite config |
| `npm test` | Запускает весь набор Vitest один раз |
| `npm run build` | Сначала проверяет TypeScript, затем собирает standalone HTML |
| `npm run check` | Запускает тесты, затем build с проверкой TypeScript |
| `npm run preview -- --host 127.0.0.1` | Обслуживает готовую production-сборку по HTTP |
| `npm run generate:kiku-assets` | Перегенерирует две SVG карточек из Kiku source SVG |
| `npm run docs:config` | Обновляет справочник конфигурации из TypeScript schema/defaults |
| `npm run docs:config -- --check` | Проверяет актуальность справочника без изменения файла |

Dev server обычно использует порт 5173, preview — 4173. Если порт занят, фактический адрес может отличаться; он отображается в выводе Vite. Dev и preview требуют работающего терминала, пока OBS получает их HTTP URL.

Пример focused и общего прогона; критерии выбора проверок находятся в [CODING_STANDARDS.md](../CODING_STANDARDS.md#проверка):

```powershell
npm test -- src/utils/kikuSvgExtraction.test.ts
npm run docs:config -- --check
npm run check
```

Имя focused test — пример существующего файла.

## Контракт сборки и справочника

`index.html` подключает `src/main.tsx`. Entry импортирует глобальные стили, локальный Comfortaa 700 и приложение; `App.tsx` выбирает конфигуратор или overlay по `mode=overlay`.

`vite.config.ts` подключает React, Tailwind и `vite-plugin-singlefile`, а также alias `@` для `src`. Singlefile plugin встраивает JS, CSS и импортированные ресурсы в HTML. Обычная сборка читает готовые ассеты и не запускает художественный экспорт или Kiku-генератор. Правила обновления производных SVG: [сборка и ассеты](../CODING_STANDARDS.md#сборка-и-ассеты).

Ожидаемый артефакт — `dist/index.html`, пригодный для переноса в постоянную папку и открытия через `file:///` или HTTP. Размер зависит от кода и ассетов; следующая сборка заменяет результат. Правила изменения артефакта находятся в том же [разделе стандартов](../CODING_STANDARDS.md#сборка-и-ассеты).

Самодостаточность файла относится к локальному коду и встроенным ассетам. Живой чат требует Twitch WebSocket; эмоуты — Twitch CDN. Глобальный CSS содержит Google Fonts import, а пользовательские URL ассетов могут обращаться к внешним серверам. Comfortaa 700 встроен локально. Критерии проверки сетевых ограничений и fallback шрифтов: [проверка](../CODING_STANDARDS.md#проверка).

`scripts/generate-config-reference.mjs` использует TypeScript AST для чтения `OverlayConfig` и `DEFAULT_CONFIG` из `src/types/chat.ts` и генерации `docs/CONFIG_REFERENCE.md`. Режим `--check` обнаруживает рассогласование, не перезаписывая документ. Справочник фиксирует типы и defaults; правила изменения schema и проверки parser/resolver: [конфигурация](../CODING_STANDARDS.md#конфигурация).

## Тесты и границы проверки

Vitest использует конфигурацию Vite и выполняет тесты `src/**/*.test.ts` и `src/**/*.test.tsx`. Есть проверки чистых функций, конфигурации, IRC, lifecycle, asset contracts и серверного рендера React. Некоторые тесты читают исходники и CSS как текст: они фиксируют структуру, но не воспроизводят визуальный результат Chromium.

Declarations для ESM build utility находятся в `scripts/kiku-svg-extractor.d.mts`; правила согласования exports, декларации и tests: [сборка и ассеты](../CODING_STANDARDS.md#сборка-и-ассеты).

Критерии визуального выпуска, сетевых сценариев и измерений, включая Kiku scenes/widths, движение и OBS Browser Source: [проверка](../CODING_STANDARDS.md#проверка). Исторические результаты в `docs/superpowers` относятся к описанным там исследованиям.

## CI

Workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) запускается на push, pull request и вручную. На Ubuntu и Node 22 он выполняет checkout, npm cache, `npm ci`, typecheck, проверку config reference, тесты, Vite build и upload `dist/index.html` как artifact `twitch-chat-overlay`.

В CI Vite вызывается через `npm exec vite -- build` после отдельного typecheck, чтобы не проверять TypeScript второй раз. Локальная команда `npm run build` включает typecheck. Отсутствующий HTML делает upload ошибкой. Workflow сохраняет downloadable artifact, но не разворачивает сайт и не выполняет OBS/browser QA.

## Исходники и локальные результаты

`src`, npm manifests, Vite/TypeScript config, `scripts` и готовые production assets — входы обычной сборки. `node_modules`, `dist`, временные файлы, Vite logs, `.playwright-cli` и QA captures не являются исходниками приложения.

Папка `output` исторически содержит также входной PDF для отдельного художественного экспорта. Ограничения exporter и карта ассетов описаны в [ASSETS.md](ASSETS.md#исторические-операции-с-исходниками); правила сохранения входов при очистке: [сборка и ассеты](../CODING_STANDARDS.md#сборка-и-ассеты).

## Проверка доработки Kiku

С 7 октября 2026 года `ChatMessageEmotes.test.tsx` запускается в jsdom 26.1.0 через file-level environment directive. Он использует React root и image error для регрессии fallback, переключения эмоутов, удаления и повторного появления сообщения. Остальные Node/SSR tests не становятся DOM tests автоматически. jsdom добавлен только как devDependency.

```sh
npm test -- src/components/ChatMessageEmotes.test.tsx src/components/KikuWorkspace.test.tsx src/components/KikuCompositionRendering.test.tsx src/utils/kikuComposition.test.ts
```

Критерии проверки drag, клавиатуры, reset, SVG screen matrix и реального CDN: [проверка](../CODING_STANDARDS.md#проверка). Контролы имеют одну реализацию в `ConfiguratorControls.tsx`, Kiku workspace — в `KikuSettingsPanel.tsx`; правила их изменения: [рендер и редактор](../CODING_STANDARDS.md#рендер-и-редактор). Offset-поля входят в общий контракт конфигурации. Детали и ограничения: [KIKU_WORKSPACE_2026-10-07.md](KIKU_WORKSPACE_2026-10-07.md).
