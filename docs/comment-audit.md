# Аудит комментариев

## Перенос на актуальную ветку main

Часть очистки уже вошла в `f5a1837`. При переносе оставшихся изменений на `23d9372` удалены 165 комментариев, занимавших 186 строк целиком или рядом с кодом. Проверка охватывает 152 файла. В начальный список исключений вошли 35 директив и 45 пояснений из основной ветки, добавленных после исходного аудита. Проверка `npm run lint:comments -- --base 23d9372` подтвердила, что все 80 записей уже присутствовали в этой ревизии.

## Исходный аудит

Классификация относится к исходной ревизии `ac2f7d8`. Номера указывают строки в ней. Диапазон означает один многострочный комментарий, а числа через запятую означают отдельные комментарии. Соседние строки `//` посчитаны отдельно.

| Область | Tautology | Stale | Excuse | Decision Record | Директивы сохранены | Всего |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `src/` | 153 | 12 | 0 | 84 | 34 | 283 |
| Остальной код и конфигурация | 6 | 0 | 1 | 6 | 0 | 13 |
| Итого | 159 | 12 | 1 | 90 | 34 | 296 |

Удалены 262 комментария, в том числе 90 с переносом решения в ADR. Убрана 251 физическая строка, содержавшая только комментарий, включая JSX-выражения из одного комментария. Ещё на 36 строках удалён комментарий рядом с кодом. Директивы Vitest `@vitest-environment jsdom` и TypeScript `/// <reference types="vite/client" />` сохранены.

Аудит охватывает отслеживаемые TS, TSX, MJS, MTS, Python, CSS, HTML, SVG и JSON, в том числе JSON с комментариями, правила Git и YAML-файлы CI. Проверка правил комментариев охватывает 128 исходных файлов кода и конфигурации. Сгенерированные файлы проверены отдельно. Из двух CSS-файлов комментарии есть только в `src/index.css` (45). В HTML и SVG комментариев нет. Строка с `/* import "./unused.js" */` в `src/utils/standaloneBuild.test.ts:51` и XML-маркеры в `scripts/kiku-svg-extractor.mjs` входят в данные теста и парсера. Текстовые документы и двоичная графика находятся вне аудита кода.

## Код и тесты приложения

