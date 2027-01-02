// Ficha de objeto: lo que dice el juego de cada uno, qué monstruos lo sueltan y en qué recetas sale. Y la página para buscarlos todos.
// Los datos están en datos/fichas.json, que crea actualizar-datos.bat con los archivos del juego; las recetas las da el Optimizer.
import { el, fillSelect, fmt, iconEl, itemInfo, localReady } from "./bazar.js";
import { CLASSES, ELEMENTS, raceName } from "./golpe.js";
import { byAct, loadMapDrops } from "./mapas.js";
import { effectSheet, effectText, loadEffects } from "./efectos.js";
import { findDropper, loadMonsters } from "./monstruos.js";

// Qué es cada objeto, por el número que lleva su ficha.
const KINDS = ["Arma principal", "Arma secundaria", "Armadura", "Sombrero", "Guantes", "Zapatos", "Máscara", "Collar", "Anillo", "Brazalete", "Hada", "Amuleto", "Minimascota", "Disfraz", "Gorro de disfraz", "Aspecto de arma", "Alas",
  "Tarjeta de especialista", "Tarjeta de compañero", "Mascota, perla o caja", "Concha", "Poción o comida", "Material", "Título", "Pez", "Casa y jardín", "Montura", "Otros", "Objeto de misión"];
// Lo que el juego escribe bajo el nombre de los que no son equipo, por la categoría de su ficha.
const TITLES = { 10: "Items generales", 11: "Regulación de equipamiento", 12: "Ítems de producción", 13: "Un monstruo lo dejará caer", 14: "Objetos especiales", 15: "Poción Sagrada", 16: "Evento", 17: "Título", 18: "Aventura",
  20: "Venta", 21: "Comida", 22: "Snack", 23: "Pescado", 24: "Items mágicos", 25: "Material", 26: "Items del compañero", 27: "Munición", 30: "Casa", 31: "Terraza", 32: "Espacio de producción", 33: "Jardín", 35: "Casa de vacaciones", 36: "Almacén" };
const FORBIDDEN = [[2, "[Dejar caer]"], [4, "[Cambio]"], [1, "[Venta]"]]; // en las marcas de la ficha
const GROUPS = [["Armas", [0, 1]], ["Armaduras", [2]], ["Sombreros, guantes, zapatos y máscaras", [3, 4, 5, 6]], ["Joyas", [7, 8, 9]], ["Hadas", [10]], ["Amuletos y minimascotas", [11, 12]], ["Disfraces, alas y aspectos", [13, 14, 15, 16]],
  ["Tarjetas de especialista", [17, 18]], ["Mascotas, perlas y cajas", [19]], ["Conchas", [20]], ["Pociones y comida", [21]], ["Materiales", [22]], ["Títulos", [23]], ["Peces", [24]], ["Casa y jardín", [25]], ["Monturas", [26]], ["Objetos de misión", [28]], ["Otros", [27]]];
// Las categorías del buscador: cada grupo y, debajo, lo que lleva dentro si es más de una cosa. [id, nombre, números]
const CATEGORIES = [["", "Todas", null], ...GROUPS.flatMap(([name, kinds]) => [[`g${kinds[0]}`, name, kinds], ...(kinds.length > 1 ? kinds.map((k) => [`k${k}`, `\u00a0\u00a0· ${KINDS[k]}`, [k]]) : [])])];
// Las casillas del buscador: [id, texto, explicación].
const CHECKS = [["hero", "De héroe", "Solo el equipo que pide nivel de héroe"], ["sold", "Se vende en el bazar", "Solo lo que el juego deja vender en el bazar"], ["dropped", "Lo suelta un monstruo", "Solo lo que sueltan los monstruos"], ["made", "Se puede fabricar", "Solo lo que tiene alguna receta conocida"]];
const SORTS = [["name", "Nombre"], ["up", "Nivel, menor primero"], ["down", "Nivel, mayor primero"]];
const FEW_MAPS = 24; // hasta aquí, los mapas donde cae un objeto salen ya desplegados
const PAGE = 60; // objetos que se enseñan de una vez
const MAGE = 8;  // su clase, en los bits de la ficha
const ALL = 31, ALL_BUT_FIRST = 30;
const byName = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

