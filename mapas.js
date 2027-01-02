// Mapas: la lista, la página de cada uno con los puntos donde salen sus monstruos, y el mapa pequeño que usan las demás páginas.
// Los datos están en datos/mapas.json y los dibujos en datos/mapas/. Las posiciones son las de nosapki.com; el tamaño de cada mapa, el del juego.
import { el, fillSelect, fmt, iconEl, itemInfo, localReady } from "./bazar.js";
import { ELEMENTS, raceName } from "./golpe.js";
import { loadMonsters, mobLevel, pictureEl } from "./monstruos.js";

// Colores de los monstruos de un mapa: los primeros, elegidos para distinguirse bien; si hay más, se sacan repartidos por el círculo cromático.
const COLORS = ["#ff3b3b", "#3d8bff", "#ffe11a", "#ff5bd8", "#20e0e0", "#ff9a1f", "#a66bff", "#ffffff", "#7dff3a", "#a0522d", "#00a86b", "#ffb3c8", "#1f3fd6", "#c9b458", "#111111", "#b8d8ff"];
export const colorOf = (i) => COLORS[i] || `hsl(${Math.round((i * 137.5) % 360)} 90% ${i % 2 ? 42 : 68}%)`;
const byName = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const plural = (n, one, many) => `${fmt.format(n)} ${n === 1 ? one : many}`;

// El grupo de cada mapa, de un número a otro. El juego no lo dice: los actos se reparten por dónde están, según sus portales y los TS que hay en ellos.
const SAVED = "gv.mapas";
const OTHER = "Otros";
const ACTS = [
  ["Acto 1", [1, 17], [49, 84], [103, 104], [2104, 2104], [2107, 2109]],
  ["Acto 2", [20, 33], [85, 102], [119, 121], [2111, 2111]],
  ["Acto 3", [41, 47], [105, 118], [122, 128], [2112, 2112]],
  ["Acto 4", [130, 142], [151, 153]],
  ["Acto 5", [170, 212]],
  ["Acto 6", [228, 246], [2526, 2527], [2600, 2604]],
  ["Acto 7", [2628, 2650]],
  ["Acto 8", [2700, 2715]],
  ["Acto 9", [265, 283]],
  ["Acto 10", [293, 307]],
];
// Estos van antes que los actos: un mapa que está aquí no sale en el suyo.
const PLACES = [
  ["Ciudades", [1, 1], [145, 147], [170, 170], [228, 228], [264, 264], [280, 280], [400, 400], [2628, 2628], [2700, 2700]],
  ["Valhalla", [260, 260], [2612, 2612]],
  ["Tart Hapendam", [261, 263], [2613, 2620]],
  ["SP Artista Marcial", [401, 413]],
  ["Sendas de Raid", [282, 283], [307, 307], [2500, 2500], [2507, 2523], [2530, 2580], [2587, 2590], [2623, 2623]], // mapas sin monstruos por los que se entra a un raid
];
export const actOf = (id) => [...PLACES, ...ACTS].find(([, ...ranges]) => ranges.some(([from, to]) => id >= from && id <= to))?.[0] || OTHER;

let loaded = null;
export async function loadMaps() {
  if (loaded) return loaded;
  const r = await fetch("datos/mapas.json");
  if (!r.ok) throw new Error("No puedo leer los datos de los mapas.");
  const raw = await r.json();
  const byId = new Map(Object.entries(raw).map(([id, [name, width, height, picture, portals, mobs, ts, npcs]]) => [Number(id), { id: Number(id), name, width, height, picture: !!picture, portals, mobs, ts, npcs }]));
  const ofMob = new Map(); // monstruo → [{ map, count, spots }]
  for (const map of byId.values()) for (const [mob, count, spots] of map.mobs) ofMob.set(mob, [...(ofMob.get(mob) || []), { map, count, spots }]);
  loaded = { byId, ofMob };
  return loaded;
}

// Lo que cae de cualquier monstruo de un mapa (datos/drops-mapa.json). of: mapa → { own, common }, lo suyo y lo de toda su zona; maps: objeto → [mapas].
let drops = null;
export async function loadMapDrops() {
  if (drops) return drops;
  const [r, { byId }] = await Promise.all([fetch("datos/drops-mapa.json"), loadMaps()]);
  if (!r.ok) throw new Error("No puedo leer los drops de los mapas.");
  const { zonas, mapas } = await r.json();
  const of = new Map(), maps = new Map();
  for (const [id, [zone, own]] of Object.entries(mapas)) {
    const map = byId.get(Number(id));
    if (!map) continue;
    const common = (zonas[zone] || []).filter((v) => !own.includes(v));
    of.set(map.id, { own, common });
    for (const v of [...own, ...common]) maps.set(v, [...(maps.get(v) || []), map]);
  }
  drops = { of, maps };
  return drops;
}

