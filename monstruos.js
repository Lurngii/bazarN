// Monstruos: sus datos, su dibujo y la página para buscarlos. La página de cada uno está en monstruo.js.
// Los datos están en datos/monstruos.json y los dibujos en datos/monstruos/, que crea actualizar-datos.bat con los archivos del juego.
import { el, fillSelect, fmt, orName } from "./bazar.js";
import { ELEMENTS, KINDS, attackOf, defenceOf, dodgeOf, hpOf, mpOf, raceIcon, raceName, readMonster } from "./golpe.js";

const PAGE = 30;        // monstruos por página: 5 filas de 6
const CARD_PICTURE = 120; // lado máximo del dibujo en la lista
const DANO_FIELDS = 18; // los primeros datos de cada uno son los mismos que en dano.json
const SORTS = [["name", "Nombre"], ["up", "Nivel, menor primero"], ["down", "Nivel, mayor primero"]];
const byName = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

let loaded = null;
export async function loadMonsters() {
  if (loaded) return loaded;
  const r = await fetch("datos/monstruos.json");
  if (!r.ok) throw new Error("No puedo leer los datos de los monstruos.");
  const raw = await r.json();
  const list = raw.mobs.map((m) => readFull(m, raw.textos));
  loaded = { list, byId: new Map(list.map((m) => [m.id, m])), pictures: raw.dibujos, npcs: raw.npcs };
  return loaded;
}

function readFull(raw, texts) {
  const [dano, look, kind, weapon, range, min, max, aim, crit, critDmg, weaponPlus, xp, job, power, drops, more] = raw.slice(DANO_FIELDS);
  const [mp, dodge, temper, calls, sight, speed, respawn, marks, effects] = more;
  const mob = { ...readMonster(raw), dano, look, kind, weapon, range, min, max, aim, crit, critDmg, weaponPlus, power, mp, dodge, temper, calls, sight, speed, respawn: respawn / 10, marks,
    effects: effects.map(([when, text, percent]) => ({ when, text: texts[text], percent })),
    drops: drops.map(([item, chance, amount]) => ({ item, chance: chance / 1000, amount })).sort((a, b) => b.chance - a.chance) };
  mob.xp = Math.max(0, (mob.level < 19 ? 60 : 70) * mob.level + xp);
  mob.job = Math.max(0, 105 + job);
  return mob;
}

// El monstruo de la lista «Lo sueltan» de un objeto: el que se llama así, tiene ese nivel y suelta ese objeto.
export const findDropper = ({ list }, { name, level, hero }, item) => list.find((m) => m.name === name && m.level === level && m.hero === hero && m.drops.some((d) => d.item === item));

export const mobLevel = ({ level, hero }) => `Nivel ${level}${hero ? ` (+${hero})` : ""}`;

// El dibujo del juego, o null si no tiene. side: lado máximo; los más grandes se reducen.
export function pictureEl({ pictures }, mob, side = Infinity) {
  const spot = pictures[mob.look];
  if (!spot) return null;
  const [x, y, w, h, sheet] = spot;
  const zoom = Math.min(1, side / Math.max(w, h));
  return orName(el("div", { class: "mo-picture", role: "img", "aria-label": mob.name, style: `width:${w}px;height:${h}px;background-image:url(datos/monstruos/${sheet}.png);background-position:-${x}px -${y}px${zoom < 1 ? `;zoom:${zoom.toFixed(3)}` : ""}` }), `datos/monstruos/${sheet}.png`, mob.name);
}

// Cómo se comporta, según su dato en el juego; los que no se conocen no se enseñan.
const TEMPERS = { 0: "No agresivo", 1: "Agresivo", 4: "Agresivo con las mascotas", 23: "Agresivo con los demonios", 100: "Agresivo si no llevas el Amuleto" };
const MARKS = ["Inamovible", "No recibe efectos", "Muere de un golpe", "Lo que suelta va directo al inventario"];
const WHEN = ["Al atacar", "Al defender", "Al morir", "Al recibir el primer golpe"];
const longTime = (s) => [[Math.floor(s / 3600), "h"], [Math.floor(s / 60) % 60, "min"], [Math.round(s % 60 * 10) / 10, "s"]].filter(([n]) => n).map(([n, unit]) => `${fmt.format(n)} ${unit}`).join(" ") || "Al momento";