let sheets = null;
export async function loadSheets() {
  if (sheets) return sheets;
  const r = await fetch("datos/fichas.json");
  if (!r.ok) throw new Error("No puedo leer los datos de los objetos.");
  sheets = await r.json();
  return sheets;
}

export function readSheet(data, v) {
  const raw = data.fichas[v];
  if (!raw) return null;
  const [kind, level, hero, classes, stats, effects, description, price, group, marks, drops = []] = raw;
  return { v: Number(v), kind, level, hero: !!hero, classes, stats, effects: effects.map((e) => phrase(data, e)), description, price, title: TITLES[group] || "", marks,
    drops: drops.map(([mob, chance, amount]) => { const [name, mobLevel, heroLevel] = data.mobs[mob]; return { name, level: mobLevel, hero: heroLevel, chance: chance / 1000, amount }; }).sort((a, b) => b.chance - a.chance || a.level - b.level) };
}

// La frase de un efecto con sus valores; los efectos que nombra siguen como {número}. En la del daño a una raza, el primero es el número de la raza.
function phrase(data, [id, ...values]) {
  const text = data.textos[id];
  if (text.startsWith("Aumenta los daños de %s")) values[0] = `«${raceName({ race: Math.floor(values[0] / 10), type: values[0] % 10 })}»`;
  return text.replace(/%s/g, () => { const value = values.shift(); return typeof value === "number" ? fmt.format(value) : value; });
}

export const levelText = ({ level, hero }) => (!level ? "" : hero ? `Nivel de héroe ${level}` : `Nivel ${level}`);
export function classText(classes) {
  if (!classes || classes === ALL) return "";
  if (classes === ALL_BUT_FIRST) return "Todas las clases menos Aventurero";
  const names = CLASSES.filter((_, i) => classes & (1 << i));
  return names.length === 1 ? `Solo ${names[0]}` : names.join(", ");
}

// Las estadísticas de la ficha: [[nombre, valor]].
export function statLines({ kind, classes, stats, marks = 0 }) {
  const some = (list) => list.filter(([, value]) => value);
  const n = (x) => (x ? fmt.format(x) : "");
  if (kind <= 1) {
    const [min, max, aim, crit, critDmg] = stats;
    return some([["Daños", max ? `${fmt.format(min)}~${fmt.format(max)}` : ""], ...(kind === 0 && classes === MAGE ? [["Concentración", n(aim)]] : [["Índice de acierto", n(aim)], ["Probabilidad de crítico", `${crit} %`], ["Daño crítico", `${critDmg} %`]]), ["Munición", marks & 32 ? "0/100" : ""]]);
  }
  // Como en el juego, lo que protege enseña sus defensas aunque sean cero; las resistencias, solo los guantes y los zapatos.
  if (kind <= 6) return ["Defensa cuerpo a cuerpo", "Defensa a distancia", "Defensa mágica", "Esquivar"].map((name, i) => [name, fmt.format(stats[i])]);
  if (kind <= 9) return [["Nivel máximo de opción", fmt.format(stats[0])], ["Opciones", `0/${stats[1]}`]];
  if (kind === 10) return [["Atributo", stats[0] ? `Atributo de ${ELEMENTS[stats[0]].toLowerCase()}` : "Ningún elemento"], ["El poder de ataque aumenta un", `${stats[1]} % a un atributo`]];
  return [];
}

// Lo que se sabe del objeto y el juego no escribe en su ficha: va en la segunda ventana. La comida sin cantidades de verdad lleva números sueltos de una cifra.
function moreLines({ kind, stats, classes }) {
  const list = kind === 11 ? [["Duración", stats[0] >= 600 && stats[0] % 600 === 0 ? `${fmt.format(stats[0] / 600)} min` : ""]]
    : kind === 17 ? [["La usa", classText(classes).replace(/^Solo /, "")]]
    : kind === 21 ? [["Recupera HP", stats[0] > 9 ? fmt.format(stats[0]) : ""], ["Recupera MP", stats[1] > 9 ? fmt.format(stats[1]) : ""]] : [];
  return list.filter(([, value]) => value);
}

