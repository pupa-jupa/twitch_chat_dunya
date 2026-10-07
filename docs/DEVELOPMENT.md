# Разработка и проверка сборки

Проект — клиентское приложение React 19, TypeScript, Vite 7 и Tailwind CSS 4. Backend и база данных не нужны. Production-сборка содержит код, стили и импортированные локальные ресурсы в одном `dist/index.html`.

## Окружение и установка

Используйте npm и `package-lock.json`. Диапазон Node.js в `package.json`: `^22.12.0 || >=24.0.0`; CI использует Node 22. Требование Vite к Node 20.19+/22.12+ описано в [официальной документации](https://vite.dev/guide/). Проект выбирает Node 22.12+ или 24+, учитывая также engines установленного Vitest.

В корне репозитория:

```powershell
node --version
npm --version
npm ci
```

`npm ci` устанавливает зафиксированные версии и проверяет согласованность lockfile с `package.json`. Второй lockfile для pnpm удалён. Зависимости меняйте явно, вместе с npm lockfile.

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

Dev server обычно использует порт 5173, preview — 4173. Если порт занят, фактический адрес может отличаться: используйте вывод Vite. Dev и preview требуют работающего терминала, пока OBS получает их HTTP URL.

После изменения проверьте тесты соответствующего модуля, затем общий набор:

```powershell
npm test -- src/utils/kikuSvgExtraction.test.ts
npm run docs:config -- --check
npm run check
```

Имя focused test — пример существующего файла. Автоматическая проверка не заменяет проверку поведения в браузере.

## Контракт сборки и справочника

`index.html` подключает `src/main.tsx`. Entry импортирует глобальные стили, локальный Comfortaa 700 и приложение; `App.tsx` выбирает конфигуратор или overlay по `mode=overlay`.

`vite.config.ts` подключает React, Tailwind и `vite-plugin-singlefile`, а также alias `@` для `src`. Singlefile plugin встраивает JS, CSS и импортированные ресурсы в HTML. Обычная сборка читает готовые ассеты и не запускает художественный экспорт или Kiku-генератор. После изменения `kiku-message-vectors.svg` отдельно выполните `npm run generate:kiku-assets`.

Ожидаемый артефакт — `dist/index.html`, пригодный для переноса в постоянную папку и открытия через `file:///` или HTTP. Размер зависит от кода и ассетов. Не редактируйте `dist` вручную: следующая сборка заменит результат.

Самодостаточность файла относится к локальному коду и встроенным ассетам. Живой чат требует Twitch WebSocket; эмоуты — Twitch CDN. Глобальный CSS содержит Google Fonts import, а пользовательские URL ассетов могут обращаться к внешним серверам. Comfortaa 700 встроен локально. Сетевые ограничения и fallback шрифты проверяйте отдельно.

`scripts/generate-config-reference.mjs` использует TypeScript AST для чтения `OverlayConfig` и `DEFAULT_CONFIG` из `src/types/chat.ts` и генерации `docs/CONFIG_REFERENCE.md`. После изменения schema/defaults выполните `npm run docs:config`; режим `--check` обнаруживает рассогласование, не перезаписывая документ. Справочник фиксирует типы и defaults; поведение parser/resolver также проверяйте по их коду и тестам.

## Тесты и границы проверки

Vitest использует конфигурацию Vite и выполняет тесты `src/**/*.test.ts` и `src/**/*.test.tsx`. Есть проверки чистых функций, конфигурации, IRC, lifecycle, asset contracts и серверного рендера React. Некоторые тесты читают исходники и CSS как текст: они фиксируют структуру, но не воспроизводят визуальный результат Chromium.

Declarations для ESM build utility находятся в `scripts/kiku-svg-extractor.d.mts`. После изменения exports или параметров `kiku-svg-extractor.mjs` обновляйте декларацию и focused tests вместе.

Перед выпуском визуального изменения вручную проверьте:

- Конфигуратор, изменение настроек и копирование URL.
- Overlay по HTTP и из свежего HTML через `file:///`.
- Kiku `transparent`, `room`, `bubbles`, ширины плашки 60/78/180 px.
- Появление, исчезновение, `none`, reduced motion и быстрый поток сообщений.
- Переподключение Twitch, модерацию и фильтры.
- Browser Source в OBS с рекомендованными конфигуратором размерами холста.

Pixel diff, FPS, память и реальные Twitch-соединения не подтверждаются успешным unit suite. Исторические результаты в `docs/superpowers` относятся к описанным там исследованиям; для нового изменения нужны свежие измерения.

## CI

Workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) запускается на push, pull request и вручную. На Ubuntu и Node 22 он выполняет checkout, npm cache, `npm ci`, typecheck, проверку config reference, тесты, Vite build и upload `dist/index.html` как artifact `twitch-chat-overlay`.

В CI Vite вызывается через `npm exec vite -- build` после отдельного typecheck, чтобы не проверять TypeScript второй раз. Для локальной сборки используйте `npm run build`, который всегда включает typecheck. Отсутствующий HTML делает upload ошибкой. Workflow сохраняет downloadable artifact, но не разворачивает сайт и не выполняет OBS/browser QA.

## Исходники и локальные результаты

`src`, npm manifests, Vite/TypeScript config, `scripts` и готовые production assets — входы обычной сборки. `node_modules`, `dist`, временные файлы, Vite logs, `.playwright-cli` и QA captures не являются исходниками приложения.

Папка `output` исторически содержит также входной PDF для отдельного художественного экспорта: перед очисткой отличайте QA результаты от исходных материалов. Ограничения exporter и карта ассетов описаны в [ASSETS.md](ASSETS.md).

## Проверка доработки Kiku

С 7 октября 2026 года `ChatMessageEmotes.test.tsx` запускается в jsdom 26.1.0 через file-level environment directive. Он использует React root и image error для регрессии fallback, переключения эмоутов, удаления и повторного появления сообщения. Остальные Node/SSR tests не становятся DOM tests автоматически. jsdom добавлен только как devDependency.

```sh
npm test -- src/components/ChatMessageEmotes.test.tsx src/components/KikuWorkspace.test.tsx src/components/KikuCompositionRendering.test.tsx src/utils/kikuComposition.test.ts
```

После focused tests выполните справочник и общий check. Проверяйте отдельно drag на разных масштабах, клавиатуру, reset и все сцены; SVG screen matrix и реальный CDN требуют браузера. Контролы имеют одну реализацию в `ConfiguratorControls.tsx`, Kiku workspace — в `KikuSettingsPanel.tsx`. Новые 12 offset-полей входят в контракт из 162 настроек. Детали и ограничения: [KIKU_WORKSPACE_2026-10-07.md](KIKU_WORKSPACE_2026-10-07.md).
