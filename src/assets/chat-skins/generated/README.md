# Наборы графики для OBS

Здесь сохранены шесть наборов с исходными sheets, прозрачными экспортами и графикой приложения. Подробная карта и ограничения подготовки описаны в [docs/ASSETS.md](../../../../docs/ASSETS.md).

## Наборы

- `porcelain-tea`
- `moonlit-linen`
- `sage-glass`
- `velvet-pearl`
- `aurora-loft`
- `sterile-broadcast`

Каждый набор содержит:

- `source-sheet.png` — сохранённый исходный sheet.
- `source-sheet-alpha.png` — sheet после подготовки прозрачности.
- `chat-frame.png` / `.webp` — рамку окна чата.
- `bubble-skin.png` / `.webp` — графику карточки сообщения.
- `message-ornament.png` / `.webp` — декорацию сообщения.
- `nameplate.png` / `.webp` — отдельную плашку имени.
- `divider.png` / `.webp` — разделитель.
- `corner-cluster.png` / `.webp` — угловую декорацию окна.

В `src/utils/chatSkinAssets.ts` из каждого набора импортируются `message-ornament.webp`, `bubble-skin.webp` и `corner-cluster.webp`. Другие slots, PNG, sheets и contact sheet не импортируются в runtime и доступны для ручной композиции в OBS.

`manifest.json` фиксирует имена и размеры экспортов. После замены обновляйте его и проверяйте альфу на тёмном, светлом и шумном фоне. `obs-pack-contact-sheet.png` показывает обзор assets, но не проверяет их качество.

Custom bubble skin растягивается через `background-size: 100% 100%`: проверяйте карточки разной длины. Все импортируемые наборы входят в единый HTML независимо от выбранного pack.

Полного скрипта повторной генерации sheets, удаления chroma key и crop этих наборов в репозитории нет. Историческая дата подготовки первых packs не подтверждает дату или происхождение всех файлов. Условия распространения художественных материалов требуют отдельного подтверждения; лицензия здесь не назначается.