const resistLines = ({ stats }) => ["al fuego", "al agua", "a la luz", "a las tinieblas"].map((name, i) => [`Resistencia ${name}`, `${stats[4 + i]} %`]);
const WORN = (kind) => kind <= 10 || (kind >= 13 && kind <= 16); // en estos el precio va como «Precio: 100» y los efectos, antes de la descripción

// Si se ha pulsado fuera de la ventana, en el fondo.
const outside = (box, { clientX: x, clientY: y }) => { const r = box.getBoundingClientRect(); return x < r.left || x > r.right || y < r.top || y > r.bottom; };

const newSearch = () => ({ text: "", category: "", cls: -1, sort: "name", from: 0, to: 0, shown: PAGE });

export class Sheets {
  // op: el Optimizer, que tiene las recetas.
  constructor(op, pages, page) {
    this.op = op;
    this.pages = pages;
    this.page = page;
    this.trail = []; // las fichas abiertas antes de esta, para volver: [función que la abre, número]
    this.dialog = el("dialog", { class: "fo-dialog", "aria-label": "Ficha", onclick: (e) => { if (e.target === this.dialog && outside(this.dialog, e)) this.dialog.close(); } });
    document.body.append(this.dialog);
    addEventListener("pagina", () => this.dialog.close());
    this.st = newSearch();
    pages.add("objetos", { box: page, open: () => this.openSearch() });
  }

  // ---------------------------------------------------------------- ventana
  // Apunta la ficha que se abre y devuelve si sigue siendo la última pedida.
  start(kind, v, back) {
    if (!this.dialog.open) this.trail = [];
    else if (!back && this.current) this.trail.push(this.current);
    const now = this.current = [kind, v];
    return () => this.current === now;
  }

  show(...windows) {
    this.dialog.replaceChildren(...windows);
    if (!this.dialog.open) this.dialog.showModal();
  }

  backButton() {
    if (!this.trail.length) return [];
    return [el("button", { type: "button", class: "fo-back", text: "← Volver", onclick: () => { const [kind, v] = this.trail.pop(); this[kind](v, { back: true }); } })];
  }

  // Los monstruos tienen su propia página (monstruo.js); al ir a ella se cierra la ventana.
  openMonster(id) { this.pages.go(`monstruo-${id}`); }

  async toDamage(id) {
    this.dialog.close();
    await this.op.damage.choose(id);
    this.pages.go("dano");
  }

  async open(v, { back = false } = {}) {
    const last = this.start("open", v, back);
    let sheet = null, links = { made: [], used: [], sims: [] }, error = "";
    try { sheet = readSheet(await loadSheets(), v); } catch (e) { error = e.message; }
    try { links = await this.op.linksOf(v); } catch (e) { error ||= e.message; }
    if (sheet?.drops.length) {
      // Sin los monstruos la ficha sale igual, pero sus nombres no se pueden pulsar.
      try { const data = await loadMonsters(); for (const d of sheet.drops) d.id = findDropper(data, d, v)?.id; } catch { /* sin enlaces */ }
    }
    let maps = [], known = null;
    if (sheet?.effects.some((text) => text.includes("{"))) try { known = await loadEffects(); } catch { /* la ficha sale sin sus nombres */ }
    try { maps = (await loadMapDrops()).maps.get(Number(v)) || []; } catch { /* la ficha sale sin ellos */ }
    if (!last()) return; // mientras se leía se ha pedido otra
    this.render(v, sheet, { ...links, maps, known }, error);
  }