// Los mapas, repartidos por actos: [[nombre, mapas]].
export const byAct = (list) => [...ACTS, ...PLACES, [OTHER]].map(([name]) => [name, list.filter(({ id }) => actOf(id) === name)]).filter(([, maps]) => maps.length);

// Los puntos van seguidos: [x, y, x, y…].
const pairs = (spots) => spots.reduce((list, n, i) => (i % 2 ? list[list.length - 1].push(n) : list.push([n]), list), []);
const place = (map, x, y) => `left:${(x / map.width * 100).toFixed(2)}%;top:${(y / map.height * 100).toFixed(2)}%`;
export const dots = (map, spots, color, title) => pairs(spots).map(([x, y]) => el("span", { class: "mp-dot", title: title ? `${title} (${x}, ${y})` : `${x}, ${y}`, style: `${place(map, x, y)};background:${color}` }));

// El dibujo del mapa con lo que se le ponga encima. size: lo que mide su lado más largo. Los dibujos
// son de 800 píxeles (datos/mapas/N.jpg) y, para la lista, de 192 (datos/mapas/mini/N.jpg).
export function mapEl(map, size, ...layers) {
  const ratio = map.width / map.height;
  const width = Math.round(ratio >= 1 ? size : size * ratio);
  return el("div", { class: "mp-map", role: "img", "aria-label": `Mapa de ${map.name}`, style: `width:${width}px;aspect-ratio:${map.width}/${map.height}` },
    map.picture ? el("img", { src: `datos/mapas/${size > 192 ? "" : "mini/"}${map.id}.jpg`, alt: map.name, loading: "lazy" }) : null, ...layers);
}

// Las páginas que no se han podido preparar.
export const failed = (title, text) => [el("div", { class: "av-head" }, el("b", { text: title })), el("div", { class: "danger-text", role: "alert", text })];

// El principio de una página de detalle: para volver a su lista y el título.
export const detailHead = (pages, list, listName, title, ...more) => el("div", { class: "av-head" }, el("button", { type: "button", text: `← ${listName}`, onclick: () => pages.go(list) }), el("b", { text: title }), ...more);

// Para elegir varios mapas en un simulador. id: el de sus campos; usable(mapa): si se puede elegir; picked: los elegidos al empezar; onChange(ids): al cambiar.
export class MapPicker {
  constructor({ id, maps, mobs, usable, picked, onChange }) {
    this.maps = maps;
    this.picked = [...picked];
    this.onChange = onChange;
    this.list = [...maps.byId.values()].filter(usable).map((map) => ({ map, act: actOf(map.id), key: plain([map.name, ...map.mobs.map(([mob]) => mobs.byId.get(mob).name)].join("|")) }));
    const acts = [...[...ACTS, ...PLACES].map(([name]) => name), OTHER].filter((name) => this.list.some(({ act }) => act === name));
    this.text = el("input", { type: "search", placeholder: "Nombre del mapa o de un monstruo", "aria-label": "Buscar un mapa", oninput: () => this.render() });
    this.act = el("select", { "aria-label": "Acto", onchange: () => this.render() });
    fillSelect(this.act, [["", "Todos los actos"], ...acts.map((name) => [name, name])], "");
    this.chips = el("div", { class: "mk-chips" });
    this.results = el("div", { class: "mk-results" });
    this.finder = el("div", { class: "mk-finder", id }, el("div", { class: "bn-bar" }, this.text, this.act), this.results);
    this.button = el("button", { type: "button", class: "mk-open", "aria-controls": id, onclick: () => this.open(!this.opened) });
    this.box = el("div", { class: "mk" }, this.chips, this.finder);
    this.open(!this.picked.length);
    this.render();
  }

  open(on) {
    this.opened = on;
    this.finder.classList.toggle("hidden", !on);
    this.button.textContent = on ? "Cerrar la lista" : "+ Añadir mapas";
    this.button.setAttribute("aria-expanded", String(on));
  }

  set(ids) {
    this.picked = [...ids];
    this.render();
  }

  toggle(id) {
    this.picked = this.picked.includes(id) ? this.picked.filter((n) => n !== id) : [...this.picked, id];
    this.render();
    this.onChange([...this.picked]);
  }

