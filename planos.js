// Los planos de los raids: el fondo está dibujado con los archivos del juego y encima van las palancas, los monstruos y los portales.
// Las posiciones están en datos/planos.json, en píxeles de cada fondo; se han tomado de nosapki.com y nostar.fr.
import { el } from "./bazar.js";

let loaded = null;
export async function loadPlans() {
  if (loaded) return loaded;
  const r = await fetch("datos/planos.json");
  if (!r.ok) throw new Error("No puedo leer los planos de los raids.");
  return loaded = await r.json();
}

// Las palancas del juego, en el orden de datos/palancas.png (casillas de 64 px, apoyadas en el centro de abajo).
const LEVERS = { piedra: [0, "Botón de piedra"], lleva: [1, "Palanca de teletransporte"], palanca: [2, "Palanca"], hueso: [3, "Palanca de hueso"] };
const ORDER = "#ffe66b", BLUE = "#27b9d8", RED = "#e01a30", GREEN = "#3ddc84", RIFT = "#2fe0c0", RING = "#3f8cff";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const words = (text, y, size, fill = "#fff") => `<text y="${y}" text-anchor="middle" font-size="${size}" font-weight="800" fill="${fill}" stroke="#0a0d12" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${esc(text)}</text>`;
function tag(text, y, color) {
  const width = text.length * 8.6 + 16;
  return `<g transform="translate(0,${y})"><rect x="${-width / 2}" y="-12" width="${width}" height="24" rx="12" fill="#10141a" stroke="${color}" stroke-width="2"/><text y="5.5" text-anchor="middle" font-size="15.5" font-weight="700" fill="#fff">${esc(text)}</text></g>`;
}
const pedestal = (color, edge = "#fff", rx = 31) => `<ellipse cy="2" rx="${rx}" ry="${rx / 2}" fill="${color}" fill-opacity=".9" stroke="${edge}" stroke-width="3"/>`;
const sprite = (at, extra = "") => `<svg x="-27" y="-43" width="54" height="54" viewBox="${at * 64} 0 64 64" ${extra}><image href="datos/palancas.png" width="256" height="64"/></svg>`;

// El dibujo de un monstruo, de pie sobre su círculo. Sin dibujo, una calavera.
function creature(mobs, id, height, color) {
  const mob = id ? mobs.byId.get(id) : null, look = mob && mobs.pictures[mob.look];
  const base = `<ellipse cy="3" rx="${height * .5}" ry="${height * .22}" fill="${color}" fill-opacity=".85" stroke="#ffd9d9" stroke-width="2.6"/>`;
  if (!look) return `${base}<g transform="translate(0,${-height * .16}) scale(${height / 62})"><path d="M-13-4a13 12 0 0 1 26 0c0 5-3 7-4 9v5H-9V5c-1-2-4-4-4-9z" fill="#fff" stroke="#1a0b0d" stroke-width="2.4"/><circle cx="-5.5" cy="-3" r="3.4" fill="#1a0b0d"/><circle cx="5.5" cy="-3" r="3.4" fill="#1a0b0d"/><path d="M-3 10V6M3 10V6" stroke="#1a0b0d" stroke-width="2"/></g>`;
  const [x, y, w, h, sheet] = look, k = Math.min(height / h, height * 1.35 / w);
  return `${base}<svg x="${-w * k / 2}" y="${7 - h * k}" width="${w * k}" height="${h * k}" viewBox="${x} ${y} ${w} ${h}"><image href="datos/monstruos/${sheet}.png"/></svg>`;
}

const PORTAL = `<circle r="23" fill="#7d3cff" fill-opacity=".4"/><circle r="19" fill="none" stroke="#e58bff" stroke-width="3.4"/><circle r="12" fill="none" stroke="#ffb547" stroke-width="3" stroke-dasharray="5 3"/><path d="M0-8l8 8-8 8-8-8z" fill="#fff" fill-opacity=".9"/>`;
const START = `<path d="M0 14V-24" stroke="#fff" stroke-width="3.4"/><path d="M0-24l23 8-23 8z" fill="${GREEN}" stroke="#0b0d11"/><ellipse cy="14" rx="14" ry="6" fill="${GREEN}" fill-opacity=".7"/>`;
const rift = (color) => `<circle r="20" fill="${color}" fill-opacity=".3" stroke="${color}" stroke-width="3"/><circle r="10" fill="none" stroke="#fff" stroke-width="2.6" stroke-dasharray="7 4"/>`;
const landing = (color) => `<ellipse rx="28" ry="15" fill="${color}" fill-opacity=".55" stroke="${color}" stroke-width="3.4"/><path d="M-10-5l10 10 10-10" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`;
const CROSS = `<path d="M-13-29l26 26M13-29l-26 26" stroke="#1a0b0d" stroke-width="10" stroke-linecap="round"/><path d="M-13-29l26 26M13-29l-26 26" stroke="#ff5050" stroke-width="5.5" stroke-linecap="round"/>`;
const falseLever = (color) => `<g transform="scale(.82)">${color ? pedestal(color) : ""}${sprite(0, 'opacity=".8" style="filter:grayscale(1) brightness(.6)"')}${CROSS}</g>`;