  // La ventana de un efecto (efectos.js) y, al lado, los de su misma familia.
  async openEffect(id, { back = false } = {}) {
    const last = this.start("openEffect", id, back);
    let found = null, error = "";
    try { const data = await loadEffects(); found = effectSheet(data, data.byId.get(id), (other) => this.openEffect(other)); } catch (e) { error = e.message; }
    if (!last()) return;
    const family = found?.family || [];
    this.show(this.window(`Información 1/${family.length ? 2 : 1}`, [...this.backButton(), ...(found?.sheet || [el("div", { class: "fo-block danger-text", role: "alert", text: error })])], "fo-game"),
      ...(family.length ? [this.window("Información 2/2", [el("div", { class: "fo-section" }, el("h3", { text: "Efectos vinculados" }), ...family)])] : []));
  }

  itemButton(v, text = itemInfo(v).n) {
    return el("button", { type: "button", class: "fo-item", title: "Ver su ficha", onclick: () => this.open(v) }, iconEl(itemInfo(v).i), el("span", { text }));
  }

  // Una ventana como las de información del juego: barra con el título y, debajo, el contenido.
  window(title, children, cls = "") {
    return el("section", { class: `fo-window ${cls}`, "aria-label": title },
      el("div", { class: "fo-bar" }, el("span", { text: title }), el("button", { type: "button", class: "fo-x", "aria-label": "Cerrar", title: "Cerrar", text: "×", onclick: () => this.dialog.close() })),
      el("div", { class: "fo-body" }, children));
  }

  render(v, sheet, links, error) {
    const more = this.sources(sheet, links);
    const pages = more.length ? 2 : 1;
    this.show(this.window(`Información 1/${pages}`, this.gameSheet(itemInfo(v), sheet, error, links.known), "fo-game"), ...(more.length ? [this.window("Información 2/2", more)] : []));
  }

  // La primera ventana, en el orden, con las palabras y con los colores del juego (contrastado con las fichas de nosapki.com).
  gameSheet(info, sheet, error, known) {
    const line = (text, cls = "") => el("div", { class: cls, text });
    const block = (...lines) => (lines.length ? [el("div", { class: "fo-block" }, lines)] : []);
    const top = [...this.backButton(), el("div", { class: "fo-top" }, iconEl(info.i), el("h2", { class: "fo-name", text: `${info.n}${sheet?.marks & 64 ? " (Limitado)" : ""}` }))];
    if (error) top.push(el("div", { class: "fo-block danger-text", role: "alert", text: error }));
    if (!sheet) return [...top, ...(error ? [] : block(line("El juego no dice nada más de este objeto.", "fo-note")))];
    const { kind, marks, level, hero, price } = sheet;
    const stat = ([name, value]) => line(name.startsWith("El poder") ? `${name} ${value}` : `${name}: ${value}`, "fo-stat");
    const stats = statLines(sheet).map(stat);
    const not = FORBIDDEN.filter(([bit]) => marks & bit).map(([, name]) => name);
    // Lo que no se vende por otra cosa que sus marcas.
    const blocked = not.length ? [line(`${not.join(", ")} No es posible`, "fo-stat")] : info.unsellable ? [line("[Venta] No es posible", "fo-stat")] : [];
    const effects = block(...sheet.effects.map((text) => el("div", { class: "fo-effect" }, known ? effectText(known, text, (id) => this.openEffect(id)) : text.replace(/\{\d+\}/g, "otro efecto"))));
    const description = block(...(sheet.description ? [line(sheet.description, "fo-text")] : []));
    if (!WORN(kind)) {
      return [...top, ...block(...(sheet.title ? [line(sheet.title, "fo-title")] : [])), ...block(...blocked),
        ...block(line(`${fmt.format(price)} Oro`, "fo-price")), ...description, ...effects];
    }
    const who = [];
    if (kind <= 6 || kind >= 13) {
      const names = CLASSES.filter((_, c) => sheet.classes & (1 << c));
      if (names.length && sheet.classes !== ALL) who.push(line(`${names.join(", ")} solo`, "fo-who"));
    }
    if (level) who.push(line(`Se requiere: ${hero ? "Nivel de héroe" : "Nivel"}: ${level}Lv`, "fo-who"));
    if (kind <= 2) who.push(line("Nivel de rareza 0", "fo-who"));
    const jewel = kind >= 7 && kind <= 9, paired = kind === 4 || kind === 5; // los guantes y los zapatos se combinan entre sí
    return [...top,
      ...block(...(marks & 24 ? [line(`Sólo para ${marks & 8 ? "hombres" : "mujeres"}`, "fo-title")] : [])),
      ...block(...who, ...(jewel ? stats : [])),
      ...block(...(paired ? [line("Combinaciones: 0", "fo-who")] : [])),
      ...block(...(kind === 10 ? stats : [])), ...block(...blocked), ...block(...(jewel || kind === 10 ? [] : stats)),
      ...block(...(paired ? resistLines(sheet).map(stat) : [])),
      ...block(line(`Precio: ${fmt.format(price)}`, "fo-price")), ...effects, ...description];
  }

