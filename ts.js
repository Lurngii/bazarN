// Time-Space: la lista por actos y la página de cada uno, con cómo se entra, las recompensas y el recorrido por sus salas.
// Los datos están en datos/ts.json y son los de nosapki.com, con los actos reordenados.
import { el, fmt, iconEl, itemInfo, localReady, orName } from "./bazar.js";
import { loadMonsters, mobCard } from "./monstruos.js";
import { detailHead, dots, failed, loadMaps, mapEl, pane } from "./mapas.js";

const SAVED = "gv.ts";
const ROOM = 70, GAP = 10, STEP = ROOM + GAP; // medidas del recorrido
const OFFSET = 7; // lo que se aparta la línea del centro, para que ida y vuelta no se pisen

// Tipos de sala y de portal: [id, nombre, explicación].
const ROOMS = [["start", "Inicio", "Donde se empieza"], ["empty", "Sin monstruos", "Se puede pasar sin luchar"], ["monsters", "Con monstruos", "Hay monstruos, pero no hace falta vencerlos para seguir"],
  ["waiting", "Con monstruos y espera", "Hay monstruos y hay que esperar en la sala"], ["fighting", "Combate", "Hay que vencer a los monstruos para que se abran los portales"]];
const PORTALS = { 0: ["open", "Portal abierto"], 1: ["closed", "Portal cerrado"], 2: ["open", "Portal abierto"], 4: ["exit", "Salida"], 5: ["exit-closed", "Salida cerrada"] };
const TIMES = { wait: ["⌛", "Hay que esperar"], add: ["⏱+", "Da tiempo"], less: ["⏱−", "Quita tiempo"] };

let loaded = null;
export async function loadTs() {
  if (loaded) return loaded;
  const r = await fetch("datos/ts.json");
  if (!r.ok) throw new Error("No puedo leer los datos de los TS.");
  const { groups } = await r.json();
  const list = groups.flatMap(({ name, ts }) => ts.map((t) => ({ ...t, group: name })));
  return loaded = { groups, list, byId: new Map(list.map((t, i) => [t.id, { ...t, before: list[i - 1], after: list[i + 1] }])) };
}

// Lo que se ve de un TS en una lista: su dibujo, su nombre y su nivel.
export const tsFace = (t) => [t.icon ? iconEl(t.icon) : orName(el("span", { class: `ts-gem ${t.gem}` }), "datos/cristales.png", "TS"), el("b", { text: t.name }), el("span", { class: "muted small", text: `Nv ${t.level}` })];

// Lo que dice una ficha de TS o de raid: bloques con apartados de textos, objetos o un mapa. Lo comparten los raids.
export function blocksEl(blocks, maps, sheets, pages) {
  const item = ([v, amount]) => el("button", { type: "button", class: "ts-item", title: `${itemInfo(v).n}: ver su ficha`, onclick: () => sheets.open(v) },
    iconEl(itemInfo(v).i), el("span", {}, itemInfo(v).n, amount ? el("b", { text: ` x${fmt.format(amount)}` }) : null));
  const part = ({ name, text, items, gold, map, at }) => {
    const where = map === undefined ? null : maps.byId.get(map);
    return el("div", { class: "ts-part" }, name ? el("h3", { text: name }) : null,
      ...(text || []).map((line) => el("div", { text: line })), gold ? el("div", { class: name === "Fama" ? "ts-fame" : "ts-gold", text: gold }) : null, ...(items || []).map(item),
      where ? el("button", { type: "button", class: "ts-map", title: `Ver el mapa de ${where.name}`, onclick: () => pages.go(`mapa-${map}`) },
        mapEl(where, 190, at ? dots(where, at, "#ff3b3b") : null), el("span", { text: where.name })) : null);
  };
  return el("div", { class: "ts-blocks" }, blocks.map(({ title, parts }) => pane(title, ...parts.map(part))));
}