// Lo que dice su ficha, en columnas: [título, [[dato, valores, color del dato]]]. Un valor es un texto o, si lleva icono o nombre delante, [eso, texto].
export function monsterBlocks(mob) {
  const { min, max, aim, crit, critDmg } = attackOf(mob);
  const hp = hpOf(mob);
  const temper = mob.temper === 0 && mob.calls ? "Protege a los suyos" : TEMPERS[mob.temper];
  return [
    ["Estadísticas principales", [
      ["Nivel", [mobLevel(mob).replace("Nivel ", "")]],
      ["Tipo", [raceEl(mob) ? [raceEl(mob)] : raceName(mob), ...(mob.boss ? ["Jefe de mapa"] : [])]],
      ...(hp ? [["HP", [fmt.format(hp)], "hp"]] : []),
      ["MP", [fmt.format(mpOf(mob))], "mp"],
      ["Velocidad de movimiento", [fmt.format(mob.speed)]],
      ["Reaparición", [longTime(mob.respawn)]],
      ["Experiencia", [fmt.format(mob.xp)]],
      ["Experiencia de profesión", [fmt.format(mob.job)]],
    ]],
    ["Ataque", [
      [`Ataque (+${mob.weaponPlus})`, [`${fmt.format(min)} ~ ${fmt.format(max)}`, KINDS[mob.kind] || KINDS[0]]],
      [mob.kind === 2 ? "Concentración" : "Índice de acierto", [fmt.format(aim)]],
      ...(crit > 0 ? [["Probabilidad y daño crítico", [`${crit}% / ${critDmg}%`]]] : []),
      ["Elemento", [[elementEl(mob), `${mob.element ? mob.power : 0}%`]]],
      ...(temper ? [["Agresividad", [temper]]] : []),
      ["Rango de visión", [fmt.format(mob.sight)]],
      ["Rango de ataque", [fmt.format(mob.range)]],
    ]],
    ["Defensa", [
      [`Defensa (+${mob.plus})`, ["Cuerpo a cuerpo", "A distancia", "Mágica"].map((name, i) => [name, fmt.format(defenceOf(mob, i).total)])],
      ["Esquiva", [fmt.format(dodgeOf(mob))]],
      ["Resistencias", ELEMENTS.slice(1).map((name, i) => [badge(i + 1, name), `${mob.resist[i + 1]}%`]), "resist"],
    ]],
  ];
}

// Sus efectos especiales, para debajo de las columnas: [[cuándo, [frases]]].
export function monsterEffects(mob) {
  const groups = new Map();
  for (const { when, text, percent } of mob.effects) {
    const name = WHEN[when] || `Con menos del ${percent}% de vida`;
    groups.set(name, [...(groups.get(name) || []), text]);
  }
  const marks = MARKS.filter((_, i) => mob.marks & (1 << i));
  return [...groups, ...(marks.length ? [["Además", marks]] : [])];
}

// Los iconos del juego para los elementos y las razas: datos/razas.png los lleva en fila, primero los elementos.
const badge = (n, name, instead = name) => orName(el("span", { class: "mo-badge", role: "img", "aria-label": name, title: name, style: `background-position:-${n * 20}px 0` }), "datos/razas.png", instead);
const elementEl = (m) => badge(m.element, m.element ? `Elemento: ${ELEMENTS[m.element]}` : "Sin elemento", m.element ? ELEMENTS[m.element] : "Sin elemento");
const raceEl = (m) => (raceIcon(m) < 0 ? null : badge(ELEMENTS.length + raceIcon(m), raceName(m)));

