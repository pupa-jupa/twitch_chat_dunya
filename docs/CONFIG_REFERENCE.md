# Справочник конфигурации оверлея

Таблица содержит все поля `OverlayConfig` и значения из `DEFAULT_CONFIG`. Всего полей — 201. Исходные данные берутся из [типов и общих значений](../src/types/chat.ts) и [списков вариантов](../src/types/configEnums.ts). Стартовые значения «Котиков» и Kiku определены в [модели студии](../src/utils/configuratorModel.ts). Для обновления выполните `npm run docs:config`, для сверки — `npm run docs:config -- --check`.

## Передача и приоритет

`mode=overlay` выбирает окно оверлея и не входит в `OverlayConfig`. Без этого параметра открывается студия с двумя оформлениями. Их настройки и параметры URL используют имена полей из таблицы.

Оверлей читает только URL. Сначала он разворачивает тему, профиль сцены, стилевой пакет, пакет графики и пресет сообщения поверх общих значений. Далее применяются явные поля ссылки и ограничения Kiku. Это сохраняет поддержку старых OBS-ссылок. Булевы параметры принимают `true`, `false`, `1` и `0`.

Студия хранит пару `{config, other}` в `twitch-chat-overlay.config.v4`. Первая конфигурация активна. Единственное общее поле — `channel`. Сохранение v3 читается при отсутствии v4. При конфликте версий можно скопировать свой черновик или явно заменить сохранённую пару. Подробности описаны в [пути конфигурации](PROJECT_MAP.md#путь-конфигурации).

Экспорт JSON переносит одно оформление. При импорте `layoutTemplate=catBubble` указывает на «Котиков», `theme=kiku` или `layoutTemplate=kikuChat` — на Kiku. Старый шаблон котиков с обычной темой принимается. Без указания оформления меняется активное. Импорт требует объект хотя бы с одним известным полем. Базовые темы и несовместимые признаки оформления отклоняются. Пропущенные поля сохраняют свои значения, пресеты не разворачиваются. Параметры адреса студии применяются к сохранённым настройкам при запуске. Из ссылки базовой темы берётся только канал. После успешного сохранения распознанные параметры убираются из адресной строки.

## Проверка значений

Общий барьер входных данных — [normalizeOverlayConfig.ts](../src/utils/normalizeOverlayConfig.ts). Неизвестные поля, неверные типы, `null`, прототипные ключи и бесконечные числа игнорируются. `configVersion` приводится к текущей версии. Канал и имя стримера приводятся к нижнему регистру, без ведущего `#` или `@`; допустимы латинские буквы, цифры и подчёркивание, до 25 символов.

Числовые границы: `maxMessageWidth` 1–100%, `maxMessages` 1–200, `hideAfter` 0–86400 секунд (0 отключает исчезновение), ширина/высота холста 16–7680 / 16–4320 px; размеры шрифта 1–256 px, имя 0–256 px (0 наследует размер текста); интерлиньяж 0.5–5; межбуквенные интервалы −20–100; скорость анимации 0–10000 ms; угол градиента −360–360, цикл 2–300 секунд; максимальные строки 0–100 (0 без ограничения); множители эмоутов/событий 0.1–10; сила свечения 0–10; ширина имени Kiku 60–180. Размер котика (`catSize`) ограничен диапазоном 32–128 px. Количество сообщений, размер холста и число строк округляются до целого. Все поля `*Opacity` ограничены 0–100; обычные `*OffsetX/Y` — −10000–10000; остальные числовые поля — 0–1000. Смещения Kiku: рамка ±2000, чат ±1000, плашка/текст/значок/лапка ±200. В Kiku свечение ограничено 0–3, прозрачность текста 20–100, обводка 0–2 px, emote-only multiplier от 1 до 42/размер эмоута (предел карточки 42 px). Ограничения интерфейса и режима Kiku могут быть уже.

В «Котиках» цвет обоих облачков определяет первая включённая роль. Порядок — стример (`broadcasterHighlightColor`), модератор (`modHighlightColor`), VIP (`vipHighlightColor`), подписчик (`subHighlightColor`). Параметр `roleStyleIntensity=off` временно отключает подсветку. Для совместимости модератору достаточно одного из флагов `enableModStyles` и `highlightMods`. В студии один переключатель меняет оба флага.

Движение котиков включается общим переключателем `catFloat`. Интервал моргания (`catBlinkInterval`) составляет 1–30 с, длительность (`catBlinkDuration`) — 100–400 мс. Размах покачивания головы и облачков (`catHeadAmplitude`, `catBubbleAmplitude`) задаётся от 0 до 200%, скорость (`catHeadSpeed`, `catBubbleSpeed`) — от 25 до 300%. При размахе 0% соответствующее покачивание отключается.

Дополнительные числовые ограничения подписей: размер 8–24 px, жирность 400–900 с округлением, ширина рамки 0–3, обводка текста 0–2, свечение 0–3, padding X 0–20 / Y 0–12, скругление 0–24. Размер времени и счётчика повторов 8–20 px. В Kiku размер подписи 8–16, padding X 0–8 / Y 0–4. Подпись, время и счётчик имеют собственные параметры, независимые от прозрачности и обводки основного текста.

Слои Kiku: `kikuCardLayerOrder` и `kikuSceneLayerOrder` содержат ID через запятую, начиная с переднего плана. Неизвестные и повторные ID удаляются; недостающие дополняются в исходном относительном порядке. Неверный тип этих двух полей восстанавливает исходный порядок. Карточка поддерживает `roleMarker,paw,nameplate,body`, прозрачная сцена — `chat,frame`. Подробности: [слои и метаданные](LAYERS_AND_METADATA_2026-10-07.md).

Цвета: hex 3/4/6/8 знаков, именованные CSS цвета, числовые `rgb(a)` и `hsl(a)` с comma или space/slash синтаксисом. Короткий hex расширяется; hex с alpha переводится в rgba. Произвольные CSS выражения, переменные и `url()` не принимаются. Общая прозрачность умножается на alpha исходного цвета.

Пользовательские изображения допускают относительные пути, `http:`, `https:`, `file:` и `data:image/…`. Протоколы вроде `javascript:`, управляющие символы, двойные кавычки и обратные слеши отклоняются. Доступ к файлам и внешним адресам зависит от браузера/OBS; конфиг не гарантирует существование ресурса.

## Поля

| Поле | Тип и допустимые варианты | По умолчанию |
| --- | --- | --- |
| `channel` | `string` | `''` |
| `direction` | `'bottom-to-top' \| 'top-to-bottom'` | `'bottom-to-top'` |
| `maxMessages` | `number` | `15` |
| `hideAfter` | `number` | `30` |
| `maxMessageWidth` | `number` | `100` |
| `layoutTemplate` | `'classicBubble' \| 'streamerCard' \| 'compactLine' \| 'eventFirst' \| 'bentoPriority' \| 'smsBubble' \| 'kikuChat' \| 'catBubble'` | `'classicBubble'` |
| `catSide` | `'alternate' \| 'left' \| 'right'` | `'alternate'` |
| `catTheme` | `'pearl' \| 'newyear'` | `'pearl'` |
| `catSize` | `number` | `96` |
| `catOpacity` | `number` | `95` |
| `catFloat` | `boolean` | `true` |
| `catBlink` | `boolean` | `true` |
| `catBlinkInterval` | `number` | `7` |
| `catBlinkDuration` | `number` | `280` |
| `catGaze` | `boolean` | `true` |
| `catHeadAmplitude` | `number` | `100` |
| `catHeadSpeed` | `number` | `100` |
| `catBubbleAmplitude` | `number` | `100` |
| `catBubbleSpeed` | `number` | `100` |
| `density` | `'compact' \| 'normal' \| 'relaxed'` | `'normal'` |
| `sceneProfile` | `'custom' \| 'gameplay' \| 'chatting' \| 'brb' \| 'horizontal'` | `'custom'` |
| `stylePack` | `'none' \| 'softStudio' \| 'cozyCafe' \| 'lofiDusk' \| 'botanicalGlass' \| 'editorialInk' \| 'pastelCloud' \| 'sterileBroadcast'` | `'none'` |
| `visualAssetPack` | `'none' \| 'cozy' \| 'neutral' \| 'vibe' \| 'botanical' \| 'porcelainTea' \| 'moonlitLinen' \| 'sageGlass' \| 'velvetPearl' \| 'auroraLoft' \| 'sterileBroadcast'` | `'none'` |
| `chatAnchor` | `'bottom-left' \| 'bottom-right' \| 'top-left' \| 'top-right' \| 'center-left' \| 'center-right'` | `'bottom-left'` |
| `safeAreaX` | `number` | `4` |
| `safeAreaY` | `number` | `4` |
| `chatFrameStyle` | `'none' \| 'subtle' \| 'glass' \| 'solid'` | `'none'` |
| `chatFrameBg` | `string` | `'#000000'` |
| `chatFrameOpacity` | `number` | `0` |
| `chatFrameBorderColor` | `string` | `'rgba(255,255,255,0.16)'` |
| `chatFrameRadius` | `number` | `12` |
| `chatFramePadding` | `number` | `4` |
| `previewCanvasWidth` | `number` | `400` |
| `previewCanvasHeight` | `number` | `600` |
| `kikuSceneMode` | `'transparent' \| 'room' \| 'bubbles'` | `'transparent'` |
| `kikuFrameOpacity` | `number` | `100` |
| `kikuDecorationOpacity` | `number` | `100` |
| `kikuNameplateWidth` | `number` | `78` |
| `kikuCardLayerOrder` | `string` | `DEFAULT_KIKU_CARD_LAYER_ORDER` |
| `kikuSceneLayerOrder` | `string` | `DEFAULT_KIKU_SCENE_LAYER_ORDER` |
| `kikuFrameOffsetX` | `number` | `0` |
| `kikuFrameOffsetY` | `number` | `0` |
| `kikuChatOffsetX` | `number` | `0` |
| `kikuChatOffsetY` | `number` | `0` |
| `kikuNameplateOffsetX` | `number` | `0` |
| `kikuNameplateOffsetY` | `number` | `0` |
| `kikuBodyOffsetX` | `number` | `0` |
| `kikuBodyOffsetY` | `number` | `0` |
| `kikuRoleMarkerOffsetX` | `number` | `0` |
| `kikuRoleMarkerOffsetY` | `number` | `0` |
| `kikuPawOffsetX` | `number` | `0` |
| `kikuPawOffsetY` | `number` | `0` |
| `kikuFlowerOffsetX` | `number` | `0` |
| `kikuFlowerOffsetY` | `number` | `0` |
| `fontSize` | `number` | `16` |
| `fontFamily` | `string` | `'Inter'` |
| `fontWeight` | `string` | `'500'` |
| `lineHeight` | `number` | `1.4` |
| `letterSpacing` | `number` | `0` |
| `textAlign` | `'left' \| 'center' \| 'right'` | `'left'` |
| `usernameOnSeparateLine` | `boolean` | `false` |
| `usernameFontSize` | `number` | `0` |
| `usernameFontWeight` | `string` | `'700'` |
| `usernameTextTransform` | `'none' \| 'uppercase' \| 'lowercase' \| 'capitalize'` | `'none'` |
| `usernameLetterSpacing` | `number` | `0` |
| `usernamePill` | `boolean` | `false` |
| `usernamePillBg` | `string` | `'#000000'` |
| `usernamePillOpacity` | `number` | `28` |
| `usernameColorCorrection` | `'none' \| 'boost' \| 'soften'` | `'none'` |
| `usernameGradientEnd` | `string` | `'#ff007f'` |
| `textColor` | `string` | `'#ffffff'` |
| `usernameColor` | `'twitch' \| 'custom'` | `'twitch'` |
| `customUsernameColor` | `string` | `'#9146ff'` |
| `timestampColor` | `string` | `'#888888'` |
| `timestampFontSize` | `number` | `10` |
| `timestampOpacity` | `number` | `85` |
| `repeatBadgeFontSize` | `number` | `10` |
| `repeatBadgeColor` | `string` | `'#ffffff'` |
| `repeatBadgeBg` | `string` | `'#9146ff'` |
| `repeatBadgeBgOpacity` | `number` | `100` |
| `showTimestamp` | `boolean` | `false` |
| `messageStylePreset` | `'custom' \| 'classic' \| 'glassRibbon' \| 'neonFrame' \| 'softPill' \| 'minimalInk' \| 'terminal'` | `'classic'` |
| `bubbleBackgroundMode` | `'solid' \| 'gradient' \| 'glass' \| 'none'` | `'solid'` |
| `messageBg` | `string` | `'#1a1a2e'` |
| `messageBgOpacity` | `number` | `80` |
| `messageGradientStart` | `string` | `'#1a1a2e'` |
| `messageGradientEnd` | `string` | `'#0e0e10'` |
| `messageGradientAngle` | `number` | `135` |
| `messageGradientSpeed` | `number` | `12` |
| `messageBackgroundNoise` | `boolean` | `false` |
| `messagePattern` | `'none' \| 'dots' \| 'scanlines' \| 'diagonal'` | `'none'` |
| `animatedGradient` | `boolean` | `false` |
| `messageShadow` | `'none' \| 'soft' \| 'deep' \| 'glow' \| 'whiteGlow'` | `'none'` |
| `messagePadding` | `number` | `10` |
| `messageBorderRadius` | `number` | `8` |
| `messageGap` | `number` | `6` |
| `messageBorderColor` | `string` | `'#9146ff'` |
| `messageBorderWidth` | `number` | `0` |
| `messageBorderLeft` | `boolean` | `false` |
| `accentVariant` | `'solid' \| 'gradient' \| 'animated' \| 'corner' \| 'underline'` | `'solid'` |
| `accentColorSource` | `'custom' \| 'username' \| 'role'` | `'custom'` |
| `cornerAccent` | `boolean` | `false` |
| `underlineUsername` | `boolean` | `false` |
| `backdropBlur` | `number` | `0` |
| `messageDecorationPreset` | `'none' \| 'cozyMug' \| 'neutralTape' \| 'vibeWave' \| 'botanicalSprig' \| 'paperFlower' \| 'bunnyEars' \| 'custom'` | `'none'` |
| `messageDecorationCustomUrl` | `string` | `''` |
| `messageDecorationPosition` | `'left' \| 'right' \| 'top-left' \| 'top-right' \| 'bottom-left' \| 'bottom-right'` | `'left'` |
| `messageDecorationSize` | `number` | `56` |
| `messageDecorationOpacity` | `number` | `86` |
| `messageDecorationOffsetX` | `number` | `0` |
| `messageDecorationOffsetY` | `number` | `0` |
| `bubbleSkinPreset` | `'none' \| 'cozyMug' \| 'neutralLinen' \| 'vibeWave' \| 'botanicalLeaf' \| 'custom'` | `'none'` |
| `bubbleSkinCustomUrl` | `string` | `''` |
| `bubbleSkinOpacity` | `number` | `82` |
| `bubbleSkinOutset` | `number` | `7` |
| `bubbleSkinOffsetX` | `number` | `0` |
| `bubbleSkinOffsetY` | `number` | `0` |
| `chatFrameDecorationPreset` | `'none' \| 'botanicalVine' \| 'neutralArch' \| 'pearlDots' \| 'vibeRibbon' \| 'custom'` | `'none'` |
| `chatFrameDecorationCustomUrl` | `string` | `''` |
| `chatFrameDecorationPosition` | `'top-left' \| 'top-right' \| 'bottom-left' \| 'bottom-right' \| 'center-left' \| 'center-right'` | `'top-left'` |
| `chatFrameDecorationSize` | `number` | `150` |
| `chatFrameDecorationOpacity` | `number` | `62` |
| `chatFrameDecorationOffsetX` | `number` | `0` |
| `chatFrameDecorationOffsetY` | `number` | `0` |
| `textShadow` | `'none' \| 'dark' \| 'glow'` | `'dark'` |
| `glowColor` | `string` | `'#9146ff'` |
| `messageTextStrokeWidth` | `number` | `0` |
| `messageTextStrokeColor` | `string` | `'#000000'` |
| `messageMaxLines` | `number` | `0` |
| `messageTextOpacity` | `number` | `100` |
| `bodyEmphasis` | `'none' \| 'firstWord' \| 'mentions'` | `'none'` |
| `readabilityMode` | `'off' \| 'safe' \| 'highContrast'` | `'off'` |
| `contrastGuard` | `boolean` | `true` |
| `minReadableFontSize` | `number` | `14` |
| `longWordMode` | `'wrap' \| 'break' \| 'truncate'` | `'break'` |
| `highlightSubs` | `boolean` | `false` |
| `subHighlightColor` | `string` | `'#1a0a3a'` |
| `highlightMods` | `boolean` | `false` |
| `modHighlightColor` | `string` | `'#001f0d'` |
| `broadcasterHighlightColor` | `string` | `'#ff682e'` |
| `highlightVips` | `boolean` | `false` |
| `vipHighlightColor` | `string` | `'#1a0a1a'` |
| `roleStyleIntensity` | `'off' \| 'low' \| 'medium' \| 'high'` | `'medium'` |
| `showBadges` | `boolean` | `true` |
| `badgeSize` | `number` | `18` |
| `badgeStyle` | `'native' \| 'mono' \| 'hidden' \| 'grouped'` | `'native'` |
| `badgePosition` | `'beforeName' \| 'aboveName' \| 'right'` | `'beforeName'` |
| `badgeOpacity` | `number` | `100` |
| `animationIn` | `'none' \| 'fadeIn' \| 'slideLeft' \| 'slideRight' \| 'slideUp' \| 'popIn' \| 'bounceIn'` | `'slideLeft'` |
| `animationOut` | `'none' \| 'fadeOut' \| 'slideOutLeft' \| 'slideOutRight' \| 'shrinkOut'` | `'fadeOut'` |
| `animationSpeed` | `number` | `300` |
| `motionPreset` | `'soft' \| 'snap' \| 'arcade'` | `'soft'` |
| `revealSequence` | `'whole' \| 'staggered'` | `'whole'` |
| `reducedMotion` | `boolean` | `false` |
| `particleMode` | `'off' \| 'roles' \| 'events' \| 'all'` | `'roles'` |
| `showEmotes` | `boolean` | `true` |
| `emoteSize` | `number` | `28` |
| `emoteOnlyScale` | `number` | `1.4` |
| `hideBots` | `boolean` | `true` |
| `hideCommands` | `boolean` | `true` |
| `linkHandling` | `'show' \| 'hide' \| 'replace'` | `'show'` |
| `linkReplacement` | `string` | `'[link]'` |
| `highlightMentions` | `boolean` | `false` |
| `mentionColor` | `string` | `'#ffeb3b'` |
| `streamerName` | `string` | `''` |
| `collapseSameUser` | `boolean` | `false` |
| `priorityMode` | `boolean` | `false` |
| `theme` | `'custom' \| 'minimal' \| 'glass' \| 'neon' \| 'retro' \| 'dark' \| 'light' \| 'kawaii' \| 'kiku'` | `'dark'` |
| `layoutStyle` | `'vertical' \| 'inline' \| 'bento'` | `'vertical'` |
| `enableSpamCollapse` | `boolean` | `true` |
| `enableRainbowBorder` | `boolean` | `false` |
| `enableParticles` | `boolean` | `false` |
| `nicknameGradient` | `boolean` | `false` |
| `textGlowIntensity` | `number` | `1` |
| `enableMessageTilt` | `boolean` | `false` |
| `enableSubStyles` | `boolean` | `true` |
| `enableModStyles` | `boolean` | `true` |
| `enableBroadcasterStyle` | `boolean` | `true` |
| `enableBitsStyles` | `boolean` | `true` |
| `enableShimmer` | `boolean` | `true` |
| `eventCardTemplate` | `'compact' \| 'banner' \| 'hero'` | `'compact'` |
| `heroEvents` | `boolean` | `true` |
| `eventLabelMode` | `'iconText' \| 'text' \| 'icon'` | `'iconText'` |
| `eventLabelFontSize` | `number` | `12` |
| `eventLabelFontWeight` | `number` | `800` |
| `eventLabelColor` | `string` | `'#ffffff'` |
| `eventLabelOpacity` | `number` | `100` |
| `eventLabelBg` | `string` | `'#21182b'` |
| `eventLabelBgOpacity` | `number` | `90` |
| `eventLabelBorderColor` | `string` | `'#b794d6'` |
| `eventLabelBorderWidth` | `number` | `1` |
| `eventLabelTextStrokeWidth` | `number` | `0` |
| `eventLabelTextStrokeColor` | `string` | `'#000000'` |
| `eventLabelGlowIntensity` | `number` | `0` |
| `eventLabelGlowColor` | `string` | `'#ffd166'` |
| `eventLabelPaddingX` | `number` | `6` |
| `eventLabelPaddingY` | `number` | `2` |
| `eventLabelRadius` | `number` | `6` |
| `eventDurationMultiplier` | `number` | `1.5` |
| `showDiagnostics` | `boolean` | `false` |
| `configVersion` | `number` | `3` |

## Связанные контракты

- [Карта проекта](PROJECT_MAP.md): владельцы конфигурации и пути данных.
- [Разработка](DEVELOPMENT.md): добавление полей, пресетов и тестов.
- [Словарь](../GLOSSARY.md) объясняет различия между оформлением, сценой и шаблоном.

Размер холста Kiku зависит от сцены. Вариант `transparent` использует 950 × 790 px, `room` — 1920 × 1080 px, `bubbles` — 500 × 790 px. Канал, фильтры, лимит и время показа можно менять. [kikuPreset.ts](../src/utils/kikuPreset.ts) определяет совместимые параметры. Для «Котиков» студия использует вертикальную ленту, а размер источника по умолчанию равен 400 × 640 px.
