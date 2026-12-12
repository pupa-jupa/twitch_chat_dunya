# Карта проекта TwitchChatOverlay

Проект — клиентское приложение для чтения Twitch чата и настройки его представления в OBS. Один исходный код обслуживает редактор и прозрачное окно оверлея; сборка объединяет приложение и runtime-графику в `dist/index.html`. Backend, база данных и OAuth отсутствуют. Карта включает доработку Kiku от 7 октября 2026 года.

## Модель приложения

```mermaid
flowchart TD
    Entry[main.tsx · React StrictMode] --> App[App.tsx · выбор режима]
    App -->|без mode=overlay| Editor[ConfiguratorV2 · редактор]
    App -->|mode=overlay| Parser[parseConfigFromSearch]
    URL[URL] --> Parser
    Parser --> Overlay[OverlayPage]
    Storage[localStorage · config + снимок Kiku] <--> Editor
    JSON[JSON импорт] --> Normalizer[normalizeOverlayConfig]
    Storage --> Normalizer
    Parser --> Normalizer
    Normalizer --> Editor
    Editor --> Model[configuratorModel · reducer + рецепты]
    Model --> Effective[Kiku · эффективная конфигурация]
    Overlay --> Effective
    Effective --> Stage[KikuStage · сцена]
    Stage --> Chat[ChatOverlay · поток карточек]
    Editor -->|демо или живые сообщения| Chat
    Editor --> Export[buildOverlayUrl · URL для OBS]
    Export --> URL
    Chat --> Cards[ChatMessageItem / KikuMessage]
    Twitch[Twitch IRC WebSocket] <--> Session[twitchChatClient · сессия]
    Session --> Decoder[twitchIrc · протокол]
    Decoder --> Hook[useTwitchChat · React адаптер]
    Hook --> Chat
    Hook --> Editor
    Assets[изображения · шрифты · стили] --> Cards
    Assets --> Stage
```

Стрелки показывают зависимости поведения и данных, а не каждый вызов функции. В демо редактор передаёт сообщения в `ChatOverlay`; сам компонент при `isPreview=true` не подключает второй WebSocket. В режиме оверлея соединением управляет его hook.

## Структура и ответственность

| Область | Основные файлы | Что здесь менять |
| --- | --- | --- |
| Запуск и режим | `index.html`, `src/index.html`, `src/main.tsx`, `src/App.tsx` | Локальную страницу запуска, вход Vite, метаданные, загрузку шрифта/CSS, выбор редактор/оверлей |
| Модель продукта | `src/types/chat.ts`, `src/types/configEnums.ts` | `ChatMessage`, `OverlayConfig`, defaults, допустимые варианты, темы, список ботов |
| Входные настройки | `normalizeOverlayConfig.ts`, `cssColor.ts`, `OverlayPage.tsx` | Проверку типов, границ, цветов, URL и приоритет пресетов |
| Состояние редактора | `configuratorModel.ts`, `configuratorPersistence.ts` | Атомарные переходы, снимок Kiku, рецепты, localStorage и autosave |
| Интерфейс | `ConfiguratorV2.tsx`, `ConfiguratorControls.tsx`, `KikuSettingsPanel.tsx`, `QuickSettingsPanel.tsx`, `index.css` | Общие вкладки, единая Kiku-страница, сводные цвета/эффекты с общей конфигурацией, контролы, превью, диалоги JSON/clipboard |
| Композиция и стиль | `overlayConfigTools.ts`, `messageStyleEngine.ts` | Профили сцен, стилевые пакеты, якорь, рамку, читаемость, оформление карточки |
| Графика | `chatSkinAssets.ts`, `BunnyEars.tsx` | Пакеты картинок, URL декораций, стили размещения и зеркальность |
| Kiku | `kikuPreset.ts`, `kikuComposition.ts`, `KikuEditHandle.tsx`, `KikuStage.tsx`, `KikuFrame.tsx`, `KikuMessage.tsx`, `kikuEditor.css` | Совместимые настройки, три сцены, 14 координат, контуры редактирования и продолжение длинного сообщения |
| Twitch | `twitchIrc.ts`, `twitchChatClient.ts`, `useTwitchChat.ts` | Разбор команд/тегов, события, соединение, модерацию, retry и адаптер React |
| Поток сообщений | `ChatOverlay.tsx` | Сворачивание, приоритет, направление, рамку и передачу карточкам |
| Одна карточка | `ChatMessage.tsx` | Текст/эмоуты, роли, события, время жизни, анимацию и частицы |
| Движение и ресурсы | `messageFlowMotion.ts`, `resourceLifecycle.ts`, `frameCoalescer.ts`, hooks | FLIP, pointer listeners, таймеры и объединение частых обновлений |
| Демо | `DemoMessages.ts` | Набор примеров, локальный генератор событий и тестовые эмоуты |
| Сборка и исходники графики | `vite.config.ts`, `scripts/`, `src/assets/` | Один HTML и проверку его самодостаточности, генерацию SVG, справочник конфигурации |
| Проверка | `*.test.ts`, `*.test.tsx`, `.github/workflows/ci.yml` | Протокол, состояние, рендер, ресурсы и воспроизводимую сборку |

