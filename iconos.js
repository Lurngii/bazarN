// Amplía al doble los iconos del juego (36 × 36, con solo 16 tonos por color) siguiendo los bordes, para que no salgan con dientes.

// Quita el grano que deja el tener tan pocos tonos: promedia cada píxel solo con los vecinos que casi son iguales.
function clean(src, w, h) {
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (y * w + x) * 4;
    const sum = [0, 0, 0, 0];
    let all = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const near = (ny * w + nx) * 4;
      let far = 0;
      for (let c = 0; c < 4; c++) far += (src[near + c] - src[at + c]) ** 2;
      const weight = Math.exp(-far / 1400) * (dx && dy ? 0.5 : dx || dy ? 0.7 : 1);
      for (let c = 0; c < 4; c++) sum[c] += src[near + c] * weight;
      all += weight;
    }
    for (let c = 0; c < 4; c++) out[at + c] = sum[c] / all;
  }
  return out;
}

// Rellena los huecos del doble de tamaño: primero los del centro y luego los de los lados, siempre a lo largo del borde y no a través.
function grow(src, w, h) {
  const W = w * 2;
  const H = h * 2;
  const out = new Float32Array(W * H * 4);
  const index = (x, y) => (Math.min(H - 2 + (y & 1), Math.max(y & 1, y)) * W + Math.min(W - 2 + (x & 1), Math.max(x & 1, x))) * 4;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) out[(y * 2 * W + x * 2) * 4 + c] = src[(y * w + x) * 4 + c];
  const diff = (a, b) => Math.abs(out[a] - out[b]) + Math.abs(out[a + 1] - out[b + 1]) + Math.abs(out[a + 2] - out[b + 2]) + Math.abs(out[a + 3] - out[b + 3]);
  const fill = (x, y, ax, ay, bx, by) => {
    const a0 = index(x - 3 * ax, y - 3 * ay), a1 = index(x - ax, y - ay), a2 = index(x + ax, y + ay), a3 = index(x + 3 * ax, y + 3 * ay);
    const b0 = index(x - 3 * bx, y - 3 * by), b1 = index(x - bx, y - by), b2 = index(x + bx, y + by), b3 = index(x + 3 * bx, y + 3 * by);
    // Pesa más la dirección en la que menos cambia el color.
    const da = diff(a0, a1) + 2 * diff(a1, a2) + diff(a2, a3);
    const db = diff(b0, b1) + 2 * diff(b1, b2) + diff(b2, b3);
    const wa = 1 / (1 + (da / 16) ** 4);
    const wb = 1 / (1 + (db / 16) ** 4);
    const part = wa / (wa + wb);
    const at = (y * W + x) * 4;
    for (let c = 0; c < 4; c++) {
      const a = (9 * (out[a1 + c] + out[a2 + c]) - out[a0 + c] - out[a3 + c]) / 16;
      const b = (9 * (out[b1 + c] + out[b2 + c]) - out[b0 + c] - out[b3 + c]) / 16;
      const low = Math.min(out[a1 + c], out[a2 + c], out[b1 + c], out[b2 + c]);
      const high = Math.max(out[a1 + c], out[a2 + c], out[b1 + c], out[b2 + c]);
      out[at + c] = Math.min(high, Math.max(low, a * part + b * (1 - part)));
    }
  };
  for (let y = 1; y < H; y += 2) for (let x = 1; x < W; x += 2) fill(x, y, 1, 1, 1, -1);
  for (let y = 0; y < H; y++) for (let x = 1 - (y & 1); x < W; x += 2) fill(x, y, 1, 0, 0, 1);
  return out;
}

// data: RGBA de un icono. Devuelve el RGBA ampliado al doble tantas veces como se pida. Los bordes transparentes no aportan color.
export function enlarge(data, w, h, times = 2) {
  const soft = Float32Array.from(data, (v, i) => (i % 4 === 3 ? v : v * data[i - i % 4 + 3] / 255));
  let big = clean(soft, w, h);
  for (let n = 0; n < times; n++) { big = grow(big, w, h); w *= 2; h *= 2; }
  // Cada píxel original ha quedado arriba a la izquierda de su cuadro: se corre todo para que quede en el centro.
  const move = 2 ** (times - 1) - 1;
  const out = new Uint8ClampedArray(big.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = (Math.max(0, y - move) * w + Math.max(0, x - move)) * 4;
    const to = (y * w + x) * 4;
    const alpha = big[from + 3];
    for (let c = 0; c < 3; c++) out[to + c] = alpha > 0.5 ? big[from + c] * 255 / alpha : 0;
    out[to + 3] = alpha;
  }
  return { data: out, w, h };
}

// La app lo usa en segundo plano (bazar.js, «sharpen»): recibe qué icono de la lámina se quiere y devuelve su imagen.
if (typeof WorkerGlobalScope !== "undefined") {
  let sheet = null;
  self.onmessage = async ({ data: { n, x, y, cell, url } }) => {
    try {
      sheet ||= fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b));
      const small = new OffscreenCanvas(cell, cell).getContext("2d");
      small.drawImage(await sheet, -x, -y);
      const big = enlarge(small.getImageData(0, 0, cell, cell).data, cell, cell);
      const canvas = new OffscreenCanvas(big.w, big.h);
      canvas.getContext("2d").putImageData(new ImageData(big.data, big.w, big.h), 0, 0);
      self.postMessage({ n, blob: await canvas.convertToBlob() });
    } catch (e) {
      console.warn("No puedo mejorar un icono:", e);
    }
  };
}
