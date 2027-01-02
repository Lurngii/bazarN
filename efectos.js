// Efectos: lo que se ve sobre un personaje o un monstruo (Enfado, Hemorragia…). La página para buscarlos y la ventana de cada uno.
// Los datos están en datos/efectos.json y los iconos en datos/efectos.png, que crea actualizar-datos.bat con los archivos del juego.
import { el, fillSelect, fmt, orName } from "./bazar.js";
import { pagerButtons } from "./monstruos.js";

const PAGE = 60;
const CELL = 36;  // lado de cada icono en la lámina
const SHEET = "datos/efectos.png";
const KINDS = ["Positivo", "Neutral", "Negativo"];
const GROUPS = ["General", "Magia", "Veneno", "Enfermedad"];
const SORTS = [["game", "Orden del juego"], ["name", "Nombre"], ["up", "Nivel, menor primero"], ["down", "Nivel, mayor primero"]];
const byName = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const LINK = /\{(\d+)\}/; // en las frases, el número de otro efecto

let loaded = null;
export async function loadEffects() {
  if (loaded) return loaded;
  const r = await fetch("datos/efectos.json");
  if (!r.ok) throw new Error("No puedo leer los datos de los efectos.");
  const raw = await r.json();
  const phrases = (list) => list.map((i) => raw.textos[i]);
  const list = raw.efectos.map(([id, name, icon, kind, group, level, time, family, text, does, delay, later, next, chance]) =>
    ({ id, name, icon, kind, group, level, time: time / 10, family, text, does: phrases(does), delay: delay / 10, later: phrases(later), next, chance }));
  loaded = { list, byId: new Map(list.map((e) => [e.id, e])), cols: raw.cols, sides: raw.sides, places: new Map(raw.icons.map((id, i) => [id, i])) };
  return loaded;
}

const seconds = (n) => `${fmt.format(n)} ${n === 1 ? "segundo" : "segundos"}`;
function longTime(s) {
  if (s < 120) return seconds(s);
  const parts = [[Math.floor(s / 3600), "h"], [Math.floor(s / 60) % 60, "min"], [Math.round(s % 60), "s"]];
  return parts.filter(([n]) => n).map(([n, unit]) => `${n} ${unit}`).join(" ");
}
const kindText = ({ kind, group }) => `Efecto ${["", "de magia ", "de veneno ", "de enfermedad "][group]}${KINDS[kind].toLowerCase()}`;

// El icono de un efecto. name: lo que se pone en su lugar si no se puede cargar y no está ya escrito al lado.
function effectIcon(data, effect, name = "") {
  const n = data.places.get(effect.icon);
  if (n == null) return el("span", { class: "bz-icon" });
  return orName(el("span", { class: "bz-icon", style: `background: #111517 url("${SHEET}") -${(n % data.cols) * CELL}px -${Math.floor(n / data.cols) * CELL}px no-repeat` }), SHEET, name);
}

// Igual, pero ajustado al dibujo, sin marco ni hueco alrededor: para ponerlo junto a un texto.
export function smallIcon(data, effect, size) {
  const n = data.places.get(effect.icon);
  if (n == null) return null;
  const side = data.sides[n], scale = size / side, at = (i) => (-(i * CELL + (CELL - side) / 2) * scale).toFixed(2);
  return orName(el("span", { class: "ef-icon", style: `width:${size}px;height:${size}px;background:url("${SHEET}") ${at(n % data.cols)}px ${at(Math.floor(n / data.cols))}px / ${(data.cols * CELL * scale).toFixed(2)}px auto no-repeat` }), SHEET);
}

// Una frase con los efectos que nombra convertidos en botones, con su icono, que abren su ventana.
export function effectText(data, text, open) {
  return text.split(new RegExp(LINK, "g")).map((part, i) => {
    if (i % 2 === 0) return part.replace(/nivel ([×/]) /g, "nivel\u00a0$1\u00a0"); // para que no se parta al final de la línea
    const effect = data.byId.get(Number(part));
    return effect ? el("button", { type: "button", class: "ef-link", title: `Ver el efecto ${effect.name}`, onclick: () => open(effect.id) }, smallIcon(data, effect, 20), el("span", { text: effect.name })) : "?";
  });
}