  // La segunda: de dónde sale y para qué sirve. Una lista vacía si no se sabe nada.
  sources(sheet, { made, used, sims, maps }) {
    const section = (title, ...children) => el("div", { class: "fo-section" }, el("h3", { text: title }), ...children);
    const body = [], more = sheet ? moreLines(sheet) : [];
    if (more.length) body.push(section("Datos", ...more.map(([name, value]) => el("div", { class: "fo-stat", text: `${name}: ${value}` }))));
    if (sheet?.drops.length) {
      body.push(section("Lo sueltan", ...sheet.drops.map((d) => el("div", { class: "fo-drop" }, d.id === undefined ? el("span", { text: d.name }) : el("button", { type: "button", class: "fo-item", title: "Ver su ficha", text: d.name, onclick: () => this.openMonster(d.id) }), el("span", { class: "fo-note", text: `Lv ${d.level}${d.hero ? ` (+${d.hero})` : ""}${d.amount > 1 ? ` · x${fmt.format(d.amount)}` : ""} ` }), el("span", { class: "fo-damage", text: `${fmt.format(d.chance)}%` })))));
    }
    if (maps.length) {
      body.push(section("Drop de mapa", el("div", { class: "fo-note", text: `Lo puede soltar cualquier monstruo de ${maps.length === 1 ? "este mapa" : `estos ${maps.length} mapas`}.` }),
        ...byAct(maps).map(([act, list]) => el("details", { class: "fo-maps", open: maps.length <= FEW_MAPS ? "" : null }, el("summary", { text: `${act} (${list.length})` }),
          ...list.map((map) => el("button", { type: "button", class: "fo-item", title: "Ver el mapa", text: map.name, onclick: () => { this.dialog.close(); this.pages.go(`mapa-${map.id}`); } }))))));
    }
    if (made.length) {
      body.push(section("Se fabrica con", ...made.map(({ q, m }, i) => el("div", { class: "fo-recipe" },
        made.length > 1 || q > 1 ? el("div", { class: "fo-note", text: [made.length > 1 ? `Receta ${i + 1}` : "", q > 1 ? `salen ${fmt.format(q)}` : ""].filter(Boolean).join(" · ") }) : null,
        ...m.map(([item, amount]) => this.itemButton(item, `${itemInfo(item).n} x${fmt.format(amount)}`))))));
    }
    if (sims.length) body.push(section("Se usa en", ...sims.map(({ key, text }) => el("button", { type: "button", class: "fo-sim", title: "Abrir su simulador", text, onclick: () => { this.dialog.close(); this.pages.go(key); } }))));
    if (used.length) body.push(section("Sirve para fabricar", ...used.map(({ v: item, need }) => this.itemButton(item, `${itemInfo(item).n} (gasta ${fmt.format(need)})`))));
    return body;
  }

  // ---------------------------------------------------------------- buscador
  async openSearch() {
    if (this.list) return true;
    try {
      const data = await loadSheets();
      await localReady;
      const made = await this.op.madeItems();
      this.list = Object.entries(data.fichas).map(([v, [kind, level, hero, classes, , , , , , , drops]]) => {
        const { n, i, unsellable } = itemInfo(v);
        return { v: Number(v), n, i, key: plain(n), kind, level, hero: !!hero, classes, sold: !unsellable, dropped: !!drops, made: made.has(Number(v)) };
      }).sort((a, b) => byName.compare(a.n, b.n) || a.v - b.v);
    } catch (e) {
      this.page.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Objetos" })), el("div", { class: "danger-text", text: `${e.message} Sal de esta página y vuelve a entrar.` }));
      return true;
    }
    this.buildSearch();
    return true;
  }