// Por dónde va la línea del recorrido: un tramo [x1, y1, x2, y2, ¿salto?] por cada paso. Se va por la derecha, así la vuelta no tapa la ida.
export function routeLines(rooms, route) {
  const at = new Map(rooms.map((r) => [r.id, [r.col * STEP + ROOM / 2, r.row * STEP + ROOM / 2]]));
  return route.slice(1).map((id, i) => {
    const [x1, y1] = at.get(route[i]), [x2, y2] = at.get(id);
    const dx = Math.sign(x2 - x1) * OFFSET, dy = Math.sign(y2 - y1) * OFFSET;
    return [x1 - dy, y1 + dx, x2 - dy, y2 + dx, Math.abs(x2 - x1) + Math.abs(y2 - y1) > STEP];
  });
}

function routeEl({ rooms, route }) {
  const cols = Math.max(...rooms.map((r) => r.col)) + 1, rows = Math.max(...rooms.map((r) => r.row)) + 1;
  const width = cols * STEP - GAP, height = rows * STEP - GAP;
  const turns = new Map(); // sala → en qué pasos se está en ella
  route.forEach((id, i) => turns.set(id, [...(turns.get(id) || []), i + 1]));
  const lines = routeLines(rooms, route);
  const svg = el("div", { class: "ts-route", "aria-hidden": "true" });
  // Solo lleva números calculados aquí. Cada tramo enlaza con el siguiente, y una flecha a mitad de camino dice hacia dónde se va.
  svg.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><defs><marker id="ts-arrow" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8z" fill="#fff"/></marker></defs>${
    lines.map(([x1, y1, x2, y2, jump], i) => {
      const next = lines[i + 1];
      return `<path d="M${x1} ${y1}L${(x1 + x2) / 2} ${(y1 + y2) / 2}L${x2} ${y2}${next ? `L${next[0]} ${next[1]}` : ""}" marker-mid="url(#ts-arrow)"${jump ? ' stroke-dasharray="5 5"' : ""}/>`;
    }).join("")}</svg>`;
  return el("div", { class: "ts-scroll" }, el("div", { class: "ts-rooms", role: "group", "aria-label": "Salas", style: `width:${width}px;height:${height}px` },
    rooms.map((room) => {
      const [, name, hint] = ROOMS.find(([id]) => id === room.type);
      const visits = turns.get(room.id) || [];
      return el("div", { class: `ts-room ${room.type}`, title: `${name}. ${hint}.${visits.length ? ` Paso ${visits.join(", ")}.` : " No hace falta pasar por ella."}`, style: `left:${room.col * STEP}px;top:${room.row * STEP}px` },
        room.portals.map(([x, y, type]) => el("span", { class: `ts-portal ${PORTALS[type][0]}`, title: PORTALS[type][1], style: `left:${x}px;top:${y}px` })),
        room.things.map(([x, y, v]) => el("span", { class: "ts-thing", title: itemInfo(v).n.replace(/ \(no utilizad[oa]\)$/, ""), style: `left:${x}px;top:${y}px` }, iconEl(itemInfo(v).i))),
        room.time ? el("span", { class: "ts-time", title: TIMES[room.time][1], text: TIMES[room.time][0] }) : null,
        visits.length ? el("span", { class: "ts-turn", text: visits.join(" ") }) : null);
    }), svg));
}

function legendEl({ rooms }) {
  const types = new Set(rooms.map((r) => r.type)), portals = new Set(rooms.flatMap((r) => r.portals.map((p) => PORTALS[p[2]][0]))), times = new Set(rooms.map((r) => r.time));
  return el("div", { class: "ts-legend small" },
    ROOMS.filter(([id]) => types.has(id)).map(([id, name, hint]) => el("span", { title: hint }, el("i", { class: `ts-room ${id}` }), name)),
    [["open", "Portal abierto"], ["closed", "Portal cerrado"], ["exit", "Salida"], ["exit-closed", "Salida cerrada"]].filter(([id]) => portals.has(id)).map(([id, name]) => el("span", {}, el("i", { class: `ts-portal ${id}` }), name)),
    Object.entries(TIMES).filter(([id]) => times.has(id)).map(([, [sign, name]]) => el("span", {}, el("b", { text: sign }), name)));
}

export class TimeSpaces {
  constructor(sheets, pages, listPage, page) {
    this.sheets = sheets;
    this.pages = pages;
    this.listPage = listPage;
    this.page = page;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVED)); } catch { /* estropeado: se empieza de cero */ }
    this.picked = Array.isArray(saved) ? saved : []; // los apartados elegidos; ninguno: todos
    pages.add("ts", { box: listPage, open: () => this.openList() });
    pages.add("ts-", { of: "ts", box: page, open: (id) => this.open(id) });
  }

  async openList() {
    if (this.groups) return true;
    try {
      this.groups = (await loadTs()).groups;
      await localReady;
    } catch (e) {
      this.listPage.replaceChildren(...failed("Time-Space", `${e.message} Sal de esta página y vuelve a entrar.`));
      return true;
    }
    this.picked = this.picked.filter((name) => this.groups.some((g) => g.name === name));
    const total = this.groups.reduce((n, g) => n + g.ts.length, 0);
    const tab = (name, text, count) => el("button", { type: "button", class: "av-tab", onclick: () => this.toggle(name) }, el("span", { text }), el("span", { class: "av-tab-count", text: String(count) }));
    this.tabs = [["", tab("", "Todos", total)], ...this.groups.map((g) => [g.name, tab(g.name, g.name, g.ts.length)])];
    this.results = el("div", { class: "ts-groups" });
    this.listPage.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Time-Space" })),
      el("div", { class: "av-tabs bn-types", role: "group", "aria-label": "Actos; puedes elegir varios" }, this.tabs.map(([, button]) => button)),
      el("div", { class: "muted small", text: "Pulsa los actos que quieras ver; puedes elegir varios. Pulsa un TS para ver su recorrido." }), this.results);
    this.renderList();
    return true;
  }

  toggle(name) {
    this.picked = !name ? [] : this.picked.includes(name) ? this.picked.filter((n) => n !== name) : [...this.picked, name];
    localStorage.setItem(SAVED, JSON.stringify(this.picked));
    this.renderList();
  }

  renderList() {
    for (const [name, button] of this.tabs) {
      const on = name ? this.picked.includes(name) : !this.picked.length;
      button.classList.toggle("on", on);
      button.setAttribute("aria-pressed", String(on));
    }
    this.results.replaceChildren(...this.groups.filter((g) => !this.picked.length || this.picked.includes(g.name)).map((g) => el("section", { class: "ts-group" }, el("h2", { text: g.name }),
      el("div", { class: "ts-list" }, g.ts.map((t) => el("button", { type: "button", class: "ts-card", title: `${g.name}: ${t.name}`, onclick: () => this.pages.go(`ts-${t.id}`) },
        ...tsFace(t)))))));
  }

  async open(id) {
    let data = null, maps = null, mobs = null;
    try { [data, maps, mobs] = await Promise.all([loadTs(), loadMaps(), loadMonsters()]); await localReady; } catch (e) { this.page.replaceChildren(...failed("Time-Space", e.message)); return true; }
    const t = data.byId.get(id);
    if (!t) { this.page.replaceChildren(detailHead(this.pages, "ts", "TS", "Time-Space"), el("div", { class: "danger-text", text: "No conozco ese TS." })); return true; }
    const near = (other, text) => el("button", { type: "button", disabled: !other, title: other ? `${other.group}: ${other.name}` : null, text, onclick: () => this.pages.go(`ts-${other.id}`) });
    this.page.replaceChildren(
      detailHead(this.pages, "ts", "TS", `${t.group}: ${t.name}`, el("span", { class: "spacer" }), near(t.before, "‹ Anterior"), near(t.after, "Siguiente ›")),
      blocksEl(t.blocks, maps, this.sheets, this.pages),
      pane("Recorrido", ...(t.rooms.length ? [
        t.route.length > 1 ? null : el("div", { class: "muted small", text: "No se conoce el recorrido: estas son sus salas." }),
        legendEl(t), routeEl(t)] : [el("div", { class: "muted", text: "No se conocen sus salas." })])),
      t.mobs.length ? pane("Monstruos", el("div", { class: "fo-results mo-grid" }, t.mobs.map((mob) => mobCard(mobs, mobs.byId.get(mob), this.pages)))) : "");
    return true;
  }
}