  render() {
    const thumb = (map, size) => el("span", { class: "mk-thumb" }, mapEl(map, size));
    this.chips.replaceChildren(...this.picked.map((id) => this.maps.byId.get(id)).map((map) =>
      el("button", { type: "button", class: "mk-chip", title: `Quitar ${map.name}`, onclick: () => this.toggle(map.id) }, thumb(map, 34), el("span", { text: map.name }), el("span", { class: "muted", "aria-hidden": "true", text: "✕" }))), this.button);
    const words = plain(this.text.value.trim()).split(/\s+/);
    const found = this.list.filter(({ act, key }) => (!this.act.value || act === this.act.value) && words.every((w) => key.includes(w)));
    this.results.replaceChildren(...(found.length ? found.map(({ map, act }) => {
      const on = this.picked.includes(map.id);
      return el("button", { type: "button", class: `fo-result op-item${on ? " on" : ""}`, "aria-pressed": String(on), onclick: () => this.toggle(map.id) }, thumb(map, 46), el("span", {}, el("span", { text: map.name }), el("span", { class: "muted small", text: act })));
    }) : [el("div", { class: "muted", text: "Ningún mapa coincide con lo buscado." })]));
  }
}

// Una ventana como las del juego, dentro de una página.
export const pane = (title, ...children) => el("section", { class: "op-pane" }, el("div", { class: "op-title", text: title }), el("div", { class: "op-body" }, ...children));

// Igual, pero se pliega y se despliega al pulsar el título.
const fold = (title, ...children) => el("details", { class: "op-pane", open: "" }, el("summary", { class: "op-title", text: title }), el("div", { class: "op-body" }, ...children));