  buildSearch() {
    const { st } = this;
    const change = (key, value) => { st[key] = value; st.shown = PAGE; this.renderSearch(); };
    const select = (label, options, key) => {
      const box = el("select", { "aria-label": label, onchange: () => change(key, key === "cls" ? Number(box.value) : box.value) });
      fillSelect(box, options, st[key]);
      return box;
    };
    const level = (label, key) => {
      const box = el("input", { type: "number", min: "0", max: "99", step: "1", "aria-label": label, oninput: () => change(key, Math.max(0, Math.trunc(Number(box.value)) || 0)) });
      return box;
    };
    const text = el("input", { type: "search", placeholder: "Nombre del objeto", "aria-label": "Nombre del objeto", oninput: () => change("text", text.value) });
    this.results = el("div", { class: "fo-results" });
    this.count = el("div", { class: "muted small", role: "status" });
    this.more = el("button", { type: "button", text: "Ver más", onclick: () => { st.shown += PAGE; this.renderSearch(); } });
    this.page.replaceChildren(
      el("div", { class: "av-head" }, el("b", { text: "Objetos" })),
      el("div", { class: "bn-bar" }, text,
        el("label", {}, "Categoría", select("Categoría", CATEGORIES, "category")),
        el("label", {}, "Clase", select("Clase que lo usa", [[-1, "Todas"], ...CLASSES.map((name, i) => [i, name])], "cls")),
        el("label", {}, "Nivel", level("Nivel mínimo", "from"), "a", level("Nivel máximo", "to")),
        el("label", {}, "Ordenar por", select("Ordenar por", SORTS, "sort")),
        el("button", { type: "button", text: "Limpiar filtros", onclick: () => this.clearSearch() })),
      el("div", { class: "bn-bar" }, CHECKS.map(([key, name, title]) => {
        const box = el("input", { type: "checkbox", onchange: () => change(key, box.checked) });
        return el("label", { class: "op-check", title }, box, name);
      })),
      this.count, this.results, el("div", { class: "row" }, this.more));
    this.renderSearch();
  }

  clearSearch() {
    this.st = newSearch();
    this.buildSearch();
  }

  found() {
    const { text, category, cls, from, to, sort } = this.st;
    const words = plain(text.trim()).split(/\s+/);
    const kinds = CATEGORIES.find(([id]) => id === category)[2];
    const checks = CHECKS.map(([key]) => key).filter((key) => this.st[key]);
    const list = this.list.filter((e) => words.every((w) => e.key.includes(w)) && (!kinds || kinds.includes(e.kind)) && (cls < 0 || !e.classes || e.classes & (1 << cls)) && (!from || e.level >= from) && (!to || (e.level && e.level <= to)) && checks.every((key) => e[key]));
    if (sort === "name") return list;
    // Los de héroe van por encima de los demás; los que no tienen nivel, al final.
    const order = (e) => e.level + (e.hero ? 100 : 0);
    return list.sort((a, b) => !a.level - !b.level || (sort === "up" ? order(a) - order(b) : order(b) - order(a)));
  }

  renderSearch() {
    const found = this.found();
    this.count.textContent = !found.length ? "Ningún objeto coincide con lo buscado." : `${fmt.format(found.length)} ${found.length === 1 ? "objeto" : "objetos"}. Pulsa uno para ver su ficha.`;
    this.results.replaceChildren(...found.slice(0, this.st.shown).map((e) => el("button", { type: "button", class: "fo-result", onclick: () => this.open(e.v) },
      iconEl(e.i), el("span", {}, el("b", { text: e.n }), el("span", { class: "muted small", text: [KINDS[e.kind], levelText(e), classText(e.classes)].filter(Boolean).join(" · ") })))));
    this.more.classList.toggle("hidden", found.length <= this.st.shown);
  }
}
