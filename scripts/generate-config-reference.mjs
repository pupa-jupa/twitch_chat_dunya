import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const sourcePath = fileURLToPath(new URL('../src/types/chat.ts', import.meta.url));
const targetPath = fileURLToPath(new URL('../docs/CONFIG_REFERENCE.md', import.meta.url));
const enumsPath = fileURLToPath(new URL('../src/types/configEnums.ts', import.meta.url));
function literalProperties(path, name) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const declaration = source.statements.flatMap(statement => ts.isVariableStatement(statement) ? [...statement.declarationList.declarations] : [])
    .find(statement => statement.name.getText(source) === name);
  let expr = declaration?.initializer;
  while (expr && (ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr))) expr = expr.expression;
  if (!expr || !ts.isObjectLiteralExpression(expr)) throw new Error(`Expected literal ${name}`);
  return new Map(expr.properties.map(p => {
    if (!ts.isPropertyAssignment(p)) throw new Error(`Expected explicit ${name} property`);
    return [p.name.getText(source), p.initializer];
  }));
}
const defaults = literalProperties(sourcePath, 'defaults');
const enums = literalProperties(enumsPath, 'DEFINITIONS');
const escapeCell = text => text.replaceAll('|', '\\|').replace(/\s+/gu, ' ').trim();
const fields = [...defaults.keys()];
// Keep tilt next to text effects in the reference, without changing the stable URL/JSON key order.
if (defaults.has('enableMessageTilt') && defaults.has('textGlowIntensity')) {
  fields.splice(fields.indexOf('enableMessageTilt'), 1);
  fields.splice(fields.indexOf('textGlowIntensity') + 1, 0, 'enableMessageTilt');
}
for (const key of enums.keys()) if (!defaults.has(key)) throw new Error(`Missing default for ${key}`);
function primitiveType(value) {
  if (ts.isStringLiteralLike(value)) return 'string';
  if (ts.isNumericLiteral(value) || (ts.isPrefixUnaryExpression(value) && value.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(value.operand))) return 'number';
  if (value.kind === ts.SyntaxKind.TrueKeyword || value.kind === ts.SyntaxKind.FalseKeyword) return 'boolean';
  if (ts.isSatisfiesExpression(value) && ['number', 'boolean', 'string'].includes(value.type.getText())) return value.type.getText();
  throw new Error(`Nonliteral default needs an explicit primitive type: ${value.getText()}`);
}
const rows = fields.map(name => {
  const value = defaults.get(name);
  const choices = enums.get(name);
  const values = choices && ts.isArrayLiteralExpression(choices)
    ? choices.elements.map(entry => ts.isArrayLiteralExpression(entry) ? entry.elements[0] : entry) : undefined;
  if (choices && (!values || !values.every(ts.isStringLiteralLike))) {
    throw new Error(`Expected string literal options for ${name}`);
  }
  const type = values ? values.map(x => x.getText()).join(' | ') : primitiveType(value);
  const expression = ts.isSatisfiesExpression(value) ? value.expression : value;
  return `| \`${name}\` | \`${escapeCell(type)}\` | \`${escapeCell(expression.getText())}\` |`;
});