// Lo que va en su ventana, como en el juego, y los de su misma familia, para la segunda.
export function effectSheet(data, effect, open) {
  const line = (children, cls = "") => el("div", { class: cls }, children);
  const block = (...lines) => (lines.length ? [el("div", { class: "fo-block" }, lines)] : []);
  const does = (texts) => texts.map((text) => line(effectText(data, text, open), "fo-effect"));
  const next = effect.next && data.byId.has(effect.next) ? [`Al terminar, {${effect.next}} aparece con una probabilidad del ${effect.chance}%`] : [];
  const family = data.list.filter((e) => e.family === effect.family && e !== effect);
  return {
    sheet: [
      el("div", { class: "fo-top" }, effectIcon(data, effect), el("h2", { class: "fo-name", text: effect.name })),
      ...block(line(kindText(effect), ["ef-good", "ef-neutral", "ef-bad"][effect.kind]), line(`Nivel ${effect.level}`), ...(effect.time > 0 ? [line(`Duración: ${longTime(effect.time)}`)] : [])),
      ...block(...(effect.text ? [line(effect.text, "fo-text")] : [])),
      ...block(...does(effect.does)),
      ...(effect.later.length ? block(...(effect.delay ? [line(`Después de ${seconds(effect.delay)}:`, "fo-title")] : []), ...does(effect.later)) : []),
      ...block(...does(next)),
    ],
    family: family.map((e) => el("button", { type: "button", class: "fo-item", title: "Ver este efecto", onclick: () => open(e.id) }, smallIcon(data, e, 24), el("span", {}, e.name, el("span", { class: "fo-note", text: ` Nivel ${e.level}` })))),
  };
}

const newSearch = () => ({ text: "", kind: "", group: "", sort: "game", from: 0, to: 0, page: 1 });

export class Effects {
  constructor(sheets, pages, page) {
    this.sheets = sheets;
    this.page = page;
    this.st = newSearch();
    pages.add("efectos", { box: page, open: () => this.open() });
  }

  async open() {
    if (this.list) return true;
    try {
      this.data = await loadEffects();
      this.list = this.data.list.map((e) => ({ e, key: plain(e.name) }));
    } catch (e) {
      this.page.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Efectos" })), el("div", { class: "danger-text", text: `${e.message} Sal de esta página y vuelve a entrar.` }));
      return true;
    }
    this.build();
    return true;
  }

  build() {
    const { st } = this;
    const change = (key, value) => { st[key] = value; st.page = 1; this.render(); };
    const select = (label, options, key) => {
      const box = el("select", { "aria-label": label, onchange: () => change(key, box.value) });
      fillSelect(box, options, st[key]);
      return el("label", {}, label, box);
    };
    const text = el("input", { type: "search", placeholder: "Nombre del efecto", "aria-label": "Nombre del efecto", oninput: () => change("text", text.value) });
    const level = (label, key) => {
      const box = el("input", { type: "number", min: "0", max: "99", step: "1", "aria-label": label, oninput: () => change(key, Math.max(0, Math.trunc(Number(box.value)) || 0)) });
      return box;
    };
    const numbered = (all, names) => [["", all], ...names.map((name, i) => [String(i), name])];
    this.results = el("div", { class: "fo-results ef-grid" });
    this.count = el("div", { class: "muted small", role: "status" });
    this.pagers = [0, 1].map(() => el("div", { class: "row bz-pager mo-pager", role: "group", "aria-label": "Páginas" }));
    this.page.replaceChildren(
      el("div", { class: "av-head" }, el("b", { text: "Efectos" })),
      el("div", { class: "bn-bar" }, text,
        select("Tipo", numbered("Todos", KINDS), "kind"),
        select("Categoría", numbered("Todas", GROUPS), "group"),
        el("label", {}, "Nivel", level("Nivel mínimo", "from"), "a", level("Nivel máximo", "to")),
        select("Ordenar por", SORTS, "sort"),
        el("button", { type: "button", text: "Limpiar filtros", onclick: () => { this.st = newSearch(); this.build(); } })),
      this.count, this.pagers[0], this.results, this.pagers[1]);
    this.render();
  }

  found() {
    const { text, kind, group, from, to, sort } = this.st;
    const words = plain(text.trim()).split(/\s+/);
    const list = this.list.filter(({ e, key }) => words.every((w) => key.includes(w))
      && (kind === "" || e.kind === Number(kind)) && (group === "" || e.group === Number(group)) && (!from || e.level >= from) && (!to || e.level <= to));
    if (sort === "game") return list;
    return list.sort((a, b) => (sort === "up" ? a.e.level - b.e.level : sort === "down" ? b.e.level - a.e.level : 0) || byName.compare(a.e.name, b.e.name));
  }

  render() {
    const { st } = this;
    const found = this.found();
    const pages = Math.max(1, Math.ceil(found.length / PAGE)), start = (st.page - 1) * PAGE;
    this.count.textContent = !found.length ? "Ningún efecto coincide con lo buscado."
      : `${fmt.format(found.length)} ${found.length === 1 ? "efecto" : "efectos"}${pages > 1 ? `, del ${fmt.format(start + 1)} al ${fmt.format(Math.min(found.length, start + PAGE))}` : ""}. Pulsa uno para ver lo que hace.`;
    this.results.replaceChildren(...found.slice(start, start + PAGE).map(({ e }) => el("button", { type: "button", class: "fo-result", onclick: () => this.sheets.openEffect(e.id) },
      smallIcon(this.data, e, 34), el("span", {}, el("b", { text: e.name })))));
    pagerButtons(this.pagers, st.page, pages, (page) => { st.page = page; this.render(); this.count.scrollIntoView({ block: "start" }); });
  }
}
