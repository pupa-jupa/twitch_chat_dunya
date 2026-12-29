# Ассеты и подготовка графики

Приложение использует готовые WebP/SVG и CSS-декорации. Vite встраивает импортированные ресурсы в production HTML. Художественные исходники и файлы для ручной композиции в OBS хранятся рядом, но не все входят в приложение.

## Карта ресурсов

| Путь | Назначение | Использование |
| --- | --- | --- |
| `src/assets/pearl/*.svg` | Щенок, котёнок, зайчонок и мишка | `CatHead.tsx` |
| `src/assets/newyear/*.svg` | Оленёнок, пингвинёнок, песец, белый медвежонок и три украшения | `CatHead.tsx` и `newYear.css` |
| `src/assets/chat-skins/*.webp` | Четыре декорации окна и пять декораций сообщения | Runtime imports в `chatSkinAssets.ts` |
| `src/assets/chat-skins/source/*.png` | Сохранённые исходные изображения | Не импортируются |
| `src/assets/chat-skins/asset-contact-sheet.png` | Обзор декораций | Не импортируется |
| `src/assets/chat-skins/generated/*` | Шесть наборов с sheets и экспортированными slots | По три WebP из каждого pack |
| `src/assets/chat-skins/generated/manifest.json` | Имена файлов и размеры экспортов | Документирует assets; не управляет imports |
| `src/assets/dusk.svg` | Векторный фон «Закат», нарисованный для студии | Только предпросмотр через `studio.css` |
| `src/assets/kiku/kiku-room.webp` | Готовый фон комнаты | `KikuStage.tsx` и миниатюра в `StudioArt.tsx` |
| `src/assets/kiku/kiku-overlay-vectors.svg` | Рамка и украшения | `KikuFrame.tsx` и миниатюра в `StudioArt.tsx` |
| `src/assets/kiku/kiku-message-vectors.svg` | Source для производных SVG | Генератор и asset tests |
| `src/assets/kiku/kiku-message-base.svg` | Основная графика карточек | `KikuMessage.tsx` |
| `src/assets/kiku/kiku-message-paws.svg` | Графика лапок | `KikuMessage.tsx` |
| `src/assets/kiku/kiku-message-flowers.svg` | Нижние правые цветочки с листьями и стеблем | `KikuMessage.tsx` |

Обычные bubble presets `cozyMug`, `neutralLinen`, `vibeWave`, `botanicalLeaf` рисуются CSS. `BunnyEars.tsx` рисует декорацию inline SVG без отдельного raster asset.

В шаблоне «Котики» используются четыре [перламутровые мордочки](../src/assets/pearl) с общей областью 120 × 104. [CatHead.tsx](../src/components/CatHead.tsx) выбирает SVG по хешу логина и назначает каждому экземпляру собственные идентификаторы для градиентов и масок. В разметку попадают только встроенные файлы проекта. При правке SVG сохраняйте классы анимированных групп и локальные ссылки вида `url(#id)`. [pearlPets.css](../src/components/pearlPets.css) управляет переливом, эмоциями и морганием, а [catMessage.css](../src/components/catMessage.css) задаёт размер, наклон и движение карточки. Графика и шрифт Comfortaa входят в HTML.

Вариант [«Новый год»](../src/assets/newyear) нарисован для этого проекта в SVG. У каждого персонажа собственный силуэт, а группы для глаз и мимики совместимы с обычным вариантом. [newYear.css](../src/components/newYear.css) добавляет движения украшений и оформление лент. При переключении через [useCatThemeSwitch](../src/hooks/useCatThemeSwitch.ts) меняется `catTheme`, идентификаторы сообщений и подключение к Twitch сохраняются.

Встроенные наборы импортируются статически. Выбор одного pack или Kiku `bubbles` скрывает ненужную графику при рендере, но не исключает её bytes из единого HTML. Добавление pack увеличивает сборку.

## Generated packs

| Папка | Значение `visualAssetPack` | Название |
| --- | --- | --- |
| `porcelain-tea` | `porcelainTea` | Porcelain Tea |
| `moonlit-linen` | `moonlitLinen` | Moonlit Linen |
| `sage-glass` | `sageGlass` | Sage Glass |
| `velvet-pearl` | `velvetPearl` | Velvet Pearl |
| `aurora-loft` | `auroraLoft` | Aurora Loft |
| `sterile-broadcast` | `sterileBroadcast` | Sterile Broadcast |

У каждого pack сохранены `source-sheet.png`, `source-sheet-alpha.png` и шесть slots в PNG и WebP: `chat-frame`, `bubble-skin`, `message-ornament`, `nameplate`, `divider`, `corner-cluster`.

В приложение подключены `bubble-skin.webp`, `message-ornament.webp`, `corner-cluster.webp`. Pack задаёт их как custom URLs. Другие slots, PNG counterparts и sheets — материалы ручной OBS-композиции или будущей обработки. `obs-pack-contact-sheet.png` — обзор наборов.

