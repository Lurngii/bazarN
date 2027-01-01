// Ventana de equipo del juego: encuentra sus huecos en una captura y reconoce los objetos por el icono. No hace falta leer texto.
import { ICON_CELL, ICON_SHEET, iconPlace } from "./bazar.js";

// Distancia entre huecos, en puntos de la captura sin ampliar: tres por fila y seis filas.
const COLUMNS = [0, 51, 102];
const ROWS = [0, 47, 94, 141, 189, 236];
const SLOTS = ROWS.flatMap((y) => COLUMNS.map((x) => [x, y]));
const MAX_BROKEN = 3;     // marcos que pueden estar tapados por el ratón o por una ficha
const FRAME_LIGHT = 130;  // los marcos son líneas claras y de un solo color
const FRAME_NOISE = 14;
const FRAME_STEP = 30;    // lo que cambia el color al salir del marco
const EMPTY_INK = 0.04;   // parte del hueco con algo dibujado, por debajo de la cual está vacío
const MAX_WRONG = 95;     // diferencia media de color con el icono: los buenos se quedan entre 15 y 80
const MIN_LEAD = 12;      // con menos diferencia que esta, dos iconos son igual de buenos
const PIXEL_LIMIT = 200;
const MISSING = 120;      // por cada punto dibujado donde el icono no tiene nada

// image: { width, height, data } con rojo, verde, azul y transparencia, como ImageData.
const at = (image, x, y) => (y * image.width + x) * 4;
const apart = (a, i, b, j) => Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]);

// Si alrededor del hueco que empieza en x, y hay un marco: izquierda, derecha y arriba.
function framed(image, x, y) {
  const { width, height, data } = image;
  if (x < 2 || y < 2 || x + ICON_CELL + 1 >= width || y + ICON_CELL >= height) return false;
  const line = (px, py, dx, dy, outX, outY) => {
    const first = at(image, px, py);
    if (Math.min(data[first], data[first + 1], data[first + 2]) < FRAME_LIGHT) return false;
    for (let n = 0; n <= 30; n += 6) {
      const i = at(image, px + dx * n, py + dy * n);
      if (apart(data, i, data, first) > FRAME_NOISE || apart(data, i, data, at(image, px + dx * n + outX, py + dy * n + outY)) < FRAME_STEP) return false;
    }
    return true;
  };
  return line(x - 1, y + 3, 0, 1, -1, 0) && line(x + ICON_CELL, y + 3, 0, 1, 1, 0) && line(x + 3, y - 1, 1, 0, 0, -1);
}

// Dónde empieza el primer hueco: [x, y]; null si en la imagen no está la ventana de equipo.
export function findWindow(image) {
  for (let y = 2; y + ROWS.at(-1) + ICON_CELL <= image.height; y++) {
    for (let x = 2; x + COLUMNS.at(-1) + ICON_CELL < image.width; x++) {
      let broken = 0;
      for (const [dx, dy] of SLOTS) if (!framed(image, x + dx, y + dy) && ++broken > MAX_BROKEN) break;
      if (broken <= MAX_BROKEN) return [x, y];
    }
  }
  return null;
}

// El fondo de los huecos, y la silueta de los vacíos, son grises azulados; lo demás es dibujo.
const isInk = (data, i) => { const r = data[i], g = data[i + 1], b = data[i + 2]; return b - r < 6 || b - r > 42 || Math.abs(g - (r + b) / 2) >= 9; };

export function isEmpty(image, x, y) {
  let ink = 0;
  for (let dy = 0; dy < ICON_CELL; dy++) for (let dx = 0; dx < ICON_CELL; dx++) if (isInk(image.data, at(image, x + dx, y + dy))) ink++;
  return ink < ICON_CELL * ICON_CELL * EMPTY_INK;
}

// Cuánto se diferencia el hueco de un icono: 0, iguales.
function difference(image, x, y, icon) {
  let sum = 0, count = 0;
  for (let dy = 0; dy < ICON_CELL; dy++) {
    for (let dx = 0; dx < ICON_CELL; dx++) {
      const i = at(image, x + dx, y + dy), j = (dy * ICON_CELL + dx) * 4;
      if (icon[j + 3] >= 200) { count++; sum += Math.min(PIXEL_LIMIT, apart(image.data, i, icon, j)); }
      else if (icon[j + 3] < 30 && isInk(image.data, i)) { count++; sum += MISSING; }
    }
  }
  return count ? sum / count : Infinity;
}

// Los iconos que pueden ser el de un hueco, entre varios (número → sus puntos): el que más se parece y los casi iguales a él. Ninguno, si no se parecen bastante.
export function matchIcons(image, x, y, icons) {
  const list = [...icons].map(([id, pixels]) => ({ id, wrong: difference(image, x, y, pixels) })).sort((a, b) => a.wrong - b.wrong);
  return list.filter(({ wrong }) => wrong <= MAX_WRONG && wrong - list[0].wrong < MIN_LEAD).map(({ id }) => id);
}

let sheet = null; // la lámina de iconos, para leer sus puntos
async function readIcon(id) {
  const place = iconPlace(id);
  if (!place) return null;
  sheet ||= (async () => {
    const r = await fetch(ICON_SHEET);
    if (!r.ok) throw new Error("No he podido cargar los iconos.");
    const image = await createImageBitmap(await r.blob());
    const g = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true });
    g.drawImage(image, 0, 0);
    image.close();
    return g;
  })().catch((e) => { sheet = null; throw e; });
  return (await sheet).getImageData(...place, ICON_CELL, ICON_CELL).data;
}

// Reconoce la ventana de equipo de una captura. slots: el número de cada hueco, por filas; iconsOf(hueco): los iconos que puede llevar.
// Devuelve una lista de { slot, empty, icons } (sin iconos y sin estar vacío: hay algo, pero no se sabe qué), o null si no es esa ventana.
export async function readWindow(file, slots, iconsOf) {
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error("No puedo abrir esa imagen."); }
  const g = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d", { willReadFrequently: true });
  g.drawImage(bitmap, 0, 0);
  const image = g.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close();
  const from = findWindow(image);
  if (!from) return null;
  const found = [];
  for (const [n, slot] of slots.entries()) {
    const [x, y] = [from[0] + SLOTS[n][0], from[1] + SLOTS[n][1]];
    if (isEmpty(image, x, y)) { found.push({ slot, empty: true, icons: [] }); continue; }
    const icons = new Map();
    for (const id of iconsOf(slot)) { const pixels = await readIcon(id); if (pixels) icons.set(id, pixels); }
    found.push({ slot, empty: false, icons: matchIcons(image, x, y, icons) });
  }
  return found;
}