// Cada marca: [tipo, x, y, …]. Devuelve su dibujo, lo que se lee al pasar por encima y su renglón en la leyenda.
function mark([type, , , a, b], mobs, small) {
  const nameOf = (id, other) => (id && mobs.byId.get(id)?.name) || other;
  if (LEVERS[type]) {
    const [at, name] = LEVERS[type], color = b || BLUE;
    return { draw: `${pedestal(color, b ? "#fff" : "#d4f8ff")}${sprite(at)}${a ? words(a, 25, 27) : ""}`, title: a ? `${name} ${a}` : name, key: type, legend: a ? `${name}, con el orden en que se usa` : name };
  }
  if (type === "no") return { draw: falseLever(a), title: "Botón que no hace falta", key: "no", legend: "Botón que no hace falta" };
  if (type === "mob") return { draw: `${creature(mobs, a, 56, RED)}${b > 1 ? words(`x${b}`, 26, 21) : ""}`, title: `${nameOf(a, "Monstruos")}${b > 1 ? ` (${b})` : ""}`, key: `mob${a}`, legend: nameOf(a, "Monstruos que hay que vencer") };
  if (type === "jefe") return { draw: creature(mobs, a, small ? 82 : 96, RED), title: nameOf(a, "Jefe"), key: "jefe", legend: nameOf(a, "Jefe") };
  if (type === "portal") return { draw: `${PORTAL}${small ? "" : tag("Salida", -37, "#e58bff")}`, title: "Portal a la siguiente sala", key: "portal", legend: "Portal a la siguiente sala" };
  if (type === "inicio") return { draw: `${START}${small ? "" : tag("Inicio", -37, GREEN)}`, title: "Por aquí entras", key: "inicio", legend: "Por aquí entras" };
  if (type === "paso") return { draw: rift(RIFT), title: "Portal a la siguiente zona", key: "paso", legend: "Portal a la siguiente zona" };
  if (type === "sale") return { draw: `<circle r="17" fill="${RING}" fill-opacity=".3" stroke="${RING}" stroke-width="5"/>`, title: "Donde te deja el portal", key: "sale", legend: "Donde te deja el portal" };
  if (type === "color") return { draw: `<ellipse rx="26" ry="15" fill="${a}" fill-opacity=".8" stroke="#fff" stroke-width="2.4"/>`, title: "Zona de color", key: "color", legend: "Zonas de color de la pelea" };
  return null;
}

const THUMB = [300, 220]; // lo más que ocupa una miniatura