Файлы утилит указаны относительно `src/utils/`, компоненты — `src/components/`, hooks — `src/hooks/`. Неиспользуемый прежний `Configurator.tsx` удалён: точка входа использует только V2. Его исходное состояние сохранено в Git.

## Путь конфигурации

`OverlayConfig` содержит 187 полей. Общий контракт и defaults перечислены в [CONFIG_REFERENCE.md](CONFIG_REFERENCE.md), автоматически получаемом из типов. Словарь в [GLOSSARY.md](../GLOSSARY.md) отделяет тему, сцену, стилевой пакет, ассеты и готовое сочетание.

В оверлее `parseConfigFromSearch` сначала проверяет селекторы и разворачивает пресеты: defaults → theme → sceneProfile → stylePack → visualAssetPack → messageStylePreset. Затем применяются явные поля URL через нормализатор. Последним `resolveEffectiveOverlayConfig` фиксирует совместимое оформление Kiku.

В редакторе первичный URL с известными параметрами имеет приоритет над сохранённой конфигурацией. Редактор запоминает исходную строку из `twitch-chat-overlay.config.v3` для проверки конфликтов, даже если открыли ссылку. Без параметров он восстанавливает пару `{config,savedBeforeKiku}` из этой строки или берёт defaults. Повреждённый JSON, закрытый доступ к storage и исчерпанная квота не ломают редактор. Автосохранение срабатывает через 300 мс, при `pagehide` и скрытии страницы. Cleanup не записывает старое состояние.

`configuratorConfigReducer` владеет парой config/snapshot. Переход в Kiku сохраняет снимок. Выход в сохранённую тему восстанавливает её ручное оформление, включая цвет упоминаний. Явный выбор другой темы применяет новый пресет. Оба перехода сохраняют актуальные рабочие параметры. Рецепт выходит из Kiku и начинает согласованное оформление. Частичный импорт обновляет валидные поля. Валидная явно указанная тема заменяет рабочее состояние и сбрасывает снимок. Некорректная тема игнорируется и снимок сохраняется.

[Пресеты текста Kiku](../src/utils/kikuPreset.ts) задают 14 редактируемых полей. При входе в тему по умолчанию применяется «Тёмный текст». При чтении старого сохранения эти значения заполняют только пропуски. Кнопки «Тёмный текст» и «Оригинал» передают поля одним обновлением. Активный вариант определяется по текущим значениям, поэтому после ручной настройки могут быть сняты обе отметки. Отдельного ключа пресета в URL и JSON нет.

Экспорт JSON содержит текущий объект config. URL для OBS создаётся из эффективной конфигурации через `buildOverlayUrl`, удаляет прежние query/hash и устанавливает `mode=overlay`. Если адрес изображения совпадает со встроенным изображением выбранного пакета, ссылка хранит только выбор пакета для этого изображения. Другие адреса и явное пустое значение передаются полностью. JSON сохраняет полный объект. При импорте одиночных селекторов их настройки не разворачиваются повторно.

Если импортируемая тема выводит редактор из Kiku, унаследованный шаблон `kikuChat` сбрасывается до обычного шаблона по умолчанию. Явный допустимый шаблон в JSON имеет приоритет. При выходе из режима редактирования композиции демо остаётся на паузе, в том числе после импорта другой темы.

## Подключение Twitch

```mermaid
stateDiagram-v2
    [*] --> disconnected
    disconnected --> connecting: выбран канал / connect
    connecting --> connected: JOIN / ROOMSTATE / 366 / сообщение комнаты
    connecting --> error: deadline / ошибка / fatal NOTICE
    connected --> disconnected: close / RECONNECT
    connected --> error: send error / PONG deadline
    error --> connecting: retry 1–30 секунд
    disconnected --> connecting: retry 1–30 секунд
    connecting --> disconnected: отключение / смена канала
    connected --> disconnected: отключение / dispose
```