const markdown = `# Справочник конфигурации оверлея

Таблица содержит все поля \`OverlayConfig\` и значения из \`DEFAULT_CONFIG\`. Всего полей — ${rows.length}. Исходные данные берутся из [типов и общих значений](../src/types/chat.ts) и [списков вариантов](../src/types/configEnums.ts). Стартовые значения «Котиков» и Kiku определены в [модели студии](../src/utils/configuratorModel.ts). Для обновления выполните \`npm run docs:config\`, для сверки — \`npm run docs:config -- --check\`.

## Передача и приоритет

\`mode=overlay\` выбирает окно оверлея и не входит в \`OverlayConfig\`. Без этого параметра открывается студия с двумя оформлениями. Их настройки и параметры URL используют имена полей из таблицы.

Оверлей читает только URL. Сначала он разворачивает тему, профиль сцены, стилевой пакет, пакет графики и пресет сообщения поверх общих значений. Далее применяются явные поля ссылки и ограничения Kiku. Это сохраняет поддержку старых OBS-ссылок. Булевы параметры принимают \`true\`, \`false\`, \`1\` и \`0\`.

Студия хранит пару \`{config, other}\` в \`twitch-chat-overlay.config.v4\`. Первая конфигурация активна. Единственное общее поле — \`channel\`. Сохранение v3 читается при отсутствии v4. При конфликте версий можно скопировать свой черновик или явно заменить сохранённую пару. Подробности описаны в [пути конфигурации](PROJECT_MAP.md#путь-конфигурации).

Экспорт JSON переносит одно оформление. При импорте \`layoutTemplate=catBubble\` указывает на «Котиков», \`theme=kiku\` или \`layoutTemplate=kikuChat\` — на Kiku. Старый шаблон котиков с обычной темой принимается. Без указания оформления меняется активное. Импорт требует объект хотя бы с одним известным полем. Базовые темы и несовместимые признаки оформления отклоняются. Пропущенные поля сохраняют свои значения, пресеты не разворачиваются. Параметры адреса студии применяются к сохранённым настройкам при запуске. Из ссылки базовой темы берётся только канал. После успешного сохранения распознанные параметры убираются из адресной строки.

## Проверка значений

Общий барьер входных данных — [normalizeOverlayConfig.ts](../src/utils/normalizeOverlayConfig.ts). Неизвестные поля, неверные типы, \`null\`, прототипные ключи и бесконечные числа игнорируются. \`configVersion\` приводится к текущей версии. Канал и имя стримера приводятся к нижнему регистру, без ведущего \`#\` или \`@\`; допустимы латинские буквы, цифры и подчёркивание, до 25 символов.

Числовые границы: \`maxMessageWidth\` 1–100%, \`maxMessages\` 1–200, \`hideAfter\` 0–86400 секунд (0 отключает исчезновение), ширина/высота холста 16–7680 / 16–4320 px; размеры шрифта 1–256 px, имя 0–256 px (0 наследует размер текста); интерлиньяж 0.5–5; межбуквенные интервалы −20–100; скорость анимации 0–10000 ms; угол градиента −360–360, цикл 2–300 секунд; максимальные строки 0–100 (0 без ограничения); множители эмоутов/событий 0.1–10; сила свечения 0–10; ширина имени Kiku 60–180. Размер котика (\`catSize\`) ограничен диапазоном 32–128 px. Количество сообщений, размер холста и число строк округляются до целого. Все поля \`*Opacity\` ограничены 0–100; обычные \`*OffsetX/Y\` — −10000–10000; остальные числовые поля — 0–1000. Смещения Kiku: рамка ±2000, чат ±1000, плашка/текст/значок/лапка ±200. В Kiku свечение ограничено 0–3, прозрачность текста 20–100, обводка 0–2 px, emote-only multiplier от 1 до 42/размер эмоута (предел карточки 42 px). Ограничения интерфейса и режима Kiku могут быть уже.

В «Котиках» цвет обоих облачков определяет первая включённая роль. Порядок — стример (\`broadcasterHighlightColor\`), модератор (\`modHighlightColor\`), VIP (\`vipHighlightColor\`), подписчик (\`subHighlightColor\`). Параметр \`roleStyleIntensity=off\` временно отключает подсветку. Для совместимости модератору достаточно одного из флагов \`enableModStyles\` и \`highlightMods\`. В студии один переключатель меняет оба флага.

Движение котиков включается общим переключателем \`catFloat\`. Интервал моргания (\`catBlinkInterval\`) составляет 1–30 с, длительность (\`catBlinkDuration\`) — 100–400 мс. Размах покачивания головы и облачков (\`catHeadAmplitude\`, \`catBubbleAmplitude\`) задаётся от 0 до 200%, скорость (\`catHeadSpeed\`, \`catBubbleSpeed\`) — от 25 до 300%. При размахе 0% соответствующее покачивание отключается.

Дополнительные числовые ограничения подписей: размер 8–24 px, жирность 400–900 с округлением, ширина рамки 0–3, обводка текста 0–2, свечение 0–3, padding X 0–20 / Y 0–12, скругление 0–24. Размер времени и счётчика повторов 8–20 px. В Kiku размер подписи 8–16, padding X 0–8 / Y 0–4. Подпись, время и счётчик имеют собственные параметры, независимые от прозрачности и обводки основного текста.

Слои Kiku: \`kikuCardLayerOrder\` и \`kikuSceneLayerOrder\` содержат ID через запятую, начиная с переднего плана. Неизвестные и повторные ID удаляются; недостающие дополняются в исходном относительном порядке. Неверный тип этих двух полей восстанавливает исходный порядок. Карточка поддерживает \`roleMarker,paw,nameplate,body\`, прозрачная сцена — \`chat,frame\`. Подробности: [слои и метаданные](LAYERS_AND_METADATA_2026-10-07.md).

Цвета: hex 3/4/6/8 знаков, именованные CSS цвета, числовые \`rgb(a)\` и \`hsl(a)\` с comma или space/slash синтаксисом. Короткий hex расширяется; hex с alpha переводится в rgba. Произвольные CSS выражения, переменные и \`url()\` не принимаются. Общая прозрачность умножается на alpha исходного цвета.

Пользовательские изображения допускают относительные пути, \`http:\`, \`https:\`, \`file:\` и \`data:image/…\`. Протоколы вроде \`javascript:\`, управляющие символы, двойные кавычки и обратные слеши отклоняются. Доступ к файлам и внешним адресам зависит от браузера/OBS; конфиг не гарантирует существование ресурса.

## Поля

| Поле | Тип и допустимые варианты | По умолчанию |
| --- | --- | --- |
${rows.join('\n')}

## Связанные контракты

- [Карта проекта](PROJECT_MAP.md): владельцы конфигурации и пути данных.
- [Разработка](DEVELOPMENT.md): добавление полей, пресетов и тестов.
- [Словарь](../GLOSSARY.md) объясняет различия между оформлением, сценой и шаблоном.

Размер холста Kiku зависит от сцены. Вариант \`transparent\` использует 950 × 790 px, \`room\` — 1920 × 1080 px, \`bubbles\` — 500 × 790 px. Канал, фильтры, лимит и время показа можно менять. [kikuPreset.ts](../src/utils/kikuPreset.ts) определяет совместимые параметры. Для «Котиков» студия использует вертикальную ленту, а размер источника по умолчанию равен 400 × 640 px.
`;

if (process.argv.includes('--check')) {
  if (readFileSync(targetPath, 'utf8') !== markdown) throw new Error('CONFIG_REFERENCE.md is stale; run npm run docs:config');
  console.log(`Configuration reference matches ${rows.length} fields.`);
} else {
  writeFileSync(targetPath, markdown, 'utf8');
  console.log(`Wrote ${rows.length} configuration fields to docs/CONFIG_REFERENCE.md`);
}