// La miniatura de un plano; al pulsarla se abre en grande, con su leyenda. Las salas del jefe llevan las marcas más grandes.
function planEl(plan, title, mobs) {
  const { w, h, marcas, saltos = [], pares = [], ruta = [] } = plan;
  const small = marcas.length < 12 && !saltos.length && !pares.length && !marcas.some(([type]) => type === "paso") && Math.max(w / h, h / w) < 3, k = small ? 1.75 : w / h > 3 ? 1.1 : 1;
  const legend = new Map(), back = [], front = [];
  for (const [x1, y1, x2, y2, color] of saltos) {
    back.push(`<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#0b0d11" stroke-width="9" opacity=".6"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="${color}" stroke-width="5" stroke-dasharray="2 10"/>`);
    front.push(`<g transform="translate(${x2},${y2})"><title>Aquí te deja</title>${landing(color)}</g>`);
    legend.set("salto", [`<path d="M-26 0H26" stroke="${color}" stroke-width="5.5" stroke-dasharray="2 10" stroke-linecap="round"/>`, "Te lleva al círculo del mismo color"]);
  }
  for (const [x1, y1, x2, y2, color] of pares) {
    for (const [x, y] of [[x1, y1], [x2, y2]]) front.push(`<g transform="translate(${x},${y})"><title>Portal: sale por el del mismo color</title>${rift(color)}</g>`);
    legend.set("par", [rift(color), "Portales: se sale por el del mismo color"]);
  }
  const road = ruta.map((leg) => `M${leg.map((p) => p.join(" ")).join("L")}`).join("");
  if (road) {
    const arrows = ruta.flatMap((leg) => leg.flatMap(([x, y], i) => (i % 9 !== 4 || i + 1 >= leg.length ? [] : [`<path transform="translate(${x},${y}) rotate(${Math.round(Math.atan2(leg[i + 1][1] - y, leg[i + 1][0] - x) * 57.3)})" d="M-7-8L9 0L-7 8z" fill="#fff" stroke="#0b0d11" stroke-width="1.6"/>`])));
    back.unshift(`<path d="${road}" stroke="#0b0d11" stroke-width="8.5" opacity=".6"/><path d="${road}" stroke="${ORDER}" stroke-width="4.5"/>${arrows.join("")}`);
    legend.set("ruta", [`<path d="M-26 0H26" stroke="${ORDER}" stroke-width="5"/><path d="M-5-8L10 0L-5 8z" fill="#fff" stroke="#0b0d11"/>`, "Camino a seguir"]);
  }
  for (const m of marcas) {
    const [type, x, y] = m;
    if (type === "zona") {
      back.push(`<ellipse cx="${x}" cy="${y}" rx="${m[3]}" ry="${m[4]}" fill="#ff9d2e" fill-opacity=".16" stroke="#ffb04a" stroke-width="3" stroke-dasharray="7 9"><title>Salen monstruos al usar el ${m[5]}</title></ellipse>`);
      legend.set("zona", [`<ellipse rx="28" ry="17" fill="#ff9d2e" fill-opacity=".2" stroke="#ffb04a" stroke-width="3" stroke-dasharray="7 6"/>`, `Aquí salen monstruos al usar los botones ${marcas.filter((z) => z[0] === "zona").map((z) => z[5]).join(" y ")}`]);
      continue;
    }
    const d = mark(m, mobs, small);
    if (!d) continue;
    front.push(`<g transform="translate(${x},${y})${k === 1 ? "" : ` scale(${k})`}"><title>${esc(d.title)}</title>${d.draw}</g>`);
    const key = type === "jefe" ? `jefe${m[3]}` : d.key;
    if (!legend.has(key)) legend.set(key, [type === "portal" ? PORTAL : type === "inicio" ? START : type === "jefe" || type === "mob" ? creature(mobs, m[3], 50, RED) : d.draw, d.legend]);
  }
  // Las marcas pegadas al borde necesitan aire para no salir cortadas.
  const points = marcas.filter(([type]) => type !== "zona" && type !== "color");
  const top = Math.max(0, ...points.map(([, , y]) => 52 * k - y)), bottom = Math.max(0, ...points.map(([, , y]) => y + 30 * k - h));
  const left = Math.max(0, ...points.map(([, x]) => 36 * k - x)), right = Math.max(0, ...points.map(([, x]) => x + 36 * k - w));
  const W = w + left + right, H = h + top + bottom;
  const drawing = `<svg viewBox="${-left} ${-top} ${W} ${H}" role="img" aria-label="${esc(title)}"><image href="datos/planos/${plan.fondo}.jpg" width="${w}" height="${h}"/><g fill="none" stroke-linecap="round" stroke-linejoin="round">${back.join("")}</g>${front.join("")}</svg>`;
  const open = (e) => {
    const picture = el("div", { class: "pl-map" });
    picture.innerHTML = drawing;
    picture.style.setProperty("--ratio", W / H);
    const rows = [...legend.values()].map(([draw, text]) => {
      const row = el("div", {});
      row.innerHTML = `<svg viewBox="-38 -50 76 84" aria-hidden="true">${draw}</svg><span>${esc(text)}</span>`;
      return row;
    });
    const dialog = el("dialog", { class: "pl-dialog card", "aria-label": title, onclose: () => dialog.remove(), onclick: ({ target, clientX: x, clientY: y }) => {
      const box = dialog.getBoundingClientRect();
      if (target === dialog && (x < box.left || x > box.right || y < box.top || y > box.bottom)) dialog.close();
    } },
      el("div", { class: "pl-head" }, el("strong", { text: title }), el("button", { type: "button", class: "ghost small", text: "Cerrar", onclick: () => dialog.close() })),
      el("div", { class: "pl-body" }, picture, el("div", { class: W / H > 1.5 ? "pl-side pl-under" : "pl-side" }, el("div", { class: "pl-legend" }, rows), plan.nota ? el("div", { class: "pl-note", text: plan.nota }) : "")));
    e.currentTarget.closest(".pl-list").append(dialog);
    dialog.showModal();
  };
  const thumb = el("button", { type: "button", class: "pl-thumb", title: "Ver en grande", "aria-label": `${title}: ver en grande`, onclick: open });
  thumb.innerHTML = drawing;
  thumb.style.width = `${Math.round(W * Math.min(THUMB[0] / W, THUMB[1] / H))}px`;
  return el("figure", { class: "pl-plan" }, el("figcaption", { text: title }), thumb);
}

// Los planos de un raid, en el orden en que se recorren. Nada si no se conoce ninguno.
export function plansEl(plans, raid, mobs) {
  const list = (plans.raids[raid] || []).map((id) => plans.planos[id]);
  if (!list.length) return null;
  const names = list.map((plan, i) => (list.length === 1 ? "Plano" : plan.marcas.some(([type]) => type === "jefe") && !plan.marcas.some(([type]) => type === "portal") ? "Sala del jefe" : `Mapa ${i + 1}`));
  return el("div", { class: "pl-list" }, list.map((plan, i) => planEl(plan, names[i], mobs)));
}