export class Maps {
  constructor(sheets, pages, listPage, page) {
    this.sheets = sheets;
    this.pages = pages;
    this.listPage = listPage;
    this.page = page;
    this.text = "";
    this.withMobs = false;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVED)); } catch { /* estropeado: se empieza de cero */ }
    this.picked = Array.isArray(saved) ? saved : []; // los grupos elegidos; ninguno: todos
    pages.add("mapas", { box: listPage, open: () => this.openList() });
    pages.add("mapa-", { of: "mapas", box: page, open: (id) => this.open(id) });
  }

  async openList() {
    if (this.list) return true;
    try {
      const [maps, mobs] = await Promise.all([loadMaps(), loadMonsters()]);
      this.list = [...maps.byId.values()].map((map) => {
        const names = map.mobs.map(([id]) => mobs.byId.get(id).name);
        return { map, act: actOf(map.id), key: plain(map.name), mobKeys: names.map(plain), names };
      });
    } catch (e) {
      this.listPage.replaceChildren(...failed("Mapas", `${e.message} Sal de esta página y vuelve a entrar.`));
      return true;
    }
    const text = el("input", { type: "search", placeholder: "Nombre del mapa o de un monstruo", "aria-label": "Nombre del mapa o de un monstruo", oninput: () => { this.text = text.value; this.renderList(); } });
    const box = el("input", { type: "checkbox", onchange: () => { this.withMobs = box.checked; this.renderList(); } });
    const acts = [...[...ACTS, ...PLACES].map(([name]) => name), OTHER];
    this.picked = this.picked.filter((name) => acts.includes(name));
    this.tabs = ["", ...acts].map((name) => {
      const count = el("span", { class: "av-tab-count" });
      return { name, count, button: el("button", { type: "button", class: "av-tab", onclick: () => this.toggle(name) }, el("span", { text: name || "Todos" }), count) };
    });
    this.count = el("div", { class: "muted small", role: "status" });
    this.results = el("div", { class: "ts-groups" });
    this.listPage.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Mapas" })),
      el("div", { class: "bn-bar" }, text, el("label", { class: "op-check" }, box, "Solo los que tienen monstruos")),
      el("div", { class: "av-tabs bn-types", role: "group", "aria-label": "Actos y otros grupos; puedes elegir varios" }, this.tabs.map(({ button }) => button)), this.count, this.results);
    this.renderList();
    return true;
  }

  toggle(act) {
    this.picked = !act ? [] : this.picked.includes(act) ? this.picked.filter((name) => name !== act) : [...this.picked, act];
    localStorage.setItem(SAVED, JSON.stringify(this.picked));
    this.renderList();
  }

  // Lo buscado, en todos los actos.
  found() {
    const words = plain(this.text.trim()).split(/\s+/);
    const all = (key) => words.every((w) => key.includes(w));
    return this.list.filter(({ map, key, mobKeys }) => (!this.withMobs || map.mobs.length) && (all(key) || mobKeys.some(all)));
  }

  renderList() {
    const everywhere = this.found();
    for (const { name, count, button } of this.tabs) {
      const on = name ? this.picked.includes(name) : !this.picked.length;
      button.classList.toggle("on", on);
      button.setAttribute("aria-pressed", String(on));
      count.textContent = String(name ? everywhere.filter(({ act }) => act === name).length : everywhere.length);
    }
    const found = everywhere.filter(({ act }) => !this.picked.length || this.picked.includes(act));
    const words = plain(this.text.trim()).split(/\s+/).filter(Boolean);
    this.count.textContent = !found.length ? (everywhere.length ? "Ningún mapa de los grupos elegidos coincide con lo buscado, pero sí de otros." : "Ningún mapa coincide con lo buscado.") : `${plural(found.length, "mapa", "mapas")}. Pulsa uno para ver dónde salen sus monstruos.`;
    const card = ({ map, mobKeys, names }) => {
      const hits = words.length ? names.filter((_, i) => words.every((w) => mobKeys[i].includes(w))) : []; // los monstruos por los que ha salido
      const info = hits.length ? [...new Set(hits)].slice(0, 3).join(", ") : map.mobs.length ? plural(map.mobs.length, "tipo de monstruo", "tipos de monstruos") : "Sin monstruos";
      return el("button", { type: "button", class: "fo-result mo-card", onclick: () => this.pages.go(`mapa-${map.id}`) },
        el("span", { class: "mp-thumb" }, mapEl(map, 128)),
        el("span", {}, el("b", { text: map.name }), el("span", { class: "muted small", text: info })));
    };
    this.results.replaceChildren(...this.tabs.map(({ name }) => [name, found.filter(({ act }) => act === name)]).filter(([, list]) => list.length).map(([name, list]) =>
      el("section", { class: "ts-group" }, el("h2", { text: name }), el("div", { class: "fo-results mo-grid" }, list.map(card)))));
  }

  // Lo que cae en el mapa, para debajo de su dibujo. Nada si no se sabe.
  dropsEl(found) {
    if (!found?.own.length && !found?.common.length) return null;
    const list = (items) => el("div", { class: "mp-drops" }, items.map((v) => el("button", { type: "button", class: "ts-item", title: `${itemInfo(v).n}: ver su ficha`, onclick: () => this.sheets.open(v) }, iconEl(itemInfo(v).i), el("span", { text: itemInfo(v).n }))));
    const both = found.own.length && found.common.length;
    return fold("Drops del mapa", el("div", { class: "small muted", text: "Los puede soltar cualquier monstruo de este mapa, además de los suyos." }),
      both ? el("h3", { text: "Propios de este mapa" }) : null, found.own.length ? list(found.own) : null,
      both ? el("h3", { text: "Comunes en la zona" }) : null, found.common.length ? list(found.common) : null);
  }

  async open(id) {
    let maps = null, mobs = null, drops = null;
    try { [maps, mobs, drops] = await Promise.all([loadMaps(), loadMonsters(), loadMapDrops()]); await localReady; } catch (e) { this.page.replaceChildren(...failed("Mapa", e.message)); return true; }
    const map = maps.byId.get(id);
    if (!map) { this.page.replaceChildren(detailHead(this.pages, "mapas", "Mapas", "Mapa"), el("div", { class: "danger-text", text: "No conozco ese mapa." })); return true; }
    const kinds = map.mobs.map(([mobId, count, spots]) => ({ mob: mobs.byId.get(mobId), count, spots })).sort((a, b) => a.mob.level - b.mob.level || byName.compare(a.mob.name, b.mob.name));
    const rows = []; // lo que se enseña y se oculta: [capa, botón]
    const toggle = ([layer, button], on) => { layer.classList.toggle("hidden", !on); button.classList.toggle("off", !on); button.setAttribute("aria-pressed", String(on)); };
    const entry = (layer, color, text, count, shape = "") => {
      const button = el("button", { type: "button", class: "mp-key", title: "Ocultar o enseñar sus puntos", onclick: () => toggle(row, layer.classList.contains("hidden")) },
        el("span", { class: `mp-swatch ${shape}`, style: `background:${color}` }), el("span", { text }), el("span", { class: "mp-count", text: `x${fmt.format(count)}` }));
      const row = [layer, button];
      toggle(row, true);
      rows.push(row);
      return button;
    };
    const glow = (layer) => { // toda la fila: al pasar por ella sus puntos destacan en el dibujo, y al pulsarla se ocultan o se enseñan
      const click = (e) => { if (!e.target.closest("button")) toggle(rows.find(([l]) => l === layer), layer.classList.contains("hidden")); };
      const on = () => layer.classList.add("hot"), off = () => layer.classList.remove("hot");
      return { class: "mp-row", title: "Ocultar o enseñar sus puntos", onclick: click, onpointerenter: on, onpointerleave: off, onfocusin: on, onfocusout: off };
    };
    const legend = kinds.map(({ mob, count, spots }, i) => {
      const color = colorOf(i);
      const layer = el("div", { class: "mp-layer" }, dots(map, spots, color, mob.name));
      return el("div", glow(layer), entry(layer, color, mob.name, count),
        el("span", { class: "muted small", text: [mobLevel(mob), mob.element ? ELEMENTS[mob.element] : "", raceName(mob)].filter(Boolean).join(" · ") }),
        el("button", { type: "button", class: "ghost", title: `Ver la ficha de ${mob.name}`, onclick: () => this.pages.go(`monstruo-${mob.id}`) }, pictureEl(mobs, mob, 34) || "Ficha"));
    });
    const mobRows = [...rows];
    // Los NPC, los TS y los portales van aparte, cada uno con su lista.
    const npcs = map.npcs.map(([name, count, spots, mobId], i) => {
      const color = colorOf(kinds.length + i);
      const layer = el("div", { class: "mp-layer" }, pairs(spots).map(([x, y]) => el("span", { class: "mp-dot npc", title: `${name} (${x}, ${y})`, style: `${place(map, x, y)};background:${color}` })));
      const mob = mobs.byId.get(mobId);
      const face = pictureEl(mobs, mob || { name, look: mobs.npcs[mobId] }, 34);
      return el("div", glow(layer), entry(layer, color, name, count, "npc"),
        mob ? el("button", { type: "button", class: "ghost", title: `Ver la ficha de ${name}`, onclick: () => this.pages.go(`monstruo-${mobId}`) }, face || "Ficha") : face ? el("span", { class: "mp-face" }, face) : null);
    });
    const places = (list, cls, color, text) => { // los TS y los portales: un interruptor para todos y, debajo, adónde lleva cada uno
      if (!list.length) return [];
      const layer = el("div", { class: "mp-layer" }, list.map(({ x, y, label, go }) => el("button", { type: "button", class: `mp-${cls}`, disabled: !go, title: label, "aria-label": label, style: place(map, x, y), onclick: () => this.pages.go(go) })));
      return [entry(layer, color, text, list.length, cls), ...list.map(({ x, y, label, go }) => el("button", { type: "button", class: "ts-item", disabled: !go, onclick: () => this.pages.go(go) }, el("span", { class: `mp-swatch ${cls}`, style: `background:${color}` }), el("span", { text: label }), el("span", { class: "muted small", text: `${x}, ${y}` })))];
    };
    const ts = places(map.ts.map(([id, name, x, y]) => ({ x, y, label: name, go: `ts-${id}` })), "ts", "#6d4bff", "Enseñar los TS");
    const portals = places(map.portals.map(([x, y, to]) => ({ x, y, label: maps.byId.get(to)?.name || "Otro mapa", go: maps.byId.has(to) ? `mapa-${to}` : "" })), "portal", "#35c6ff", "Enseñar los portales");
    const all = (on) => mobRows.forEach((row) => toggle(row, on));
    const picture = mapEl(map, 660, ...rows.map(([layer]) => layer));
    const side = el("div", { class: "mp-side" }, picture, this.dropsEl(drops.of.get(map.id)));
    side.style.setProperty("--w", picture.style.width);
    this.page.replaceChildren(
      detailHead(this.pages, "mapas", "Mapas", map.name, el("span", { class: "muted small", text: `${map.width} × ${map.height}` })),
      el("div", { class: "mp-layout" },
        side,
        el("div", { class: "mp-legend" },
          kinds.length ? fold("Monstruos de este mapa",
            el("div", { class: "small" }, el("b", { text: fmt.format(kinds.reduce((n, k) => n + k.count, 0)) }), ` en total, de ${plural(kinds.length, "tipo", "tipos")}. Pulsa un nombre para ocultar o enseñar sus puntos.`),
            kinds.length > 1 ? el("div", { class: "row" }, el("button", { type: "button", text: "Enseñar todos", onclick: () => all(true) }), el("button", { type: "button", text: "Ocultar todos", onclick: () => all(false) })) : null,
            ...legend) : fold("Monstruos", el("div", { class: "muted", text: "No se conocen monstruos en este mapa." })),
          npcs.length ? fold("NPC", ...npcs) : null,
          ts.length ? fold("TS", ...ts) : null,
          portals.length ? fold("Portales", ...portals) : null)));
    return true;
  }
}