| Файл | Tautology · удалён | Stale · удалён | Decision Record · перенесён | Директива |
| --- | --- | --- | --- | --- |
| `src/App.test.tsx` | 8, 9, 105, 150 | — | — | 1 |
| `src/App.tsx` | 21, 26 | 31 | — | — |
| `src/components/AssetFileInput.test.tsx` | 7, 8 | — | — | 1 |
| `src/components/BunnyEars.tsx` | 17, 24, 31, 39, 46 | — | 1–5 [0006] | — |
| `src/components/ChatDecorationDrag.test.tsx` | 238 | — | 39, 207, 208, 209 [0006] | 1 |
| `src/components/ChatMessage.tsx` | 25, 85, 224, 232, 344, 349, 476, 498, 515, 518, 522, 542, 582, 618, 642, 762, 767, 777, 782, 783, 795, 824, 833, 845, 847, 853, 869, 917, 922, 939 | 17, 95, 450, 801 | 19 [0001] · 59, 60, 74 [0003] · 239, 350 [0006] | — |
| `src/components/ChatMessageEmotes.test.tsx` | — | — | — | 1 |
| `src/components/ChatMessageEvents.test.tsx` | — | — | — | 1 |
| `src/components/ChatMessageLayoutContent.test.tsx` | — | — | — | 1 |
| `src/components/ChatMessageLifecycle.test.tsx` | — | — | — | 1 |
| `src/components/ChatOverlay.test.tsx` | 178 | — | — | 1 |
| `src/components/ChatOverlay.tsx` | 294, 363 | — | 15, 126 [0002] · 17, 19, 346 [0006] · 168, 169 [0001] | — |
| `src/components/ChatRoleIntensity.test.tsx` | — | — | — | 1 |
| `src/components/ConfiguratorAccessibility.test.tsx` | 27 | — | — | — |
| `src/components/ConfiguratorBehaviorAdvanced.test.tsx` | — | — | — | 1 |
| `src/components/ConfiguratorControlEdges.test.tsx` | 108, 208 | — | — | 1 |
| `src/components/ConfiguratorControls.test.tsx` | — | — | — | 1 |
| `src/components/ConfiguratorControls.tsx` | — | — | 94, 147 [0004] | — |
| `src/components/ConfiguratorDiagnosticsKeyboard.test.tsx` | — | — | — | 1 |
| `src/components/ConfiguratorKikuIntegration.test.tsx` | — | — | 259 [0005] | 1 |
| `src/components/ConfiguratorPreviewStart.test.tsx` | — | — | — | 1 |
| `src/components/ConfiguratorQuickSettings.test.tsx` | — | — | — | 1 |
| `src/components/ConfiguratorRemainingLayout.test.tsx` | — | — | — | 1 |
| `src/components/ConfiguratorRemainingStyle.test.tsx` | — | — | — | 1 |
| `src/components/ConfiguratorStyleAssets.test.tsx` | 115, 116 | — | — | 1 |
| `src/components/ConfiguratorTransferEdges.test.tsx` | — | — | — | 1 |
| `src/components/ConfiguratorV2.tsx` | — | — | 315 [0004] | — |
| `src/components/ConfiguratorWorkflows.test.tsx` | — | — | — | 1 |
| `src/components/DemoMessages.ts` | 3, 35, 61, 90, 92, 98, 103, 109, 114, 119, 125, 131, 137, 187 | — | 26 [0003] | — |
| `src/components/KikuBodyLayout.test.tsx` | — | — | — | 1 |
| `src/components/KikuEditHandle.test.tsx` | — | — | 47 [0005] | 1 |
| `src/components/KikuLayerPanel.test.tsx` | — | — | — | 1 |
| `src/components/KikuLayerPanel.tsx` | — | — | 20, 27 [0005] | — |
| `src/components/KikuLayersRendering.test.tsx` | — | — | — | 1 |
| `src/components/KikuMessage.tsx` | 161 | 92 | 99 [0005] · 224, 225 [0001] | — |
| `src/components/KikuSettingsPanel.test.tsx` | — | — | — | 1 |
| `src/components/KikuWorkspaceInteraction.test.tsx` | — | — | — | 1 |
| `src/components/MessageMetaControls.test.tsx` | — | — | — | 1 |
| `src/components/MessageMetaControls.tsx` | 20 | — | — | — |
| `src/components/MessageMetaRendering.test.tsx` | — | — | — | 1 |
| `src/components/OverlayPage.tsx` | — | — | 34 [0004] | — |
| `src/components/QuickSettingsPanel.tsx` | — | — | 50 [0004] | — |
| `src/hooks/useMessageFlowMotion.test.tsx` | — | — | 65 [0001] | 1 |
| `src/hooks/useMessageFlowMotion.ts` | — | — | 32–36, 61, 62, 151, 152 [0001] | — |
| `src/hooks/useTwitchChat.test.tsx` | 8, 9, 118, 119 | — | — | 1 |
| `src/hooks/useTwitchChat.ts` | — | — | 7 [0002] | — |
| `src/index.css` | 6–8, 63, 72, 248, 253, 260, 283, 299, 309–311, 544, 566–568, 570, 592, 625, 643, 681, 694, 702, 708, 714, 724, 734, 749, 762, 777, 791–793, 804, 816, 819, 823, 828, 832, 849, 853, 860, 873, 880, 892 | 1 | 529 [0001] · 795–802, 807, 824, 884 [0006] · 898–900 [0005] | — |
| `src/types/chat.ts` | 4, 6, 7, 8, 10, 11, 12, 28, 32, 48, 51, 95, 103, 115, 128, 153, 175, 188, 197, 204, 213, 218, 229, 232, 239, 241, 242, 243, 244, 245, 246, 267, 441, 449 | 9, 31, 33, 190, 192 | 27, 30, 43 [0003] · 54, 55, 105, 136, 151, 180 [0004] · 76, 79 [0005] · 159, 160, 165, 166, 172, 173 [0006] | — |
| `src/utils/chatSkinAssets.test.ts` | 230, 275, 276 | — | 163, 164 [0006] | — |
| `src/utils/chatSkinAssets.ts` | 323 | — | 283, 320, 321, 334 [0006] | — |
| `src/utils/configuratorModel.ts` | — | — | 51, 70 [0004] | — |
| `src/utils/configuratorPersistence.ts` | — | — | 35, 48, 57 [0004] | — |
| `src/utils/cssColor.ts` | — | — | 3 [0004] | — |
| `src/utils/kikuComposition.ts` | — | — | 46, 85 [0005] | — |
| `src/utils/kikuLayers.ts` | — | — | 5 [0005] | — |
| `src/utils/kikuSvgExtraction.test.ts` | 2 | — | — | — |
| `src/utils/localEntry.test.ts` | — | — | — | 1 |
| `src/utils/messageAnimation.test.ts` | 28 | — | — | 1 |
| `src/utils/messageAnimation.ts` | — | — | 1 [0001] | — |
| `src/utils/messageStyleEngine.test.ts` | 210, 212 | — | — | — |
| `src/utils/messageStyleEngine.ts` | 358 | — | — | — |
| `src/utils/normalizeOverlayConfig.ts` | — | — | 146 [0004] | — |
| `src/utils/resourceLifecycle.ts` | — | — | 6, 37, 42 [0006] | — |
| `src/utils/twitchChatClient.ts` | — | — | 32, 127, 128 [0002] | — |
| `src/vite-env.d.ts` | — | — | — | 1 |

