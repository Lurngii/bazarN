// Capturas de equipo: las pasa a texto el .exe, con el lector que trae Windows, y aquí se buscan en él las frases del juego.
import { LOCAL_APP } from "./bazar.js";
import { ELEMENTS } from "./golpe.js";

export const CAN_READ = LOCAL_APP;
const SCALES = [4, 6, 2]; // la letra del juego es pequeña: ampliada se lee mucho mejor. Con varios tamaños, lo que falla en uno suele salir en otro
const MAX_SIDE = 8000;    // el lector de Windows admite hasta 10000
const MAX_FILE = 15 * 1024 * 1024;

const CARD_SCALES = [4, 3, 6]; // para los números del pie de la tarjeta SP
const CARD_COLOR = [255, 180, 0]; // su color: al quedarse solo con él desaparecen los iconos
const POINTS_COLOR = [104, 225, 7]; // el de los puntos repartidos, en la otra página
// Las cifras de la tarjeta, de 0 a 9, por columnas: cada bit es un punto, de arriba abajo. La letra del juego es siempre igual.
const DIGITS = [[254, 257, 257, 257, 257, 254], [258, 258, 511, 256, 256], [386, 321, 289, 289, 273, 270], [130, 257, 273, 273, 273, 238], [48, 40, 36, 34, 511, 32],
  [143, 265, 265, 265, 265, 241], [252, 266, 265, 265, 265, 240], [1, 257, 193, 49, 13, 3], [238, 273, 273, 273, 273, 238], [30, 289, 289, 289, 161, 126]];
const DIGIT_HEIGHT = 9;
const DIGIT_GAP = 3; // separación máxima entre dos cifras del mismo número
const CARD_MARGIN = 14;

