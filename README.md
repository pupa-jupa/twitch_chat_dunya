# 💬 TwitchChatOverlay

> Красивый, кастомизируемый оверлей чата Twitch для OBS Studio — полностью self-hosted, без сторонних сервисов и OAuth токенов.

![Preview](https://img.shields.io/badge/OBS-Browser_Source-purple?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)
![Tech](https://img.shields.io/badge/Stack-React_+_Vite_+_Tailwind-blue?style=flat-square)

---

## ✨ Возможности

- 🔌 **Без OAuth токена** — анонимное подключение к Twitch IRC через WebSocket
- 🎨 **8 готовых тем** — Dark, Glass, Neon, Minimal, Retro, Light, Kawaii и Kiku
- 💠 **Пресеты карточек сообщений** — Classic, Glass, Glow, Soft, Ink, Mono
- 🧭 **Vibe packs и scene profiles** — Studio, Cafe, Lo-fi, Botanic, Editorial, Pastel; Gameplay, Chatting, BRB, Ticker
- ✍️ **10+ Google шрифтов** — Inter, Orbitron, Press Start 2P и другие
- 🧩 **Глубокая настройка текста и фонов** — градиенты, стекло, outline, max lines, стиль ников
- 📐 **Layout templates и композиция** — Classic Bubble, Streamer Card, Compact Line, Event First, Bento Priority
- 👁 **OBS readability tools** — contrast guard, high contrast mode, safe-area, noisy-scene preview
- 🛠 **Power user режим** — diagnostics, import/export JSON, расширенный URL config
- ✨ **7 анимаций появления** и 4 анимации исчезновения сообщений
- 🏅 **Бейджи Twitch** — Broadcaster, Moderator, VIP, Subscriber и др.
- 😊 **Нативные Twitch эмоуты** с поддержкой анимированных эмоутов
- 🤖 **Фильтрация ботов** — скрывает Nightbot, Streamlabs, StreamElements и др.
- 🌑 **Прозрачный фон** — идеально для OBS Browser Source
- 📦 **Один HTML файл** — работает без сервера, как локальный файл
- 🛠️ **Визуальный конфигуратор** с live-превью

---

## 🚀 Запуск

### Продакшен: один локальный файл (рекомендуется для стрима)

1. Один раз установите зависимости:

   ```bash
   npm install
   ```

2. После изменений в проекте соберите продакшен-файл:

   ```bash
   npm run build
   ```

3. Результат находится в `dist/index.html`. Оставьте этот файл в постоянной папке: при переносе файла путь в OBS придётся обновить.
4. Откройте `dist/index.html` обычным браузером, настройте чат и нажмите **«Копировать URL»**.
5. Конфигуратор сформирует полный адрес вида `file:///C:/.../dist/index.html?...&mode=overlay`.
6. Добавьте этот адрес в OBS по инструкции ниже. После этого браузерную вкладку можно закрыть.

Во время стрима не требуются `npm run dev`, запущенный терминал или открытая вкладка Chrome. OBS самостоятельно загружает самодостаточный `dist/index.html`. Пересобирать файл нужно только после изменений в коде; изменение настроек в URL пересборки не требует.

### Разработка: Vite dev server

```bash
npm install
npm run dev
```

Откройте адрес, который напечатал Vite, обычно `http://127.0.0.1:5173/`. Если в OBS вставлен URL `http://127.0.0.1:5173/...`, терминал с `npm run dev` должен работать всё время теста или стрима. Вкладку конфигуратора в Chrome после копирования URL можно закрыть.

Этот режим предназначен для разработки и быстрой проверки изменений, а не для постоянного стриминга.

### Продакшен через localhost (необязательная альтернатива)

```bash
npm run build
npm run preview -- --host 127.0.0.1
```

Используйте этот вариант, если окружение не принимает `file:///` URL. OBS получает адрес, который напечатал preview-сервер. Терминал с `npm run preview` должен оставаться запущенным всё время.

---

## 📺 Настройка в OBS Studio

1. В OBS откройте **Sources (Источники)** → **`+`** → **Browser (Браузер)**.
2. Для рекомендуемого локального продакшен-режима оставьте **Local file (Локальный файл)** выключенным. Это важно: полный `file:///.../index.html?...` адрес с параметрами нужно вставить именно в поле **URL**.
3. Вставьте URL, скопированный из конфигуратора.
4. Укажите **Width** и **Height** точно как показано над предпросмотром. Например, Kiku «Прозрачный чат» использует `950×790`, а Kiku «Комната» — `1920×1080`. Не используйте старое универсальное значение `400×600`, если конфигуратор показывает другой холст.
5. Включите **Shutdown source when not visible**: неактивная сцена выгрузит Browser Source и освободит ресурсы.
6. Обычно оставьте **Refresh browser when scene becomes active** выключенным. Включайте его только когда намеренно нужен полный сброс и новое подключение к Twitch при каждом входе в сцену.
7. Установите пользовательскую частоту **30 FPS**. Используйте 60 FPS только если действительно нужны особо плавные непрерывные эффекты.
8. Нажмите **OK**, разместите источник на сцене и для точной позиции используйте ПКМ → **Transform** → **Edit Transform**.

Фон оверлея прозрачен по умолчанию. Дополнительную общую прозрачность можно задать фильтром OBS **Color Correction → Opacity**.

Подробное описание Browser Source есть в [официальной справке OBS](https://obsproject.com/kb/browser-source).

---

## ⚙️ URL-параметры

Все настройки хранятся в URL как query-параметры. Вы можете редактировать их вручную:

```
https://your-host/index.html?mode=overlay&channel=xqc&theme=dark&fontSize=16&...
```

### Основные параметры

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `mode` | — | `overlay` = режим оверлея (без UI конфигуратора) |
| `channel` | — | Имя Twitch-канала (без #) |
| `theme` | `dark` | Тема: `dark`, `glass`, `neon`, `minimal`, `retro`, `light`, `kawaii`, `kiku` |

### Шрифт и текст

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `fontFamily` | `Inter` | Название шрифта (Google Fonts) |
| `fontWeight` | `500` | Жирность: 300/400/500/600/700/800 |
| `fontSize` | `16` | Размер в пикселях |
| `lineHeight` | `1.4` | Межстрочный интервал |
| `letterSpacing` | `0` | Межбуквенный интервал в px |
| `usernameFontSize` | `0` | Размер имени в px, `0` = как основной текст |
| `usernameFontWeight` | `700` | Жирность имени |
| `usernameTextTransform` | `none` | Регистр имени: `none`, `uppercase`, `lowercase`, `capitalize` |
| `usernameLetterSpacing` | `0` | Межбуквенный интервал имени в px |
| `messageMaxLines` | `0` | Максимум строк сообщения, `0` = без ограничения |

### Цвета

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `textColor` | `#ffffff` | Цвет текста сообщений |
| `usernameColor` | `twitch` | `twitch` или `custom` |
| `customUsernameColor` | `#9146ff` | Свой цвет для имён |
| `textShadow` | `dark` | `none`, `dark`, `glow` |
| `glowColor` | `#9146ff` | Цвет неонового свечения |
| `messageTextStrokeWidth` | `0` | Толщина outline текста в px |
| `messageTextStrokeColor` | `#000000` | Цвет outline текста |

### Фон сообщений

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `messageStylePreset` | `classic` | Пресет карточки: Classic, Glass, Glow, Soft, Ink, Mono, Custom |
| `bubbleBackgroundMode` | `solid` | Тип фона: `solid`, `gradient`, `glass`, `none` |
| `messageBg` | `#0e0e10` | Цвет фона (HEX) |
| `messageBgOpacity` | `90` | Прозрачность фона 0–100% |
| `messageGradientStart` | `#1a1a2e` | Первый цвет градиента |
| `messageGradientEnd` | `#0e0e10` | Второй цвет градиента |
| `messageGradientAngle` | `135` | Угол градиента в градусах |
| `messageBackgroundNoise` | `false` | Лёгкая зернистая текстура поверх фона |
| `messageShadow` | `none` | Тень карточки: `none`, `soft`, `deep`, `glow` |
| `messageBorderRadius` | `8` | Скругление углов в px |
| `messagePadding` | `10` | Внутренний отступ в px |
| `messageGap` | `6` | Расстояние между сообщениями |
| `messageBorderWidth` | `0` | Толщина рамки (0 = нет) |
| `messageBorderLeft` | `false` | Акцент-рамка слева |
| `messageBorderColor` | `#9146ff` | Цвет рамки |

### Ассеты и баблы

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `visualAssetPack` | `none` | Быстрый набор ассетов: `none`, `cozy`, `neutral`, `vibe`, `botanical` |
| `bubbleSkinPreset` | `none` | Масштабируемая CSS-рамка каждого сообщения: `none`, `cozyMug`, `neutralLinen`, `vibeWave`, `botanicalLeaf`, `custom` |
| `bubbleSkinCustomUrl` | — | Свой URL или data URL для custom bubble skin; custom-картинки показываются без растяжения |
| `bubbleSkinOpacity` | `82` | Прозрачность bubble skin 0-100% |
| `bubbleSkinOutset` | `7` | Насколько skin выходит за границы сообщения |
| `messageDecorationPreset` | `none` | Ассет рядом с каждым сообщением: `cozyMug`, `neutralTape`, `vibeWave`, `botanicalSprig`, `paperFlower`, `custom` |
| `messageDecorationCustomUrl` | — | Свой URL или data URL для message decoration |
| `messageDecorationPosition` | `left` | Позиция ассета у сообщения |
| `messageDecorationSize` | `56` | Размер ассета у сообщения в px |
| `messageDecorationOpacity` | `86` | Прозрачность ассета у сообщения |
| `chatFrameDecorationPreset` | `none` | Ассет окна чата: `botanicalVine`, `neutralArch`, `pearlDots`, `vibeRibbon`, `custom` |
| `chatFrameDecorationCustomUrl` | — | Свой URL или data URL для chat frame decoration |
| `chatFrameDecorationPosition` | `top-left` | Позиция ассета окна чата |
| `chatFrameDecorationSize` | `150` | Размер ассета окна чата в px |
| `chatFrameDecorationOpacity` | `62` | Прозрачность ассета окна чата |

Встроенные декоративные ассеты лежат в `src/assets/chat-skins/*.webp`, source PNG на хромакее - в `src/assets/chat-skins/source/`.
Встроенные bubble skins рисуются CSS-рамками, чтобы текст всегда лежал внутри рамки без растяжения raster-изображения.
Пользовательские upload-ассеты сохраняются в конфиг как data URL, поэтому для OBS-сцен лучше использовать небольшие WebP или внешний URL.

### Анимации

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `animationIn` | `slideLeft` | Появление: `none`, `fadeIn`, `slideLeft`, `slideRight`, `slideUp`, `popIn`, `bounceIn` |
| `animationOut` | `fadeOut` | Исчезновение: `none`, `fadeOut`, `slideOutLeft`, `slideOutRight`, `shrinkOut` |
| `animationSpeed` | `300` | Скорость анимации в мс |

### Компоновка

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `direction` | `bottom-to-top` | Направление: `bottom-to-top`, `top-to-bottom` |
| `maxMessages` | `15` | Макс. сообщений одновременно |
| `hideAfter` | `30` | Скрывать через N секунд (0 = никогда) |
| `layoutTemplate` | `classicBubble` | `classicBubble`, `streamerCard`, `compactLine`, `eventFirst`, `bentoPriority` |
| `density` | `normal` | Плотность: `compact`, `normal`, `relaxed` |
| `sceneProfile` | `custom` | `custom`, `gameplay`, `chatting`, `brb`, `horizontal` |
| `stylePack` | `none` | `none`, `softStudio`, `cozyCafe`, `lofiDusk`, `botanicalGlass`, `editorialInk`, `pastelCloud` |
| `chatAnchor` | `bottom-left` | Якорь чата внутри OBS-источника |
| `safeAreaX/Y` | `4` | Отступы от краёв canvas в px |

### Контейнер и читаемость

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `chatFrameStyle` | `none` | Контейнер: `none`, `subtle`, `glass`, `solid` |
| `chatFrameOpacity` | `0` | Прозрачность контейнера |
| `readabilityMode` | `off` | `off`, `safe`, `highContrast` |
| `contrastGuard` | `true` | Предупреждения о плохой читаемости |
| `minReadableFontSize` | `14` | Минимальный размер текста при guard |
| `longWordMode` | `break` | `wrap`, `break`, `truncate` |

### Фильтры и контент

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `linkHandling` | `show` | `show`, `hide`, `replace` |
| `linkReplacement` | `[link]` | Текст замены ссылок |
| `highlightMentions` | `false` | Подсвечивать `@streamerName` |
| `streamerName` | — | Ник канала для mention highlight |
| `collapseSameUser` | `false` | Склеивать соседние сообщения одного автора |
| `priorityMode` | `false` | Поднимать роли/события в визуальном приоритете |

### Фильтры и прочее

| Параметр | По умолчанию | Описание |
|----------|-------------|----------|
| `hideBots` | `true` | Скрывать ботов |
| `hideCommands` | `true` | Скрывать команды (!) |
| `showBadges` | `true` | Показывать бейджи |
| `showEmotes` | `true` | Показывать эмоуты |
| `emoteSize` | `28` | Размер эмоутов в px |
| `showTimestamp` | `false` | Показывать время |
| `enableSubStyles` | `true` | Премиум-карточки сабов и ресабов |
| `enableModStyles` | `true` | Акцентный стиль модераторов |
| `enableBroadcasterStyle` | `true` | Премиум-стиль стримера |
| `enableBitsStyles` | `true` | Тирированные карточки Bits |
| `enableShimmer` | `true` | Световая волна на специальных карточках |

---

## 🎨 Темы оформления

| Тема | Описание |
|------|----------|
| 🌑 **Dark** | Тёмный фон, белый текст, фиолетовые акценты |
| 🔮 **Glass** | Полупрозрачный стеклянный эффект |
| ⚡ **Neon** | Неоновое свечение, шрифт Orbitron |
| ✏️ **Minimal** | Минимализм, акцент-рамка слева, прозрачный фон |
| 👾 **Retro** | Зелёный на чёрном, Courier New, терминальный стиль |
| ☀️ **Light** | Светлая тема, белый фон |

---

## 🔧 Техническая информация

### Как это работает

1. **Подключение к Twitch IRC** через WebSocket (`wss://irc-ws.chat.twitch.tv:443`)
2. **Анонимное подключение** с ником `justinfan{random}` — не требует OAuth токена
3. **Запрос capabilities** (`twitch.tv/tags twitch.tv/commands`) для получения метаданных (цвет, бейджи, эмоуты)
4. **Парсинг IRC сообщений** — извлечение тегов, имён пользователей, эмоутов
5. **Рендер в React** с CSS-анимациями через Keyframes

### Поддерживаемые события IRC

| Команда | Действие |
|---------|----------|
| `PRIVMSG` | Отображение сообщения |
| `CLEARCHAT` | Очистка чата или удаление сообщений пользователя |
| `CLEARMSG` | Удаление конкретного сообщения |
| `PING` | Автоматический ответ PONG (keep-alive) |

### Зависимости

```json
{
  "react": "19.x",
  "vite": "7.x",
  "tailwindcss": "4.x",
  "vite-plugin-singlefile": "2.x"
}
```

---

## ❓ Часто задаваемые вопросы

**Q: Нужно ли держать dev server запущенным во время стрима?**  
A: Только если OBS использует URL вида `http://127.0.0.1:5173/...` от `npm run dev` или адрес от `npm run preview`. Для рекомендуемого `file:///.../dist/index.html?...` URL сервер, терминал и открытая вкладка браузера не нужны.

**Q: Нужен ли OAuth токен Twitch?**  
A: Нет! Используется полностью анонимное read-only подключение.

**Q: Работают ли BTTV / FFZ / 7TV эмоуты?**  
A: Нативные Twitch-эмоуты поддерживаются полностью. BTTV/FFZ/7TV планируется добавить в следующих версиях.

**Q: Что если чат не подключается?**  
A: Проверьте:
- Имя канала вводится строчными буквами, без # и пробелов
- OBS имеет доступ к интернету
- Канал существует и не заблокирован

**Q: Можно ли использовать на нескольких мониторах?**  
A: Да! Browser Source работает как обычный источник в OBS и виден только на стриме.

**Q: Как изменить размер чата?**  
A: Измените Width/Height в настройках Browser Source в OBS, или потяните за углы источника на холсте.

**Q: Где хранятся настройки?**  
A: Все настройки хранятся в URL (query string). Сохраните URL — и ваши настройки никуда не денутся.

---

## 📊 Сравнение с популярными решениями

| Инструмент | Бесплатно | Токен OAuth | Self-hosted | Кастомизация |
|-----------|:---------:|:-----------:|:-----------:|:------------:|
| **TwitchChatOverlay** | ✅ | ❌ | ✅ | ⭐⭐⭐⭐⭐ |
| StreamElements | ✅ | ✅ | ❌ | ⭐⭐⭐⭐ |
| Streamlabs Chat Box | ✅ | ✅ | ❌ | ⭐⭐⭐⭐ |
| KapChat (NightDev) | ✅ | ❌ | ❌ | ⭐⭐ |
| Ghost Chat | ✅ | ❌ | ✅ | ⭐⭐⭐ |
| Chat Designer for Twitch | ✅ | ❌ | ✅ | ⭐⭐⭐⭐ |

---

## 📄 Лицензия

MIT License — свободно используйте, модифицируйте и распространяйте.

---

## 🙏 Благодарности

- [Twitch IRC Documentation](https://dev.twitch.tv/docs/irc/)
- [tmi.js](https://tmijs.com/) — за вдохновение
- [Chat Designer for Twitch](https://obsproject.com/forum/resources/chat-designer-for-twitch.1727/) — за идеи