## Сборка и настройки репозитория

| Файл | Tautology · удалён | Excuse · удалён | Decision Record · перенесён |
| --- | --- | --- | --- |
| `.gitignore` | — | 18 [#2] | — |
| `.github/workflows/ci.yml` | 28 | — | — |
| `scripts/check-build.mjs` | — | — | 7, 8 [0007] |
| `scripts/generate-kiku-assets.mjs` | — | — | 13, 14, 49, 50 [0008] |
| `scripts/kiku-svg-extractor.d.mts` | 1 | — | — |
| `tsconfig.json` | 10, 18, 24 | — | — |
| `vite.config.ts` | 11 | — | — |

Комментарий в `.gitignore` объяснял общие правила игнорирования двумя локальными временными файлами прежней UI-автоматизации. Задача на уборку артефактов и узких правил игнорирования зарегистрирована отдельно. [GitHub issue #2][#2].

## Устаревшие утверждения

- `App.tsx:31` связывал промежуточный экран загрузки с запуском из редактора. Прямой URL оверлея проходит ту же ветку.
- `ChatMessage.tsx:17, 95, 450, 801` сужали callback до одной декорации, описывали позиции эмоутов в терминах байтов, сводили частицы к особым ролям и обещали фиксированный контраст SMS. Callback поддерживает скины и композицию, позиции заданы в кодовых точках, частицы зависят от выбранного режима, цвета приходят из конфигурации.
- `KikuMessage.tsx:92` обещал карточку фиксированной высоты. Выбор варианта рисунка предшествует измерению высоты содержимого.
- `index.css:1` называл внешнее CSS-подключение шрифтов preload.
- `types/chat.ts:9, 31, 33, 190, 192` расходились с парсером событий и нормализатором цвета. Массовый подарок может получить счётчик 1, число месяцев берётся из cumulative-months при наличии, счётчик заполняется и для одиночного подарка. Цвета также принимают другие поддерживаемые формы CSS. [Контракт событий][0003] и [контракт конфигурации][0004].

[0001]: adr/0001-animate-message-flow-in-final-layout.md
[0002]: adr/0002-own-twitch-session-and-retry.md
[0003]: adr/0003-preserve-message-and-emote-semantics.md
[0004]: adr/0004-normalize-and-update-editor-configuration.md
[0005]: adr/0005-serialize-kiku-layer-order-and-edit-local-coordinates.md
[0006]: adr/0006-edit-assets-in-canvas-coordinates.md
[0007]: adr/0007-validate-standalone-html.md
[0008]: adr/0008-retain-kiku-svg-blend-groups.md
[#2]: https://github.com/Le-Who/twitch_chat/issues/2