const canvasOf = (width, height) => {
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })];
};
// Deja cada punto en un gris: gray recibe rojo, verde y azul.
function recolor(g, width, height, gray) {
  const pixels = g.getImageData(0, 0, width, height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = gray(d[i], d[i + 1], d[i + 2]);
  g.putImageData(pixels, 0, 0);
}
function enlarge(image, wanted) {
  const scale = Math.min(wanted, MAX_SIDE / Math.max(image.width, image.height));
  const [canvas, g] = canvasOf(image.width * scale, image.height * scale);
  g.imageSmoothingQuality = "high";
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  return [canvas, g];
}

async function recognize(canvas) {
  const r = await fetch("leer", { method: "POST", headers: { "X-Bazar-Leer": "1" }, body: await canvas.convertToBlob({ type: "image/png" }) });
  const text = await r.text();
  if (!r.ok) throw new Error(r.status === 500 && text ? text : "Para leer las fichas de los objetos, abre la app con Mecapoluto.exe: desde servir.bat o el navegador no se puede.");
  return text;
}

// Lee una captura entera: { text, gear }, con gear.card si es una tarjeta de especialista.
export async function readShot(file) {
  if (!file.type.startsWith("image/")) throw new Error("Eso no es una imagen.");
  if (file.size > MAX_FILE) throw new Error("La imagen es demasiado grande.");
  let image;
  try { image = await createImageBitmap(file); } catch { throw new Error("No puedo abrir esa imagen."); }
  const texts = [];
  for (const scale of SCALES) {
    const [canvas, g] = enlarge(image, scale);
    recolor(g, canvas.width, canvas.height, (r, gr, b) => 255 - Math.max(r, gr, b)); // letra oscura sobre fondo claro
    texts.push(await recognize(canvas));
  }
  const gear = mergeGear(texts.map(readGear));
  const card = cardKind(texts.join("\n"));
  if (card) {
    const [flat, g] = canvasOf(image.width, image.height);
    g.drawImage(image, 0, 0);
    const color = card === "totals" ? CARD_COLOR : POINTS_COLOR;
    recolor(g, flat.width, flat.height, (...rgb) => (rgb.every((v, i) => Math.abs(v - color[i]) < CARD_MARGIN) ? 0 : 255));
    const pixels = g.getImageData(0, 0, flat.width, flat.height).data;
    const rows = findNumbers(flat.width, flat.height, (x, y) => pixels[(y * flat.width + x) * 4] === 0);
    gear.card = cardFrom(card, rows);
    if (!gear.card) { // ampliada o comprimida: las cifras no son exactas y se intenta con el lector
      const numbers = [];
      if (card === "totals") for (const scale of CARD_SCALES) numbers.push(await recognize(enlarge(flat, scale)[0]));
      gear.card = card === "totals" ? readCard(numbers) : { kind: card, points: [0, 0, 0, 0], sure: {} };
    }
    gear.card.title = plainText(texts.join(" ")).split("optimizacion")[0];
  }
  image.close();
  return { text: texts[0], gear };
}

const plainText = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Qué página de la ventana de una SP es: «totals», la de los personajes, con los puntos totales; «points», la del reparto.
export function cardKind(text) {
  const clean = plainText(text);
  if (!/optimizacion\s*\+/.test(clean)) return null;
  return /tecnicas adicionales|restaurar/.test(clean) ? "points" : "totals";
}

// Los números que hay en una imagen de dos colores, por filas de arriba abajo. on(x, y): si ese punto es letra.
export function findNumbers(width, height, on) {
  const column = (x, y) => { let bits = 0; for (let i = 0; i < DIGIT_HEIGHT; i++) if (x >= 0 && x < width && on(x, y + i)) bits |= 1 << i; return bits; };
  const rows = [];
  for (let y = 0; y <= height - DIGIT_HEIGHT; y++) {
    const row = [];
    let end = -Infinity;
    for (let x = 0; x < width; x++) {
      if (!column(x, y) || column(x - 1, y)) continue; // una cifra empieza tras una columna vacía
      const digit = DIGITS.findIndex((d) => d.every((bits, i) => column(x + i, y) === bits) && !column(x + d.length, y));
      if (digit < 0) continue;
      if (x - end <= DIGIT_GAP) row.at(-1).value = row.at(-1).value * 10 + digit; else row.push({ x, value: digit });
      end = x + DIGITS[digit].length;
      x = end - 1;
    }
    if (row.length) rows.push({ y, row });
  }
  return rows;
}

// Junta los números que están en la misma línea, aunque uno caiga un punto más arriba que otro, de izquierda a derecha.
const joinRows = (rows) => {
  const lines = [];
  for (const { y, row } of rows) {
    if (lines.length && y - lines.at(-1).y <= 2) lines.at(-1).row.push(...row); else lines.push({ y, row: [...row] });
  }
  return lines.map(({ row }) => row.sort((a, b) => a.x - b.x).map((n) => n.value));
};

const SURE = { attack: true, defence: true, element: true, hp: true, perfAttack: true, perfElement: true };
export function cardFrom(kind, rows) {
  if (kind === "points") return rows.length === 4 && rows.every(({ row }) => row.length === 1) ? { kind, points: rows.map(({ row }) => row[0].value), sure: SURE } : null;
  const lines = joinRows(rows);
  return lines.length === 4 && lines.every((l) => l.length === 4) ? totalsCard(lines[0], lines[1], SURE) : null;
}
const totalsCard = (totals, perfection, sure) => ({ kind: "totals", sp: { attack: totals[0], defence: totals[1], element: totals[2], hp: totals[3], perfAttack: perfection[0], perfElement: perfection[2] }, sure });

// Los números del pie: cuatro totales y, debajo de cada uno, su perfección entre paréntesis. numbers: lo leído con cada tamaño.
export function readCard(numbers) {
  const rows = numbers.map((text) => {
    const found = [[], []];
    for (const block of text.split("\n\n")) {
      const lines = block.split("\n").map((l) => l.replace(/\s/g, "")).filter((l) => /^[(+]{0,2}[\doils]{1,3}\)?$/i.test(l));
      const run = (from, inside) => { let n = from; while (n < lines.length && /[(+)]/.test(lines[n]) === inside) n++; return n; };
      const plain = run(0, false), inside = run(plain, true);
      found[0].push(...lines.slice(0, plain));
      found[1].push(...lines.slice(plain, Math.min(inside, plain * 2)));
    }
    return found.map((list) => list.map((l) => toNumber(l.toLowerCase().replace(/[^\doils]/g, ""))));
  });
  // De cada fila vale una lectura en la que han salido los cuatro; si dos no dicen lo mismo, hay duda.
  const pick = (row) => {
    const full = rows.map((r) => r[row]).filter((list) => list.length === 4);
    return { list: full[0] || [0, 0, 0, 0], sure: full.length > 0 && full.every((list) => String(list) === String(full[0])) };
  };
  const [totals, perfection] = [pick(0), pick(1)];
  const sure = (x) => x.sure;
  return totalsCard(totals.list, perfection.list, { attack: sure(totals), defence: sure(totals), element: sure(totals), hp: sure(totals), perfAttack: sure(perfection), perfElement: sure(perfection) });
}

// Números como los lee el OCR: con puntos de millar y alguna letra en lugar de una cifra (IS% es 15%). No terminan a medias.
const N = "(\\d[\\doil.,]*|g(?![a-z]))(?![\\doil.,])"; // un 9 suelto se lee a veces como g
const PCT = "(?<![a-z\\d])([\\doilsb][\\doilsb.,]*)\\s*(?:%|[09o°]/[0o])+";
const toNumber = (text) => Number(text.replace(/o/g, "0").replace(/[il]/g, "1").replace(/s/g, "5").replace(/b/g, "8").replace(/g/g, "9").replace(/[.,]/g, "")) || 0;
// «un» se pierde a menudo, y de «aumenta», «aumentan»… basta con el principio.
const phrase = (text) => text.replaceAll(" un ", " (?:un )?").replace(/aument[a-z]+/g, "aument[a-z]*").replaceAll(" ", "\\s*").replaceAll("{%}", PCT).replaceAll("{n}", `${N}(?!\\s*%)`);

// Frases de las conchas y de los efectos propios (runas y hadas incluidas) del cliente español, en minúsculas y sin acentos.
const PHRASE_LIST = [
  ["attack", "danos aumentados :? {n}"], ["attackPct", "aumenta el dano :? {%}"],
  ["crit", "aumento de la oportunidad de golpes criticos :? {%}"], ["critDmg", "aumento de danos criticos :? {%}"],
  ["el1", "elemento fuego reforzado :? {n}"], ["el2", "elemento agua reforzado :? {n}"], ["el3", "elemento luz reforzado :? {n}"], ["el4", "aumenta el elemento tinieblas :? {n}"], ["elAll", "refuerza todos los elementos :? {n}"],
  ["plants", "danos en plantas :? {%}"], ["animals", "danos en animales :? {%}"], ["demons", "danos en demonios :? {%}"], ["undead", "danos en zombis :? {%}"],
  ["furry", "dano contra duendes, catsys y ardillas :? {%}"], ["bosses", "dano a jefes de mapa :? {%}"],
  ["ownAttack", "varios ataques han aumentado (?:en )?{n}"], ["ownAttack", "todos los ataques aumentan en {n}"],
  ["allPct", "todas las fuerzas de ataque aumentan un {%}"], ["allPct", "todos los ataques aumentan en un {%}"],
  ["ownCrit", "la probabilidad de impacto critico aumenta en un {%}"], ["ownCritDmg", "el dano critico ha aumentado en (?:un )?{%}"], ["ownCritDmg", "aumenta el dano critico en un {%}"],
  ["ownEl1", "la energia de fuego ha aumentado (?:en )?{n}"], ["ownEl2", "la energia de agua ha aumentado (?:en )?{n}"], ["ownEl3", "la energia de la luz ha aumentado (?:en )?(?:un )?{n}"], ["ownEl4", "la energia de las tinieblas ha aumentado (?:en )?{n}"],
  ["ownElAll", "todos los elementos aumentan en {n}"], ["fairy", "aumenta en {n} el elemento del hada"], ["fairy", "el elemento de un hada equipada aumenta en {n}"],
  ["resist", "disminuye la resistencia de cada [^|]{0,14}? elementos de tu oponente en (?:un )?{n}"],
  ...["al fuego", "al agua", "a la luz", "a las tinieblas"].map((name, i) => [`resist${i + 1}`, `disminuye la resistencia ${name} de tu oponente en (?:un )?{n}`]),
  ["monsters", "el dano contra monstruos aumenta en un {%}"], ["dragons", "el dano contra dragones de nivel alto aumenta en un {%}"],
];
const PHRASES_TEXT = PHRASE_LIST.map(([, text]) => text);
const PHRASES = PHRASE_LIST.map(([id, text]) => ({ id, regex: new RegExp(phrase(text), "g"), label: text.includes(" :?") ? new RegExp(phrase(`${text.split(" :?")[0]} :`)) : null }));
// [tipo de efecto, expresión, si la probabilidad va antes que el porcentaje]
const CHANCES = [
  ["attack", new RegExp(phrase("probabilidad del {%} de aumentar el poder de ataque en un {%}"), "g"), true],
  ["defence", new RegExp(phrase("probabilidad del {%} de que se ignoren? (?:un |el )?{%} de la defensa"), "g"), true],
  ["damage", new RegExp(phrase("el dano aumenta en (?:un )?{%} con una probabilidad del {%}"), "g"), false],
];
// Puntos de SL que da la pieza. shell, los de las conchas: de las dos armas vale el mayor; own, los demás: se suman todos.
const SL_NAMES = [["de los danos", "de ataque"], ["de la defensa", "de defensa"], ["del poder", "elemental"], ["de la energia", "de hp/mp"]];
const SL_PHRASES = [
  ...SL_NAMES.map(([shell], i) => [`shell${i}`, `estadistica ${shell} s[li1] :? {n}`]), ["shellAll", "estadistica total de s[li1] :? {n}"],
  ...SL_NAMES.map(([, own], i) => [`own${i}`, `(?:los puntos de )?habilidad ${own} de tu especialista aumentan en {n}`]), ["ownAll", "todos los puntos de habilidad de tu especialista aumentan en {n}"],
].map(([id, text]) => [id, new RegExp(phrase(text), "g")]);
// El lector confunde las letras juntas: «al-rnenta» o «at-rrenta» por «aumenta». Cada palabra que no se conoce se cambia por la de las frases que más se le parece.
const WORDS = [...new Set([...PHRASES_TEXT, ...SL_NAMES.flat(), "estadistica total puntos habilidad habilidades especialista probabilidad probabilidades aumentar defensa ignoren tallar runas critico criticos concentracion atacar enemigo nivel heroe rareza requiere modo maximo mejora concha actual poderes penalizador correspondiente"].join(" ").match(/[a-z]{5,}/g))];
// Deja igual lo que se suele confundir, para comparar.
const blur = (word) => word.replace(/[lti1]-/g, "u").replace(/-[l1]$/, "n").replace(/r[nr]|nn/g, "m").replace(/1/g, "l");
const BLURRED = WORDS.map((word) => [word, blur(word)]);
function repair(text) {
  return text.replace(/\bbs\b/g, "los").replace(/\blego\b/g, "fuego").replace(/[a-z\d][a-z\d-]*[a-z\d]/g, (token) => {
    const [, grade, word] = /^([cbas]-)?(.*)$/.exec(token);
    if (word.length < 5 || word.replace(/[^a-z]/g, "").length < word.length * 0.7 || WORDS.includes(word)) return token;
    const seen = blur(word);
    let best = null, least = Infinity;
    for (const [known, own] of BLURRED) {
      if (Math.abs(own.length - seen.length) >= least) continue;
      const wrong = edits(own, seen);
      if (wrong < least && wrong <= (known.length < 7 ? 1 : Math.floor(known.length / 3.5))) { best = known; least = wrong; }
    }
    return best ? (grade || "") + best : token;
  });
}
const HEAD = 160; // letras del principio de una ficha en las que se busca el nombre
const RUNE_MARK = "¤";
const MAIN = /solo armas principales|habilidades de runas|tallar runas/; // solo la principal lleva runas
const FAIRY = new RegExp(phrase("el poder de ataque aumenta un {%} a un atributo"));
// El daño del arma, de la forma más clara a la más dudosa. El signo ~ se lee a veces como coma, como letra o no se lee.
const RANGES = [
  `danos?\\s*:?\\s*${N}\\s*[^\\d\\s%+.,a-z(/]{1,3}\\s*${N}`,
  `danos?\\s*:?\\s*${N}\\s+${N}`,
  "danos?\\s*:?\\s*(\\d{2,})[^\\d%+(/]{1,3}(\\d{2,})(?!\\d)",
  "danos?\\s*:?\\s*([\\dils]{2,}?)(?:\\+0|n|[^\\da-z%(/]{1,2})([\\dils]{2,})(?![\\da-z])", // con alguna cifra leída como letra
  `${N}\\s*[~\\-–—]\\s*${N}`,
].map((text) => new RegExp(`${text}(?!\\s*%)`));

const DAMAGE_LOST = /danos?\s*:\s*\(\s*\+/; // «Daños: (+90%)»
const nameOf = (raw) => { const at = raw.search(/danos?\s*(?::\s*[\dils(]|\d)/); return at < 0 ? raw.split("\n\n")[0] : raw.slice(0, at).split("\n\n").at(-1); };
const plusOf = (before) => { const m = /\+\s*(\d{1,2})(?![\d%])/.exec(before); return m ? Math.min(15, Number(m[1])) : 0; };

// Lo que se entiende del texto de una captura. weapon y fairy son null si no salen; missing, las opciones de las que no se ha leído el número.
export function readGear(text) {
  const raw = plainText(text); // para el nombre, que no lleva palabras de las frases
  const clean = repair(raw)
    .replace(/\bei\b/g, "el").replace(/\bcr[il1]?[il1t]{1,2}c(os?)\b/g, "critic$1");
  const whole = clean.replace(/\s+/g, " ");
  // La ventana de las runas va detrás de una marca: así se sabe qué opciones son suyas.
  const windows = clean.split("\n\n").map((w) => { const at = w.search(/tallar runas|habilidades de runas/); return at < 0 ? [w, ""] : [w.slice(0, at), w.slice(at)]; });
  const join = (i) => windows.map((w) => w[i]).join(" | ").replace(/\s+/g, " ");
  let rest = `${join(0)} ${RUNE_MARK} ${join(1)}`;
  const options = {}, runes = {};
  const take = (regex, use) => { rest = rest.replace(regex, (...m) => { use(m); return " | "; }); };
  const chances = [];
  for (const [kind, regex, first] of CHANCES) take(regex, ([, a, b]) => chances.push({ kind, chance: toNumber(first ? a : b), percent: toNumber(first ? b : a) }));
  for (const { id, regex } of PHRASES) take(regex, (m) => { const to = m.at(-2) > m.at(-1).indexOf(RUNE_MARK) ? runes : options; to[id] = (to[id] || 0) + toNumber(m[1]); });
  const sl = {};
  for (const [id, regex] of SL_PHRASES) take(regex, ([, n]) => { sl[id] = (sl[id] || 0) + toNumber(n); });
  const missing = PHRASES.filter(({ label }) => label?.test(rest)).map(({ id }) => id);
  for (const id of missing) options[id] ??= 0;

  let fairy = null;
  take(FAIRY, ([, n]) => { fairy = { element: 0, percent: toNumber(n) }; });
  if (fairy) {
    const names = ELEMENTS.map((name) => name.toLowerCase());
    const from = Math.max(0, clean.indexOf("atributo de ")); // «Atributo: Atributo de luz»
    const found = names.map((name, i) => [i ? clean.indexOf(name, from) : -1, i]).filter(([at]) => at >= 0).sort((a, b) => a[0] - b[0])[0];
    fairy.element = found ? found[1] : 0;
  }

  // El nombre va arriba del todo.
  let weapon = null, head = raw.split("\n\n")[0].split(/tallar runas|habilidades de runas/)[0].replace(/\s+/g, " ").slice(0, HEAD);
  const range = fairy ? null : RANGES.reduce((found, regex) => found || regex.exec(rest), null);
  if (range) {
    const [min, max] = [toNumber(range[1]), toNumber(range[2])];
    if (max >= min && max > 0) {
      // Lo que queda son las líneas propias del arma: «31%probabilidad 310%Crítico», o con el número detrás.
      const from = rest.slice(range.index + range[0].length);
      const find = (...list) => { for (const text of list) { const m = new RegExp(text).exec(from); if (m) return toNumber(m[1]); } return 0; };
      const crit = find(`${PCT}\\s*probabilidad`, `critico[^%|]{0,20}probabilidad[^\\d%|]{0,12}${PCT}`, `critico[^\\d%|]{0,12}${PCT}`);
      const critDmg = find(`${PCT}\\s*critico`, `critico[^|]{0,40}danos?[^\\d%|]{0,12}${PCT}`, `critico[^\\d%|]{0,12}\\d+\\s*%[^\\d%|]{0,12}${PCT}`);
      // La mejora va en el nombre, lo último con un + antes del daño en su misma ventana.
      const before = nameOf(raw);
      head = before.replace(/\s+/g, " ");
      weapon = { min, max, plus: plusOf(before), crit, critDmg };
    }
  } else if (!fairy && DAMAGE_LOST.test(raw)) { // es un arma, aunque su daño no se haya podido leer
    const before = nameOf(raw);
    head = before.replace(/\s+/g, " ");
    weapon = { min: 0, max: 0, plus: plusOf(before), crit: 0, critDmg: 0 };
  }
  return { weapon, head, fairy, options, runes, chances, missing, sl, main: MAIN.test(whole) };
}

// Letras que no coinciden entre dos palabras.
const edits = (a, b) => compare(a, b, Array.from({ length: b.length + 1 }, (_, i) => i)).at(-1);
// Letras que no coinciden entre un nombre y el trozo del texto que más se le parece.
const distance = (name, text) => Math.min(...compare(name, text, new Array(text.length + 1).fill(0)));
function compare(name, text, row) {
  for (let i = 1; i <= name.length; i++) {
    const next = [i];
    for (let j = 1; j <= text.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (name[i - 1] === text[j - 1] ? 0 : 1));
    row = next;
  }
  return row;
}

// Qué pieza de la lista es la de la captura, aunque el lector falle alguna letra del nombre; null si ninguna se parece bastante.
export function findPiece({ weapon, fairy, head }, pieces) {
  if (!head) return null;
  const isArm = (p) => p.slot === 0 || p.slot === 5;
  let best = null, top = 0;
  for (const piece of pieces) {
    if (isArm(piece) !== !!weapon || (piece.slot === 10) !== !!fairy || (fairy && fairy.element !== piece.element)) continue;
    const name = plainText(piece.name);
    const wrong = distance(name, head);
    if (wrong > name.length * (weapon || fairy ? 0.2 : 0.1)) continue;
    // Gana el nombre más largo que encaje; entre armas iguales, la que tenga el mismo crítico y un daño que pueda ser el suyo.
    const score = name.length - wrong * 3 + (weapon ? (piece.crit === weapon.crit && piece.critDmg === weapon.critDmg ? 4 : 0) - Math.min(1, Math.abs(piece.min - weapon.min) / 10000) : 0);
    if (score > top) { best = piece; top = score; }
  }
  return best;
}

// Une las lecturas de una misma captura: de cada número vale el que más se repite y, si empatan, el primero. Si no coinciden y ninguno se repite, es dudoso.
export function mergeGear(gears) {
  const gear = structuredClone(gears[0]);
  gear.doubts = [];
  const vote = (lists, prefix = "") => {
    const out = {};
    for (const id of new Set(lists.flatMap((list) => Object.keys(list)))) {
      const values = lists.map((list) => list[id]).filter(Boolean);
      const times = (v) => values.filter((x) => x === v).length;
      const best = values.reduce((a, b) => (times(b) > times(a) ? b : a), values[0]);
      out[id] = best || 0;
      if (values.some((v) => v !== best) && times(best) < 2) gear.doubts.push(prefix + id);
    }
    return out;
  };
  const all = (key) => gears.map((g) => g[key]).filter(Boolean);
  gear.weapon = all("weapon").length ? vote(all("weapon"), "weapon.") : null;
  gear.fairy = all("fairy").length ? vote(all("fairy"), "fairy.") : null;
  gear.options = vote(all("options"));
  gear.runes = vote(all("runes"), "runes.");
  gear.sl = vote(all("sl"), "sl.");
  gear.head = all("head").join(" | ");
  gear.main = gears.some((g) => g.main);
  gear.missing = [...new Set(gears.flatMap((g) => g.missing))].filter((id) => !gear.options[id]);
  if (gear.weapon && !gear.weapon.max) gear.missing.push("weapon.min", "weapon.max");
  gear.chances = [];
  for (const c of gears.flatMap((g) => g.chances)) if (!gear.chances.some((x) => x.kind === c.kind)) gear.chances.push(c);
  return gear;
}