// La tarjeta de un monstruo en una lista, que lleva a su página.
export function mobCard(data, m, pages) {
  const line = (text) => el("span", { class: "muted small", text });
  return el("button", { type: "button", class: "fo-result mo-card", onclick: () => pages.go(`monstruo-${m.id}`) },
    el("span", { class: "mo-frame" }, pictureEl(data, m, CARD_PICTURE) || el("span", { class: "muted small", text: "Sin dibujo" })),
    el("span", {}, el("b", { text: m.name }), line(mobLevel(m)),
      el("span", { class: "mo-badges" }, raceEl(m) || line(raceName(m)), elementEl(m)),
      m.drops.length ? line(`Suelta ${m.drops.length} ${m.drops.length === 1 ? "objeto" : "objetos"}`) : null));
}

// Las páginas que se ofrecen: la primera, la última y las de alrededor de la actual; 0 es un salto.
export function pageNumbers(page, pages) {
  const near = [1, page - 2, page - 1, page, page + 1, page + 2, pages].filter((n, i, all) => n >= 1 && n <= pages && all.indexOf(n) === i).sort((a, b) => a - b);
  return near.flatMap((n, i) => (i && n - near[i - 1] > 1 ? [n - near[i - 1] === 2 ? n - 1 : 0, n] : [n]));
}

// Los botones de página, en cada una de las barras dadas.
export function pagerButtons(pagers, page, pages, go) {
  for (const pager of pagers) {
    pager.classList.toggle("hidden", pages <= 1);
    pager.replaceChildren(
      el("button", { type: "button", text: "Anterior", disabled: page <= 1, onclick: () => go(page - 1) }),
      ...pageNumbers(page, pages).map((n) => (!n ? el("span", { class: "muted", text: "…" })
        : el("button", { type: "button", class: n === page ? "primary" : "", "aria-label": `Página ${n}`, "aria-current": n === page ? "page" : null, text: String(n), onclick: () => go(n) }))),
      el("button", { type: "button", text: "Siguiente", disabled: page >= pages, onclick: () => go(page + 1) }));
  }
}

const newSearch = () => ({ text: "", race: "", element: "", sort: "name", from: 0, to: 0, hero: false, page: 1 });

export class Monsters {
  constructor(pages, page) {
    this.pages = pages;
    this.page = page;
    this.st = newSearch();
    pages.add("monstruos", { box: page, open: () => this.open() });
  }

  async open() {
    if (this.list) return true;
    try {
      this.data = await loadMonsters();
      const { list } = this.data;
      // Los que se llaman igual y tienen el mismo nivel van seguidos: se distinguen por sus drops y sus datos.
      this.list = list.map((m) => ({ m, key: plain(m.name) })).sort((a, b) => byName.compare(a.m.name, b.m.name) || a.m.level - b.m.level || a.m.id - b.m.id);
    } catch (e) {
      this.page.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Monstruos" })), el("div", { class: "danger-text", text: `${e.message} Sal de esta página y vuelve a entrar.` }));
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
      return box;
    };
    const level = (label, key) => {
      const box = el("input", { type: "number", min: "0", max: "100", step: "1", "aria-label": label, oninput: () => change(key, Math.max(0, Math.trunc(Number(box.value)) || 0)) });
      return box;
    };
    const races = new Map(this.list.map(({ m }) => [`${m.race}.${m.type}`, m]));
    const named = [...races].filter(([, m]) => raceName(m) !== "Otro").sort((a, b) => byName.compare(raceName(a[1]), raceName(b[1])));
    const others = [...races].filter(([, m]) => raceName(m) === "Otro"); // no tienen ni nombre ni icono: van juntas
    const text = el("input", { type: "search", placeholder: "Nombre del monstruo", "aria-label": "Nombre del monstruo", oninput: () => change("text", text.value) });
    const hero = el("input", { type: "checkbox", onchange: () => change("hero", hero.checked) });
    this.results = el("div", { class: "fo-results mo-grid mo-six" });
    this.count = el("div", { class: "muted small", role: "status" });
    this.pagers = [0, 1].map(() => el("div", { class: "row bz-pager mo-pager", role: "group", "aria-label": "Páginas" }));
    this.page.replaceChildren(
      el("div", { class: "av-head" }, el("b", { text: "Monstruos" })),
      el("div", { class: "bn-bar" }, text,
        this.racePick([["", "Todas"], ...named.map(([id, m]) => [id, raceName(m), m]), ...(others.length ? [["otro", "Otro"]] : [])], (id) => change("race", id)),
        el("label", {}, "Elemento", select("Elemento", [["", "Todos"], ...ELEMENTS.map((name, i) => [String(i), name])], "element")),
        el("label", {}, "Nivel", level("Nivel mínimo", "from"), "a", level("Nivel máximo", "to")),
        el("label", { class: "op-check", title: "Solo los que tienen nivel de héroe" }, hero, "De héroe"),
        el("label", {}, "Ordenar por", select("Ordenar por", SORTS, "sort")),
        el("button", { type: "button", text: "Limpiar filtros", onclick: () => { this.st = newSearch(); this.build(); } })),
      this.count, this.pagers[0], this.results, this.pagers[1]);
    this.render();
  }

