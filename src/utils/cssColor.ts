const NAMED_COLORS = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor').split(' '));

/** Accepts self-contained CSS colors; expands short hex for the existing color engine. */
export function normalizeCssColor(value: string): string | null {
  const color = value.trim();
  if (/^#[\da-f]{3}(?:[\da-f])?$/iu.test(color)) {
    return normalizeCssColor(`#${[...color.slice(1)].map(character => character + character).join('')}`);
  }
  if (/^#[\da-f]{6}$/iu.test(color)) return color;
  if (/^#[\da-f]{8}$/iu.test(color)) {
    const channels = [1, 3, 5].map(start => Number.parseInt(color.slice(start, start + 2), 16));
    return `rgba(${channels.join(',')},${Number.parseInt(color.slice(7, 9), 16) / 255})`;
  }
  if (NAMED_COLORS.has(color.toLowerCase())) return color;
  const functional = /^(rgba?|hsla?)\(([-+\d.%\s,/]*(?:deg|rad|turn)?[-+\d.%\s,/]*)\)$/iu.exec(color);
  if (!functional) return null;
  const body = functional[2].trim();
  const hasCommas = body.includes(',');
  const slashParts = body.split('/');
  if (slashParts.length > 2 || (hasCommas && slashParts.length > 1)) return null;
  const components = hasCommas ? body.split(',').map(component => component.trim()) : slashParts[0].trim().split(/\s+/u);
  const alpha = hasCommas && components.length === 4 ? components.pop() : slashParts[1]?.trim();
  if (components.length !== 3) return null;
  const number = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
  const numeric = new RegExp(`^${number}%?$`, 'u');
  const percent = new RegExp(`^${number}%$`, 'u');
  const angle = new RegExp(`^${number}(?:deg|rad|turn)?$`, 'iu');
  if (alpha !== undefined && !numeric.test(alpha)) return null;
  if (functional[1].toLowerCase().startsWith('rgb')) {
    if (!components.every(component => numeric.test(component))) return null;
    if (hasCommas && components.some(component => component.endsWith('%')) && !components.every(component => component.endsWith('%'))) return null;
  } else {
    const saturationAndLightness = hasCommas ? percent : numeric;
    if (!angle.test(components[0]) || !saturationAndLightness.test(components[1]) || !saturationAndLightness.test(components[2])) return null;
  }
  return color;
}