Manifest описывает размеры каждого slot. При инвентаризации все указанные PNG/WebP присутствовали; размеры PNG соответствовали manifest. Сам manifest не доказывает корректность альфы или WebP-размеров. Правила замены обеих версий и обновления manifest: [сборка и ассеты](../CODING_STANDARDS.md#сборка-и-ассеты).

Полного скрипта генерации, chroma-key удаления и crop этих packs в `scripts` нет. Sheets помогают ручной переработке, но не гарантируют повторение художественного результата.

## Пользовательские ассеты

Custom decorations принимают URL либо загруженное изображение, сохранённое как data URL. Большие data URLs увеличивают JSON и OBS URL. Внешний URL требует доступности сервера для OBS.

Custom bubble skin использует `background-size: 100% 100%` и растягивается под карточку. Message/frame decorations отображаются с `object-fit: contain`. Для растягиваемого skin подходят простые контуры. Проверки длинного текста, размеров и прозрачности: [проверка](../CODING_STANDARDS.md#проверка).

## Kiku SVG pipeline

Текущий Node pipeline не требует Python или дополнительных packages:

```powershell
npm run generate:kiku-assets
npm test -- src/utils/kikuSvgExtraction.test.ts src/utils/kikuAssets.test.ts
npm run build
```

`scripts/generate-kiku-assets.mjs` читает message source SVG, находит слой `inkscape:label="ЧАТ"` и перезаписывает base/paws/flowers SVG. Clip/mask IDs и signatures Illustrator transforms зафиксированы в скрипте; новый source export может потребовать изменения селекторов. Цветочки выделяются по 30 clip-группам трёх шаблонов, включая листья, стебли и свечение. Эти группы удаляются из base перед сбором defs, а flowers сохраняет их исходных предков и blend-атрибуты.

`scripts/kiku-svg-extractor.mjs` сохраняет выбранные blend-группы и необходимые defs, проходя зависимости `url(#id)` и `href="#id"` транзитивно. Геометрия retained artwork не упрощается. Base скрывает исходные nameplates, лапки и часть контуров CSS-селекторами; paws сохраняет исходную группу и делает видимой графику лапок.

Причина сохранения исходных групп цветочков и лапок описана в [ADR 0008](adr/0008-retain-kiku-svg-blend-groups.md).

Компоненты используют внешние SVG `<image>` ресурсы. React добавляет динамический текст, роли, маски и сегменты плашки поверх artwork. Width плашки меняет композицию частей; длинный текст может разбиваться на карточки. Большой source SVG не переписывается в браузере.

После выделения цветочков 29 октября 2026 года source содержит 286 465 байт, base — 149 658, paws — 74 289, flowers — 60 114; сумма outputs — 284 061. Исходник не изменён. Браузерное сравнение до/после для трёх шаблонов и ширин имени 60/78/180 px даёт максимальную разницу 1 уровень RGB; семь из девяти изображений совпадают полностью. Это результаты конкретной матрицы, не ограничение для будущих файлов. Asset tests проверяют структуру и наличие; критерии визуальной совместимости нового экспорта: [проверка](../CODING_STANDARDS.md#проверка).

## Исторические операции с исходниками

`scripts/clean-kiku-message-vectors.mjs` удаляет шесть image IDs с baked text из source SVG. Это одноразовая операция: повторный запуск на очищенном source упадёт, поскольку каждый ID должен встретиться ровно один раз. Обычная сборка и генератор её не вызывают.

`scripts/extract-kiku-overlay-vectors.py` — exporter для исторического PDF, не этап обычной установки. Он импортирует PyMuPDF (`fitz`), добавляет `.tools/pymupdf` в Python search path и читает `output/artist-mockup/layer-105.pdf`. Скрипт ищет конкретные Illustrator PDF instructions, удаляет блоки `Im3`/`Im4`, пишет `output/artist-mockup/kiku-overlay-isolated.pdf` и перезаписывает overlay SVG с namespace IDs.

В npm manifest нет PyMuPDF; Python/PyMuPDF versions не зафиксированы requirements-файлом. Source PDF, его структура и `fitz` нужны для re-export, готовой Node сборке они не нужны. Экспорт room WebP и первоначальное получение message source SVG не описаны полноценным воспроизводимым скриптом в текущем `scripts`.

Правила сохранения исходников, проверки re-export и очистки `output`: [сборка и ассеты](../CODING_STANDARDS.md#сборка-и-ассеты).

## Происхождение и права

Файлы, названия слоёв и исторические планы описывают техническую обработку. Они не подтверждают автора, права на рисунки или лицензию каждого asset. Эта документация не присваивает художественным материалам лицензию. Правило проверки условий перед распространением: [сборка и ассеты](../CODING_STANDARDS.md#сборка-и-ассеты).
