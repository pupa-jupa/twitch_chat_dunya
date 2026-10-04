# TwitchChatOverlay: аудит и доведение рабочих сценариев

Дата: 2026-10-04. Область: существующий клиентский проект и его документация. Пользователь разрешил любые обоснованные изменения, включая интерфейс.

## Цель и критерии готовности

До исследования создать приватный GitHub-репозиторий и сохранить исходный проект. Изучить все исполняемые модули, тесты, документацию и pipeline ассетов. Исправить воспроизведённые нарушения в сценариях «конфигуратор → превью → Twitch → URL → OBS», сохранить самодостаточную HTML-сборку, описать устройство и фактические ограничения.

Успех: приватность remote подтверждена; исходное состояние сохранено отдельным коммитом; чистая установка через npm воспроизводима; typecheck, тесты и build проходят; проверены desktop/mobile, JSON/URL, локальный HTML и реальное anonymous IRC соединение; изменения независимо просмотрены. Проверку в браузере и протоколе нельзя называть тестом внутри OBS.

## Выбранный подход

Использовать существующие React/Vite/Tailwind и художественные ассеты. Выделить протокол и владение Twitch-сессией из React-хука, ввести один normalizer входных данных и чистую атомарную модель конфигуратора. Сохранить existing rendering/FLIP, исправляя наблюдаемые дефекты идентичности сообщений, Unicode и масштаба перетаскивания.

Рассматривались полная перепись UI/транспорта и ограничение работы только документацией. Перепись увеличивает риск потери уже реализованного Kiku-оформления; одна документация оставляет воспроизведённые ошибки при обычном использовании. Целевые модульные изменения дают проверяемые границы без нового backend или OAuth-подсистемы.

## Границы и контракты

- `twitchIrc`: строка IRC → типизированные команды/ChatMessage, отдельные login и displayName, inclusive позиции эмоутов в Unicode code points.
- `twitchChatClient`: один socket, bounded history/dedupe, moderation, retry, handshake/watchdog timers; subscribe через snapshot callback; `dispose` освобождает ресурсы.
- `useTwitchChat`: React lifetime adapter; изменение filters/limit/callback не пересоздаёт соединение.
- `normalizeOverlayConfig(input: unknown, base?: OverlayConfig)`: total функция; type/enum/number/color/URL validation; неизвестные поля игнорируются, invalid values используют base/defaults.
- `configuratorConfigReducer`: config и pre-Kiku snapshot меняются атомарно, transitions чистые при StrictMode replay.
- Persistence: localStorage envelope `{config,savedBeforeKiku}`, совместимость с прежним plain config; исключения storage/clipboard оставляют рабочую in-memory конфигурацию и ручной путь переноса.
- URL: defaults → theme → scene → style → artwork → message preset → explicit values → Kiku constraints. Invalid preset нельзя вызывать до validation.
- UI: читаемое мобильное превью, доступные имена controls, объявленные selected states, native dialogs для manual copy/import, drag в координатах OBS canvas.

## Верификация и ограничения

Регрессионные тесты сначала воспроизводят конкретные ошибки. Protocol/lifecycle tests используют контролируемую внешнюю границу WebSocket и fake timers, сохраняя настоящий клиент. Browser smoke проверяет фактический UI и production HTML; попытка `file:///` отклонена браузерной автоматизацией, поэтому использован тот же build через HTTP и структурная проверка встроенных ресурсов. Прямой file/OBS runtime не подтверждён. CI выполняет locked install, typecheck, config reference, tests, standalone build.

События отображаются только если Twitch доставил их анонимной IRC-сессии. Готовая страница требует сеть для Twitch, CDN эмоутов/бейджей, Google Fonts и внешних картинок. Kiku font/artwork встроены. Внешний artist PDF/PyMuPDF не требуется для обычной сборки. Live callbacks не отправляют chat messages.

Исторические specs/plans остаются evidence времени разработки, текущие контракты описаны в `docs/PROJECT_MAP.md`, `docs/DEVELOPMENT.md`, `docs/ASSETS.md` и README.