  // El filtro por raza: un desplegable propio, porque los del navegador no llevan iconos. options: [valor, nombre, un monstruo de esa raza].
  racePick(options, choose) {
    const face = ([, name, m]) => [m ? raceEl(m) : null, el("span", { text: name })];
    const current = el("summary", { "aria-label": "Raza" }, face(options[0]));
    const list = el("div", { class: "mo-pick-list", role: "group", "aria-label": "Razas", tabindex: "-1" });
    const box = el("details", { class: "mo-pick", onfocusout: (e) => { if (!box.contains(e.relatedTarget)) box.open = false; },
      onkeydown: (e) => { if (e.key === "Escape" && box.open) { box.open = false; current.focus(); } } }, current, list);
    const buttons = options.map((option) => el("button", { type: "button", onclick: () => { pick(option); box.open = false; current.focus(); choose(option[0]); } }, face(option)));
    const pick = (option) => {
      current.replaceChildren(...face(option).filter(Boolean));
      current.setAttribute("aria-label", `Raza: ${option[1]}`);
      buttons.forEach((button, i) => { button.classList.toggle("on", options[i] === option); button.setAttribute("aria-pressed", String(options[i] === option)); });
    };
    list.append(...buttons);
    pick(options[0]);
    return el("div", { class: "mo-pick-field" }, "Raza", box);
  }

  found() {
    const { text, race, element, from, to, hero, sort } = this.st;
    const words = plain(text.trim()).split(/\s+/);
    const list = this.list.filter(({ m, key }) => words.every((w) => key.includes(w)) && (!race || (race === "otro" ? raceName(m) === "Otro" : race === `${m.race}.${m.type}`)) && (element === "" || m.element === Number(element)) && (!from || m.level >= from) && (!to || m.level <= to) && (!hero || m.hero));
    if (sort === "name") return list;
    const order = ({ m }) => m.level * 1000 + m.hero;
    return list.sort((a, b) => (sort === "up" ? order(a) - order(b) : order(b) - order(a)));
  }

  goPage(page) {
    this.st.page = page;
    this.render();
    this.count.scrollIntoView({ block: "start" });
  }

  render() {
    const { st } = this;
    const found = this.found();
    const pages = Math.max(1, Math.ceil(found.length / PAGE));
    const start = (st.page - 1) * PAGE;
    this.count.textContent = !found.length ? "Ningún monstruo coincide con lo buscado."
      : `${fmt.format(found.length)} ${found.length === 1 ? "monstruo" : "monstruos"}${pages > 1 ? `, del ${fmt.format(start + 1)} al ${fmt.format(Math.min(found.length, start + PAGE))}` : ""}. Pulsa uno para ver su ficha.`;
    this.results.replaceChildren(...found.slice(start, start + PAGE).map(({ m }) => mobCard(this.data, m, this.pages)));
    pagerButtons(this.pagers, st.page, pages, (page) => this.goPage(page));
  }

}