`createTwitchChatClient` единолично владеет сокетом, таймерами и повторным подключением. Анонимная сессия запрашивает IRC tags/commands, отправляет PASS/NICK/JOIN и отвечает на PING. Приветствие `001` подтверждает лишь сервер; статус connected требует подтверждения комнаты. После 15 секунд тишины присоединения выполняется retry. Keepalive через 4 минуты ждёт PONG не более 15 секунд. Повторные попытки идут с задержкой 1/2/4/8/16/30 секунд, после успешного join счётчик сбрасывается. Явный fatal NOTICE прекращает попытки до нового подключения или смены канала.

При сетевом retry история сохраняется, при смене канала/ручном disconnect очищается. Изменение фильтров, лимита и callback не пересоздаёт соединение. Лимит истории 1–200 сообщений; окно дедупликации — 2000 ID. События старого сокета игнорируются. Dispose отменяет retry, join/keepalive таймеры, callbacks и соединение.

`twitchIrc` разбирает команды, IRCv3 escaping и trailing text; login и локализованное displayName различаются. Неизвестные USERNOTICE пропускаются. CLEARMSG по-прежнему удаляет точный ID и оставляет отметку в окне дедупликации.

[IRC не гарантирует порядок доставки](https://dev.twitch.tv/docs/chat/irc/#parsing-messages). CLEARCHAT удаляет сообщения комнаты или указанного зрителя по серверному времени: доставленные позже записи с меткой не новее очистки тоже не показываются. При совпадении миллисекунд очистка имеет приоритет (это выбор оверлея); ban-duration не продлевает локальный фильтр. Когда метка пропущена или некорректна, сохраняется порядок наблюдения: очистка удаляет уже показанные сообщения в своей области, а неизвестную будущую запись не датируют браузерными часами. Старый или повторный датированный сигнал не сносит снова выдачу без меток.

Для адресной очистки при наличии с обеих сторон используется user-id, иначе — нормализованный login; другой известный владелец того же login не затрагивается очисткой с ID. Про чистки без ID достоверно различить двух владельцев одного login невозможно. Автопереподключение сохраняет барьеры; ручной connect/disconnect или смена канала сбрасывает. У комнаты одна максимальная отметка, для адресных чисток — до 2000 ключей (у одной бывает два: ID и резерв для сообщений без ID). Самый старый ключ вытесняется при переполнении; после этого ранее не встречавшаяся запоздалая запись адресата может снова появиться, если её не остановит более общая отметка комнаты. Это не пожизненный журнал.

Эмоуты задаются inclusive-позициями в Unicode code points. ACTION prefix снимается с корректировкой позиций. Эту же систему координат используют демо, определение emote-only сообщений и продолжение длинных сообщений Kiku.

## Рендер и время жизни

Порядок обработки: сырой ограниченный поток → сворачивание повторов → объединение соседних сообщений пользователя → приоритет → newest-first DOM → выбранное направление/раскладка. События не объединяются. Обновлённый агрегат получает ID последнего сообщения, поэтому карточка появляется заново и получает новое время жизни после истечения старого.

`ChatMessageItem` владеет таймерами появления и исчезновения, частицами и длительностью событий. При возврате на вкладку карточка проверяет исходный срок показа. Текст остаётся React-текстом. `KikuMessage` переносит эмоуты целиком. На одно сообщение приходится до 32 карточек, последняя растёт по высоте и вмещает весь остаток. `useAssetDrag` управляет перетаскиванием обычных декораций и скинов в пределах сохраняемых координат.

`useMessageFlowMotion` применяет FLIP для движения оставшихся карточек и очищает WAAPI-анимации. `resourceLifecycle` задаёт cleanup таймеров/pointer listeners и переводит экранный drag в координаты холста с учётом наклона SMS, previewScale и зеркальности. `useFrameCoalescer` объединяет частые изменения slider/color в один animation frame, затем flush сохраняет последнее значение. Контролы отбрасывают отложенное значение при внешней замене конфигурации и не записывают ограниченное браузером значение range без редактирования.

## Ассеты и выпуск

Vite + `vite-plugin-singlefile` включают код, стили, импортируемые картинки и локальный Comfortaa в HTML. Внешние Twitch CDN и Google Fonts остаются сетевыми зависимостями. Папка ассетов содержит runtime-графику и крупные исходные sheets/PNG; их назначение и ограничения повторного экспорта описаны в [ASSETS.md](ASSETS.md).

`npm ci` использует единственный `package-lock.json`. `npm run build` включает typecheck. `npm run check` выполняет тесты и сборку; CI отдельно проверяет актуальность справочника полей и сохраняет HTML артефакт. Python и Illustrator PDF не требуются для обычной сборки.

## Карта проверок

[Инварианты оверлея, доказательства и контрпримеры](verification/Overlay.md)

| Контракт | Проверки |
| --- | --- |
| IRC и lifecycle | `twitchIrc.test.ts`, `twitchChatClient.test.ts` — команды, модерация, Unicode, сроки, reconnect, dedupe и cleanup. [Модель модерации и контрпримеры](verification/README.md) |
| Входная конфигурация | `normalizeOverlayConfig.test.ts`, `configInput.test.ts`, `overlayUrl.test.ts`, `configCompatibility.test.ts` |
| Рабочее состояние | `configuratorModel.test.ts`, `configuratorPersistence.test.ts`, `ConfiguratorAccessibility.test.tsx` |
| Художественные контракты | `chatSkinAssets.test.ts`, `kikuPreset.test.ts`, `kikuAssets.test.ts`, `kikuSvgExtraction.test.ts`, `KikuRendering.test.tsx` |
| Поток и отображение | `MessageContent.test.tsx`, `MessageMotion.test.tsx`, `DemoMessages.test.ts`, `messageStyleEngine.test.ts`, `colorOpacity.test.ts`, `overlayConfigTools.test.ts` |
| Движение, drag, cleanup | `messageFlowMotion.test.ts`, `previewDrag.test.ts`, `resourceLifecycle.test.ts`, `frameCoalescer.test.ts`, `lifecycleCleanup.test.ts`, `animationPerformance.test.ts` |
| Структура редактора | `ConfiguratorControls.test.tsx`, `KikuWorkspace.test.tsx`, `configuratorLayout.test.ts` |

Некоторые исторические тесты читают исходный код и проверяют форму реализации; ключевые новые контракты проверяются через поведение клиента, reducer, таймеров, SSR и настоящих React roots в jsdom. DOM-сценарии охватывают редактор, поток сообщений, контролы, drag, файлы и clipboard; текущие результаты покрытия и браузерных проверок записаны в [журнале разработки](DEVELOPMENT.md#тесты-и-границы-проверки). Ни один из этих режимов не доказывает исправность OBS/CEF или сети. Анонимное подключение описано в [отчёте аудита](AUDIT_2026-10-04.md).

Правила добавления полей: [конфигурация](../CODING_STANDARDS.md#конфигурация). Критерии проверки транспорта, рендера и интерфейса: [проверка](../CODING_STANDARDS.md#проверка). Команды: [DEVELOPMENT.md](DEVELOPMENT.md#команды).

Исторические `docs/superpowers/specs/` и `plans/` описывают предыдущие итерации; правила определения текущего статуса находятся в [критериях проверки](../CODING_STANDARDS.md#проверка). Продуктовые границы — authenticated EventSub/alerts, каталог бейджей канала, сторонние эмоуты и воспроизведение истории — отражены в README.

## Доработка Kiku 7 октября

`KikuSettingsPanel` собирает поддерживаемые настройки на одной странице, а `ConfiguratorControls` содержит общие элементы ввода. `kikuComposition` владеет семью целями и четырнадцатью offset-полями, их ограничениями и преобразованием screen delta через обратную матрицу. Цветочек имеет дополнительное смещение относительно сообщения и остаётся внутри его атомарного слоя. `KikuEditHandle` управляет pointer capture, клавиатурным шагом, cleanup и видимостью остальных контуров во время drag. Frame target существует только в transparent; room frame остаётся частью WebP.

`kikuLayers` нормализует две перестановки: четыре слоя карточки и два слоя прозрачной сцены. `KikuLayerPanel` показывает передний план первым, связывает выбор с контуром и меняет только порядок. SVG renderer разворачивает копию порядка для painter order; каждый слой содержит свои изображение и текст. Редакторские контуры всегда рисуются после artwork, выбранный контур — последним.

`messageMetaStyle` владеет независимым оформлением подписи события, времени и счётчика повторов. `MessageMetaControls` предоставляет одинаковые controls в Kiku и общих вкладках; `ChatMessage` формирует семантические подписи событий. `messageAnimation` задаёт timing выбранного motion preset. `KikuMessage` измеряет естественную высоту содержимого, расширяет body и нижнюю часть artwork и сохраняет расположение имени и декораций. ResizeObserver следит за шрифтом, эмоутами и обновлениями содержимого; footer находится вне прозрачности основного текста. Детали: [LAYERS_AND_METADATA_2026-10-07.md](LAYERS_AND_METADATA_2026-10-07.md).

Редактор передаёт временный `hideAfter=0` только в preview при редактировании композиции; exported effective config сохраняет выбранное время жизни. `ChatOverlay` фильтрует demo и live поток до агрегации. `EmoteImage` в `ChatMessage.tsx` хранит отказ CDN в React state и выводит fallback текст, не заменяя DOM узел вручную. Подробности: [KIKU_WORKSPACE_2026-10-07.md](KIKU_WORKSPACE_2026-10-07.md).
