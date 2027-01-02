// Página del simulador de daño contra monstruos. Las cuentas están en golpe.js y la lectura de capturas, en captura.js.
import { el, fmt, fillSelect, iconEl, itemInfo, loadItems, matchNames, suggestField } from "./bazar.js";
import { STATS, cleanStore, effective, heads, pane, perfectionValue } from "./puntos.js";
import { BOOSTS, CLASSES, ELEMENTS, FAIRY_OPTIONS, FAMILY, KINDS, OPTIONS, OWN_OPTIONS, PASSIVES, PLACES, RUNE_OPTIONS, SHELL_OPTIONS, bonusText, chanceText, defenceOf, extrasOf, fighter, hpOf, outcomes, pieceBonus, raceName, readMonster, readPiece, readSkill, setsOf } from "./golpe.js";
import { CAN_READ, findPiece, readShot } from "./captura.js";
import { readWindow } from "./ventana.js";
import { readConfig, writeConfig } from "./compartir.js";

const KEY = "gv.dano";
const POINTS_KEY = "gv.puntos";
const COLUMNS = ["Arma principal", "Arma secundaria", "Hada"];
const [MAIN, SECOND, FAIRY] = COLUMNS.keys();
// Huecos del equipo, colocados como en la ventana del juego: tres por fila. El número es el que les da el juego.
const SP_SLOT = 12;
const SLOTS = [[9, "Máscara"], [2, "Sombrero"], [10, "Hada"], [0, "Arma principal"], [SP_SLOT, "Especialista"], [5, "Arma secundaria"], [3, "Guantes"], [1, "Armadura"], [4, "Zapatos"],
  [7, "Anillo"], [6, "Collar"], [8, "Brazalete"], [16, "Alas"], [17, "Minimascota"], [11, "Amuleto"], [15, "Aspecto de arma"], [14, "Gorro de disfraz"], [13, "Disfraz"]];
const TITLE = 18; // el título va aparte, en un buscador
const SLOT_COUNT = 19;
const SL_COLUMNS = [...COLUMNS, "Runas de la armadura"]; // de dónde vienen los puntos de SP escritos
const ARMOUR = SL_COLUMNS.length - 1;
const COLUMN_OF = { 0: MAIN, 5: SECOND, 10: FAIRY }; // los huecos que además llevan cosas que se escriben a mano
const SLOT_OF = [0, 5, 10];
const MAX_PIECES = 80; // las que se enseñan de una vez en la lista
const BASE = [["min", "Daño mínimo", 99999], ["max", "Daño máximo", 99999], ["plus", "Mejora (+)", 15], ["crit", "Probabilidad de crítico del arma (%)", 100], ["critDmg", "Daño crítico del arma (%)", 9999]];
const SP_FIELDS = [["attack", "Ataque", 120], ["element", "Elemento", 120], ["hp", "HP/MP", 120], ["perfAttack", "Perfección de ataque", 200], ["perfElement", "Perfección de elemento", 200]];
// Puntos de SL que da cada pieza: de las conchas de las dos armas vale la mayor; los demás se suman.
const SL_FIELDS = [...STATS.map((s, i) => [`shell${i}`, `SL de la concha: ${s.name}`]), ["shellAll", "SL de la concha: todas"], ...STATS.map((s, i) => [`own${i}`, `Puntos de SP: ${s.name}`]), ["ownAll", "Puntos de SP: todos"]];
const NO_CARD = -1;
const CLASS_SLOTS = [0, 5, 1]; // las armas y la armadura también dicen la clase
const EFFECTS = [["attack", "Aumenta el ataque"], ["damage", "Aumenta el daño"], ["defence", "Ignora la defensa"], ["fairy", "Aumenta el elemento del hada"]];
const DEFAULT_MOB = 1540; // Musgólem Poluto, nivel 100 (+90)
const MAX_EFFECTS = 5;
const MAX_FOUND = 40;
const MAX_RESULTS = 24; // filas de la tabla de resultados
const MAX_VALUE = 99999;

const clamp = (v, min, max) => Math.min(max, Math.max(min, Math.trunc(Number(v)) || 0));
const plain = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const pct = (p) => `${(p * 100).toLocaleString("es-ES", { maximumFractionDigits: p < 0.01 ? 3 : 1 })} %`;
const round = (n) => fmt.format(Math.round(n));
const cardName = (name) => name.replace(/^Tarjeta del? (?:especialista )?(?:del? )?/, "").replace(/ \((?:Time-space|evento)\)$/, "").replace(/^./, (c) => c.toUpperCase());

// Las conchas solo van en las armas: en las demás piezas, esas opciones se pasan a su equivalente propia.
const AS_OWN = { attack: "ownAttack", attackPct: "allPct", crit: "ownCrit", critDmg: "ownCritDmg", el1: "ownEl1", el2: "ownEl2", el3: "ownEl3", el4: "ownEl4", elAll: "ownElAll" };
function ownOnly(options = {}) {
  const own = Object.fromEntries(OWN_OPTIONS.map(({ id }) => [id, options[id] || 0]));
  for (const [id, to] of Object.entries(AS_OWN)) own[to] += options[id] || 0;
  return own;
}

const only = (list, options) => Object.fromEntries(list.map(({ id }) => [id, options?.[id] || 0]));

// La versión anterior guardaba los efectos propios de las armas elegidas; ahora salen de la pieza.
function fromArms(s) {
  if (s.worn || !s.arms) return s;
  const arms = [0, 1].map((i) => clamp(s.arms[i], 0, 1e6));
  return { ...s, worn: { 0: arms[0], 5: arms[1] }, options: s.options?.map((o, i) => (arms[i] ? only(SHELL_OPTIONS, o) : o)), chances: s.chances?.filter((c) => !arms[c?.from]) };
}

// De cada grupo de pasivas o de efectos de familia, qué opción se tiene, empezando en 1; 0, ninguna.
const chosen = (groups, from) => Object.fromEntries(groups.map(([group, , list]) => [group, clamp(from?.[group], 0, list.length)]));

// Lo guardado puede estar a medias o ser de otra versión: cada número se ajusta a sus límites.
export function cleanDamage(saved) {
  const s = fromArms(saved || {});
  const { options } = s;
  const sl = s.sl?.length > SL_COLUMNS.length ? [...s.sl.slice(0, FAIRY + 1), s.sl.at(-1)] : s.sl; // antes había una columna más, la de otros bonos
  const set = (from) => Object.fromEntries(OPTIONS.map(({ id }) => [id, clamp(from?.[id], 0, MAX_VALUE)]));
  return {
    cls: clamp(s.cls ?? 1, 0, CLASSES.length - 1), level: clamp(s.level ?? 99, 1, 99), morale: clamp(s.morale, 0, 999), distance: clamp(s.distance ?? 3, 0, 20),
    card: clamp(s.card, 0, 1e6), skill: clamp(s.skill, 0, 1e6), mob: s.mob !== -1 && (s.mob || s.hp) ? clamp(s.mob, 0, 1e6) : -1, hp: clamp(s.hp, 0, 2e9),
    fairy: { element: clamp(s.fairy?.element, 0, 4), percent: clamp(s.fairy?.percent, 0, 999), worn: !!s.fairy?.worn },
    // Lo leído de las dos páginas de la tarjeta (pointsCard y totalsCard dicen de qué SP es cada una) y los SL de cada pieza.
    sheet: { points: [0, 1, 2, 3].map((i) => clamp(s.sheet?.points?.[i], 0, 120)), defence: clamp(s.sheet?.defence, 0, 999), perfDefence: clamp(s.sheet?.perfDefence, 0, 200), pointsCard: clamp(s.sheet?.pointsCard ?? NO_CARD, NO_CARD, 1e6), totalsCard: clamp(s.sheet?.totalsCard ?? NO_CARD, NO_CARD, 1e6) },
    sl: SL_COLUMNS.map((_, i) => Object.fromEntries(SL_FIELDS.map(([id]) => [id, clamp(sl?.[i]?.[id], 0, 999)]))),
    // sp.worn y fairy.worn: lo escrito ya lleva los bonos del equipo.
    sp: { ...Object.fromEntries(SP_FIELDS.map(([id, , max]) => [id, clamp(s.sp?.[id], 0, max)])), worn: s.sp ? s.sp.worn !== false : false },
    weapons: [0, 1].map((i) => Object.fromEntries(BASE.map(([id, , max]) => [id, clamp(s.weapons?.[i]?.[id], 0, max)]))),
    options: COLUMNS.map((_, i) => set(i <= SECOND ? options?.[i] : only(FAIRY_OPTIONS, ownOnly(set(options?.[i]))))),
    runes: set(only(RUNE_OPTIONS, s.runes)),
    worn: Array.from({ length: SLOT_COUNT }, (_, i) => clamp(s.worn?.[i], 0, 1e6)), // qué pieza hay en cada hueco; 0, ninguna
    title: { worn: !!s.title?.worn }, // worn: los puntos de SP y de hada del título ya están en los números escritos
    boosts: Object.fromEntries(BOOSTS.map(({ id }) => [id, { worn: !!s.boosts?.[id]?.worn }])), // órdenes y medalla activas
    passive: chosen(PASSIVES, s.passive), family: chosen(FAMILY, s.family),
    place: PLACES.some(([id]) => id === s.place) ? s.place : "",
    chances: (Array.isArray(s.chances) ? s.chances : []).slice(0, MAX_EFFECTS).map((c) => ({ kind: EFFECTS.some(([id]) => id === c?.kind) ? c.kind : "damage", chance: clamp(c?.chance, 0, 100), percent: clamp(c?.percent, 0, 999), from: c?.from > FAIRY ? -1 : clamp(c?.from ?? -1, -1, FAIRY) })),
  };
}

// Deja en lo leído de una captura solo lo que no da la propia pieza: eso ya sale de los datos del juego, sin cortes ni errores.
export function usePiece(gear, piece) {
  const column = COLUMN_OF[piece.slot];
  gear.options = column === undefined ? {} : Object.fromEntries((column === FAIRY ? FAIRY_OPTIONS : SHELL_OPTIONS).filter(({ id }) => id in gear.options).map(({ id }) => [id, gear.options[id]]));
  gear.chances = [];
  // Los puntos de SP que no son de la concha vienen de las runas, si las hay, o de la pieza.
  if (piece.slot !== 1 && !Object.keys(gear.runes).length) gear.sl = Object.fromEntries(Object.entries(gear.sl).filter(([id]) => id.startsWith("shell")));
  gear.piece = piece;
  // Sin el daño de la captura, vale el de la lista, que es el del arma sin rareza.
  if (gear.weapon && !gear.weapon.max) for (const key of ["min", "max", "crit", "critDmg"]) gear.weapon[key] = piece[key];
}

// La única clase que puede llevar una pieza o una tarjeta; -1 si son varias.
const ownClass = ({ classes }) => CLASSES.findIndex((_, i) => classes === 1 << i);

// Pone una pieza de la lista en su hueco. Lo escrito a mano (conchas, runas, opciones del hada) se queda.
export function wear(st, piece) {
  st.worn[piece.slot] = piece.id;
  const column = COLUMN_OF[piece.slot];
  if (column === undefined) return;
  st.options[column] = { ...st.options[column], ...only(OWN_OPTIONS), ...(column === FAIRY ? only(FAIRY_OPTIONS, st.options[column]) : {}) };
  st.chances = st.chances.filter((c) => c.from !== column);
  if (column === FAIRY) st.fairy = { element: piece.element, percent: piece.percent, worn: false };
  else Object.assign(st.weapons[column], { min: piece.min, max: piece.max, crit: piece.crit, critDmg: piece.critDmg });
}

// Pone en el equipo lo leído de una captura. Sustituye lo que hubiera en esa pieza.
export function applyGear(st, gear, column) {
  if (gear.piece) wear(st, gear.piece);
  else st.worn[SLOT_OF[column]] = 0;
  const options = st.options[column];
  const read = column <= SECOND ? gear.options : only(FAIRY_OPTIONS, ownOnly(gear.options));
  for (const { id } of OPTIONS) options[id] = read[id] || 0;
  if (Object.keys(gear.runes || {}).length) for (const { id } of RUNE_OPTIONS) st.runes[id] = gear.runes[id] || 0;
  if (gear.weapon && column <= SECOND) st.weapons[column] = { ...gear.weapon };
  for (const [id] of SL_FIELDS) st.sl[column][id] = gear.sl?.[id] || 0;
  // La ficha del hada que llevas puesta ya enseña el % con los bonos del resto del equipo.
  if (gear.fairy) st.fairy = { ...gear.fairy, worn: true };
  st.chances = st.chances.filter((c) => c.from !== column);
  for (const c of gear.chances) {
    if (st.chances.length < MAX_EFFECTS && !st.chances.some((x) => x.kind === c.kind && x.chance === c.chance && x.percent === c.percent)) st.chances.push({ ...c, from: column });
  }
}

// Dónde va cada captura al ponerlas todas de una vez; null, en ningún sitio; «piece», en el hueco de su pieza. Las armas reconocidas van a su mano; si no se reconocen, la que lleva runas es la principal y, si tampoco, la primera.
export function placesFor(gears) {
  const weapons = gears.filter((g) => g.weapon);
  const second = weapons.find((g) => g.piece?.slot === 5) || weapons.find((g) => !g.main && !g.piece && weapons.some((x) => x !== g && (x.main || x.piece))) || (weapons.some((g) => g.main || g.piece) ? undefined : weapons[1]);
  const main = weapons.find((g) => g !== second && g.piece?.slot !== 5);
  return gears.map((g) => (g.card ? (g.card.sp ? "sp" : "points") : g === main ? MAIN : g === second ? SECOND : g.weapon ? null : g.fairy ? FAIRY : g.piece ? "piece" : null));
}

// Los bonos automáticos: los de cada pieza puesta, los del título, los de los conjuntos completos y los de las órdenes y la medalla.
export function gearOf(st, pieces) {
  const worn = {};
  for (const piece of pieces) if (piece.id === st.worn[piece.slot]) worn[piece.slot] = piece;
  const bonus = ([slot, label]) => ({ slot, label, name: worn[slot].name, ...pieceBonus(worn[slot]) });
  return [...SLOTS.filter(([slot]) => worn[slot]).map(bonus), ...(worn[TITLE] ? [{ ...bonus([TITLE, "Título"]), included: st.title.worn }] : []), ...setsOf(worn), ...BOOSTS.filter(({ id }) => st.boosts[id].worn),
    ...extrasOf(PASSIVES, st.passive, "Pasiva"), ...extrasOf(FAMILY, st.family, "Familia")];
}

// Los puntos de SP que da cada cosa: [{ name, values: [ataque, defensa, elemento, HP/MP] }].
export function spSources(st, gear) {
  // De las conchas solo cuenta la del arma que más da.
  const shell = (id, column) => { const all = st.sl.map((x) => x[id]); return all.indexOf(Math.max(...all)) === column ? all[column] : 0; };
  const written = SL_COLUMNS.map((name, c) => ({ name, values: STATS.map((_, i) => shell(`shell${i}`, c) + shell("shellAll", c) + st.sl[c][`own${i}`] + st.sl[c].ownAll) }));
  return [...written, ...gear.map((g) => ({ name: g.name, values: g.sp }))].filter((p) => p.values.some(Boolean));
}

// Los puntos con los que se calcula: los escritos y, si no los llevan ya, los bonos del equipo. El título tiene su propia casilla.
export function spTotals(st, gear) {
  const missing = gear.filter((g) => !g.included);
  const sources = st.sp.worn ? missing.filter((g) => g.included === false).map((g) => ({ values: g.sp })) : spSources(st, missing);
  const plus = (i) => sources.reduce((sum, p) => sum + p.values[i], 0);
  return { ...st.sp, attack: st.sp.attack + plus(0), element: st.sp.element + plus(2), hp: st.sp.hp + plus(3) };
}

// De dónde salen los puntos de la SP: los repartidos, lo que da cada pieza, lo que falta por explicar y el total. null si no se han leído las dos páginas de la misma tarjeta.
export function pointsBreakdown(st, gear = []) {
  const { sheet } = st;
  if (sheet.pointsCard === NO_CARD || sheet.pointsCard !== sheet.totalsCard || (sheet.totalsCard && sheet.totalsCard !== st.card)) return null;
  const totals = [st.sp.attack, sheet.defence, st.sp.element, st.sp.hp];
  const bonus = totals.map((t, i) => t - sheet.points[i]);
  const pieces = spSources(st, gear.filter((g) => g.included !== false));
  return { points: sheet.points, totals, bonus, pieces, rest: bonus.map((b, i) => b - pieces.reduce((sum, p) => sum + p.values[i], 0)) };
}

export class Damage {
  constructor(page) {
    this.page = page;
    this.data = null;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* estropeado: se empieza de cero */ }
    this.st = cleanDamage(saved);
  }

  // Prepara la página. La primera vez carga los monstruos y habilidades.
  async open() {
    if (this.data) return true;
    try {
      await loadItems([]); // los iconos salen de los datos de la app
      // Los objetos que conoce NosApki, para compartir la configuración. Si no se cargan, se usan los números del juego.
      this.known = await fetch("datos/nosapki.json").then((x) => (x.ok ? x.json() : null)).catch(() => null);
      const r = await fetch("datos/dano.json");
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      this.load(await r.json());
    } catch (e) {
      console.warn("No puedo cargar los datos de daño:", e);
      this.page.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Daño PvE" })), el("div", { class: "danger-text", text: "No he podido cargar los monstruos y las habilidades. Sal de esta página y vuelve a entrar." }));
    }
    return true;
  }

  load(raw) {
    this.data = {
      monsters: raw.monsters.map(readMonster).map((m) => ({ ...m, search: plain(m.name) })),
      skills: raw.skills.map(readSkill),
      cards: raw.cards.map(([id, name, owner, classes]) => ({ id, name: cardName(name), owner, classes })),
      pieces: (raw.gear || []).map(readPiece),
    };
    this.start();
  }

  // Monta la página con lo que haya en st.
  start() {
    if (!this.mob) { // -1: aún no se ha elegido ninguno (el 0 es un monstruo)
      this.st.mob = DEFAULT_MOB;
      this.st.hp = this.mob ? hpOf(this.mob) : 0;
    }
    this.dropForeign();
    this.slot = 0; // el hueco que se está mirando
    this.picking = !this.st.worn[0];
    this.build();
  }

  get mob() { return this.data.monsters.find((m) => m.id === this.st.mob); }
  get card() { return this.data.cards.find((c) => c.id === this.st.card); }
  get skill() { return this.data.skills.find((s) => s.id === this.st.skill); }

  pieceAt(slot) { return this.data.pieces.find((p) => p.slot === slot && p.id === this.st.worn[slot]); }

  build() {
    this.syncs = [];
    this.classSelect = this.select("Clase", CLASSES.map((name, i) => [i, name]), () => this.st.cls, (v) => { this.st.cls = v; this.dropForeign(); this.fillSkills(); this.openSlot(this.slot); });
    this.skillSelect = this.select("Habilidad", [], () => this.st.skill, (v) => { this.st.skill = v; });
    const place = el("select", { "aria-label": "Dónde pegas", onchange: () => { this.st.place = place.value; this.render(); } });
    fillSelect(place, PLACES, this.st.place);
    this.skillInfo = el("div", { class: "small muted" });
    this.note = el("div", { class: "small op-warn", role: "status" });

    const field = (label, input) => el("label", { class: "dm-field" }, el("span", { text: label }), input);
    const me = pane("Personaje",
      el("div", { class: "dm-fields" }, field("Clase", this.classSelect), field("Nivel", this.number(() => this.st, "level", 99, "Nivel", 1)),
        field("Moral", this.number(() => this.st, "morale", 999, "Moral")), field("Distancia (casillas)", this.number(() => this.st, "distance", 20, "Distancia")), field("Dónde pegas", place)),
      el("div", { class: "dm-fields" }, field("Habilidad", this.skillSelect)), this.skillInfo).box;

    this.slotGrid = el("div", { class: "dm-slots" });
    this.detail = el("div", { class: "dm-detail" });
    // Avisos que cambian con el cálculo; se enseñan dentro del hueco de la SP y del hada.
    this.bonusBody = el("tbody");
    this.bonusTable = el("div", { class: "sl-scroll" }, el("table", { class: "sl-table" }, el("thead", {}, heads("Puntos de la SP", ...STATS.map((s) => s.name))), this.bonusBody));
    this.bonusNote = el("div", { class: "small muted" });
    this.perfectionInfo = el("div");
    this.spInfo = el("div", { class: "dm-info" }, this.perfectionInfo, this.bonusTable, this.bonusNote);
    this.fairyInfo = el("div", { class: "small muted" });
    this.autoList = el("div", { class: "dm-auto" });
    this.titleInfo = el("div", { class: "dm-bonus" });
    const title = el("div", { class: "dm-title" }, el("div", { class: "dm-field" }, el("span", { text: "Título equipado" }), this.titleField()),
      this.check("Sus SL y su hada ya están en mis números", "Márcalo si has copiado los puntos de la SP y el % del hada con el título puesto: así no se suman otra vez. El daño del título se aplica siempre.", () => this.st.title), this.titleInfo);
    const boosts = el("div", { class: "dm-boosts" }, el("b", { text: "Órdenes y medalla" }), BOOSTS.map((boost) => el("div", { class: "dm-boost" }, iconEl(itemInfo(boost.id).i),
      el("div", {}, this.check(boost.name, "Márcalo si lo tienes activo.", () => this.st.boosts[boost.id]), el("div", { class: boost.about ? "small muted" : "small dm-orange", text: boost.about || bonusText(boost).join(" · ") })))));
    const equipment = pane("Equipo", el("div", { class: "dm-equipment" }, this.slotGrid, this.detail), title, boosts,
      el("div", { class: "row" }, el("button", { type: "button", text: "Vaciar el equipo", onclick: () => this.clearGear() }))).box;
    const auto = pane("Bonos que se aplican", this.autoList).box;
    const passives = this.extras("Habilidades pasivas", PASSIVES, () => this.st.passive);
    const family = this.extras("Efectos de familia", FAMILY, () => this.st.family);

    this.effectRows = el("div", { class: "dm-effects" });
    this.addEffect = el("button", { type: "button", text: "Añadir efecto", onclick: () => { this.st.chances.push({ kind: "damage", chance: 10, percent: 10 }); this.fillEffects(); this.render(); } });
    const effects = pane("Efectos con probabilidad",
      el("div", { class: "small muted", text: "Los que solo saltan a veces, como «Tiene una probabilidad del 10 % de aumentar el poder de ataque en un 20 %». Entran en el daño medio." }),
      this.effectRows, el("div", { class: "row" }, this.addEffect)).box;

    this.search = el("input", { type: "search", placeholder: "Nombre o nivel del monstruo…", "aria-label": "Buscar monstruo", oninput: () => this.fillFound() });
    this.found = el("div", { class: "dm-found" });
    this.mobInfo = el("div", { class: "dm-mob" });
    const target = pane("Monstruo", this.search, this.found, this.mobInfo,
      field("HP (se pueden cambiar)", this.number(() => this.st, "hp", 2e9, "HP del monstruo"))).box;

    this.result = el("div", { class: "dm-result", role: "status" });
    this.outcomeBody = el("tbody");
    this.outcomeBox = el("div", { class: "sl-scroll" }, el("table", { class: "sl-table" }, el("thead", {}, heads("Resultado", "Probabilidad", "Daño", "Media")), this.outcomeBody));
    const result = pane("Daño por golpe", this.result, this.note, this.outcomeBox,
      el("div", { class: "small muted", text: "No cuenta los golpes que fallan ni los efectos negativos del monstruo. Cálculo aproximado: la fórmula no es oficial." })).box;

    this.undoButton = el("button", { type: "button", class: "ghost hidden", text: "Deshacer", onclick: () => this.undoClear() });
    this.page.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Daño PvE" }), el("button", { type: "button", title: "Vacía el personaje, el equipo, la SP, los bonos, las capturas y el monstruo", text: "Limpiar todo", onclick: () => this.clearAll() }),
        el("button", { type: "button", title: "Guardar o pasar la configuración como texto", text: "Importar o exportar", onclick: () => this.toggleShare() }), this.undoButton), this.buildShare(),
      el("div", { class: "dm-layout" }, el("div", { class: "dm-column" }, me, equipment, this.buildCaptures(), passives, family, auto), el("div", { class: "dm-column dm-side" }, target, result, effects)));
    this.fixedSyncs = this.syncs.length; // los que siguen son de los campos del hueco abierto
    this.fillSkills();
    this.openSlot(this.slot, this.picking);
    this.fillEffects();
    this.fillFound();
  }

  // ---------------------------------------------------------------- campos
  number(owner, key, max, label, min = 0) {
    const box = el("input", { type: "number", min: String(min), max: String(max), step: "1", "aria-label": label, oninput: () => { owner()[key] = clamp(box.value, min, max); this.render(); } });
    const sync = () => { if (Number(box.value) !== owner()[key] || box.value === "") box.value = String(owner()[key]); };
    box.addEventListener("change", sync);
    this.syncs.push(sync);
    sync();
    return box;
  }

  // Una casilla; tip: la explicación al pasar por encima.
  check(text, tip, owner) {
    const box = el("input", { type: "checkbox", "aria-label": text, onchange: () => { owner().worn = box.checked; this.render(); } });
    const sync = () => { box.checked = owner().worn; };
    this.syncs.push(sync);
    sync();
    return el("label", { class: "check", title: tip }, box, text);
  }

  // Un campo por opción: list son de OPTIONS.
  fields(title, list, owner) {
    return this.grid(list.map(({ id, name, unit }) => [id, name + (unit ? ` (${unit})` : ""), MAX_VALUE]), title, owner);
  }

  // rows: [clave, texto, máximo].
  grid(rows, title, owner) {
    return el("div", { class: "dm-options" }, rows.map(([id, label, max]) => el("label", { class: "dm-field" }, el("span", { text: label }), this.number(owner, id, max, `${title}: ${label}`))));
  }

  select(label, options, get, set) {
    const box = el("select", { "aria-label": label, onchange: () => { set(Number(box.value)); this.render(); } });
    if (options.length) fillSelect(box, options, get());
    this.syncs.push(() => { box.value = String(get()); });
    return box;
  }

  // Un desplegable por grupo, con lo que da cada opción.
  extras(title, groups, owner) {
    const count = el("summary");
    this.syncs.push(() => { const n = Object.values(owner()).filter(Boolean).length; count.textContent = n ? `${n} ${n === 1 ? "elegido" : "elegidos"}` : "Ninguno elegido"; });
    const choices = ([group, name, list, icon]) => {
      const text = ([, level, options]) => [level, bonusText({ options, chances: [], sp: [0, 0, 0, 0] }).join(" · ") || "solo defensa"].filter(Boolean).join(": ");
      const field = el("label", { class: "dm-field" }, el("span", { text: name }),
        this.select(name, [[0, "No"], ...list.map((option, i) => [i + 1, text(option)])], () => owner()[group], (v) => { owner()[group] = v; count.sync(); }));
      return icon ? el("div", { class: "dm-boost" }, iconEl(icon), field) : field;
    };
    count.sync = this.syncs.at(-1);
    count.sync();
    return pane(title, el("details", {}, count, el("div", { class: "dm-options dm-extras" }, groups.map(choices)))).box;
  }

  refill() {
    for (const sync of this.syncs) sync();
    this.fillEffects();
    this.render();
  }

  // ---------------------------------------------------------------- equipo
  // Las especialistas de la clase, por número; aparte, las que no son de ninguna (pijama, pirata, pescador…).
  cardsOf(cls) {
    const cards = this.data.cards.filter((c) => c.classes & (1 << cls) && this.data.skills.some((s) => s.owner === c.owner));
    const unique = cards.filter((c, i) => cards.findIndex((x) => x.owner === c.owner) === i).sort((a, b) => a.owner - b.owner); // SP 1, SP 2…
    const own = unique.filter((c) => c.classes === 1 << cls);
    return [own, unique.filter((c) => !own.includes(c))];
  }

  // El nombre del título, con sugerencias. Solo cambia al elegir uno o al borrar el texto; lo que se quede a medias vuelve al que había.
  titleField() {
    const titles = this.data.pieces.filter((p) => p.slot === TITLE).map((p) => ({ id: p.id, n: p.name, key: plain(p.name), bonus: bonusText(pieceBonus(p)).join(" · ") }));
    const input = this.titleInput = el("input", { type: "search", placeholder: "Ej.: Ascendente", autocomplete: "off" });
    const sync = () => { input.value = this.pieceAt(TITLE)?.name || ""; };
    const wearTitle = (id) => {
      // Si los números escritos ya llevan el equipo, lo normal es que lleven también el título.
      if (!this.st.worn[TITLE]) this.st.title.worn = this.st.sp.worn || this.st.fairy.worn;
      this.st.worn[TITLE] = id;
      this.refill();
    };
    const { box, open, close } = suggestField(input, {
      id: "dmTitles", label: "Título equipado", listLabel: "Títulos que coinciden",
      find: (text) => matchNames(titles, text),
      row: (t) => [iconEl(itemInfo(t.id).i), el("span", { class: "dm-piece-text" }, el("span", { text: t.n }), el("span", { class: t.bonus ? "small dm-orange" : "small muted", text: t.bonus || "Sin efecto en el daño a monstruos" }))],
      choose: (t) => wearTitle(t.id),
    });
    input.addEventListener("input", () => { if (input.value.trim()) open(); else { close(); wearTitle(0); } });
    input.addEventListener("blur", () => {
      close();
      const typed = titles.find((t) => t.key === plain(input.value.trim())); // escrito entero, sin elegirlo de la lista
      if (typed && typed.id !== this.st.worn[TITLE] && typed.key !== plain(this.pieceAt(TITLE)?.name || "")) wearTitle(typed.id); else sync();
    });
    this.syncs.push(sync);
    sync();
    return box;
  }

  // Los bonos del título y si su casilla cambia algo.
  renderTitle(gear) {
    const title = gear.find((g) => g.slot === TITLE);
    const lines = title ? bonusText(title) : [];
    const counted = title && (title.options.fairy || title.sp.some(Boolean));
    this.titleInfo.replaceChildren(...lines.map((text) => el("div", { text })),
      ...(!title || counted ? [] : [el("div", { class: "muted", text: lines.length ? "Este título no da SL ni hada: la casilla no cambia nada." : "Este título no afecta al daño a monstruos." })]));
  }

  // Lo que se puede poner en un hueco, en grupos: [título, piezas].
  choices(slot) {
    if (slot === SP_SLOT) { const [own, none] = this.cardsOf(this.st.cls); return [[CLASSES[this.st.cls], own], ["Sin clase", none], ...(this.armed() ? [] : CLASSES.map((name, i) => [name, this.cardsOf(i)[0]]).filter((_, i) => i !== this.st.cls))].filter(([, list]) => list.length); }
    const pieces = this.data.pieces.filter((p) => p.slot === slot && p.classes & (1 << this.st.cls));
    const sorted = (list) => list.sort((a, b) => b.level - a.level || b.effects.length - a.effects.length || a.name.localeCompare(b.name, "es"));
    return slot < 10 ? [["De héroe", sorted(pieces.filter((p) => p.hero))], ["Normales", sorted(pieces.filter((p) => !p.hero))]] : [["", sorted(pieces)]];
  }

  // La clase sale de las armas y la armadura; si no la aclaran, de la especialista. Si es una de las comunes o no hay, sigue la que había.
  // Devuelve si la clase que queda puede llevar la pieza.
  followClass(piece) {
    const { st } = this;
    const own = ownClass(piece);
    const decides = piece.slot === undefined ? !this.armed() : CLASS_SLOTS.includes(piece.slot);
    if (own >= 0 && own !== st.cls && decides) { st.cls = own; this.dropForeign(); }
    return (piece.classes & (1 << st.cls)) !== 0;
  }

  // Si lleva un arma o una armadura que solo puede ser de una clase.
  armed() {
    return CLASS_SLOTS.some((slot) => { const piece = this.pieceAt(slot); return piece && ownClass(piece) >= 0; });
  }

  // Quita lo que no puede llevar la clase.
  dropForeign() {
    const { st } = this;
    if (!this.cardsOf(st.cls).flat().some((c) => c.id === st.card)) st.card = 0;
    for (const [slot] of SLOTS) if (st.worn[slot] && !((this.pieceAt(slot)?.classes || 0) & (1 << st.cls))) st.worn[slot] = 0;
  }

  openSlot(slot, picking = slot === SP_SLOT ? !this.card : !this.pieceAt(slot)) {
    this.slot = slot;
    this.picking = picking;
    this.syncs.length = this.fixedSyncs;
    const [, label] = SLOTS.find(([id]) => id === slot);
    const piece = slot === SP_SLOT ? this.card : this.pieceAt(slot);
    const bonus = piece && slot !== SP_SLOT ? pieceBonus(piece) : null;
    const lines = bonus ? bonusText(bonus) : [];
    const written = this.custom(slot, !!piece);
    const above = slot === 1 && !piece; // las runas de la armadura se pueden poner sin elegirla: van antes de la lista, que es larga
    this.detail.replaceChildren(
      el("div", { class: "dm-piece" }, piece ? iconEl(itemInfo(piece.id).i) : el("span", { class: "dm-empty" }),
        el("div", {}, el("b", { text: piece ? piece.name : label }), el("div", { class: "small muted", text: piece ? label : "Hueco vacío" })),
        piece ? el("button", { type: "button", text: picking ? "No cambiar" : "Cambiar", onclick: () => this.openSlot(slot, !picking) }) : null,
        piece ? el("button", { type: "button", class: "ghost", text: "Quitar", onclick: () => this.takeOff(slot) }) : null),
      ...(above ? written : []),
      ...(picking ? [this.picker(slot)] : []),
      ...(bonus ? [el("div", { class: "dm-bonus" }, lines.length ? lines.map((text) => el("div", { text })) : el("div", { class: "muted", text: "No da ningún bono que afecte al daño a monstruos." }), bonus.notes.map((text) => el("div", { class: "muted", text: `${text} (no se cuenta)` })))] : []),
      ...(above ? [] : written));
    this.drawSlots();
    this.render();
  }

  // Lo que se escribe a mano en cada hueco: conchas, runas, opciones del hada y puntos de la SP.
  custom(slot, known) {
    const { st } = this;
    const block = (kind, title, help, ...children) => el("section", { class: `dm-block dm-${kind}` }, el("b", { text: title }), ...children, help ? el("div", { class: "small muted", text: help }) : null);
    const column = COLUMN_OF[slot];
    // Si la pieza no está en la lista, sus efectos también se escriben.
    const own = known || (column === undefined) ? [] : [block("own", "Efectos propios", "Las líneas en naranja de la ficha. Si eliges la pieza en la lista, salen solas.", this.fields("Efectos propios", OWN_OPTIONS, () => st.options[column]))];
    if (column === MAIN || column === SECOND) {
      const sl = (ids, title) => this.grid(SL_FIELDS.filter(([id]) => ids.test(id)).map(([id, label]) => [id, label, 99]), title, () => st.sl[column]);
      return [
        block("weapon", "Tu arma", known ? "El daño de la lista es sin rareza: pon el de tu ficha." : "", this.grid(BASE.map(([id, label, max]) => [id, label, max]), COLUMNS[column], () => st.weapons[column])),
        block("shell", "Conchas", "Las líneas con letra de la ficha (C, B, A, S…). Solo cuentan las del arma que usa la habilidad; los SL, los del arma que más dé.", this.fields(`Conchas: ${COLUMNS[column]}`, SHELL_OPTIONS, () => st.options[column]), sl(/^shell/, `Conchas: ${COLUMNS[column]}`)),
        ...(column === MAIN ? [block("rune", "Runas", "Las de la ventana «Tallar runas» que influyen en el daño. Cuentan siempre.", this.fields("Runas", RUNE_OPTIONS, () => st.runes), sl(/^own[02]$/, "Runas"))] : []),
        ...own];
    }
    if (column === FAIRY) {
      const element = this.select("Elemento del hada", ELEMENTS.map((name, i) => [i, i ? name : "Sin hada"]), () => st.fairy.element, (v) => { st.fairy.element = v; });
      return [
        block("weapon", "Tu hada", "", el("div", { class: "dm-fields" }, known ? null : el("label", { class: "dm-field" }, el("span", { text: "Elemento" }), element),
          el("label", { class: "dm-field" }, el("span", { text: "Elemento del hada (%)" }), this.number(() => st.fairy, "percent", 999, "Porcentaje del hada"))),
          this.check("El % ya lleva los bonos del equipo", "El juego enseña el % del hada puesta con los bonos del equipo ya sumados. Márcalo si has copiado ese: así no se suman otra vez.", () => st.fairy), this.fairyInfo),
        block("fairy", "Opciones del hada", "Las que le salen al hada con piedras de encantamiento.", this.fields("Hada", FAIRY_OPTIONS, () => st.options[FAIRY]))];
    }
    if (slot === SP_SLOT) return [block("weapon", "Puntos de la SP", "", this.grid(SP_FIELDS, "SP", () => st.sp),
      this.check("Los puntos ya llevan los bonos del equipo", "Márcalo si has copiado los totales de la página de los personajes de la tarjeta. Sin marcar, escribe los que has repartido: los SL de las conchas, las runas y el resto del equipo se suman solos.", () => st.sp),
      el("div", { class: "row" }, [0, 1].map((i) => el("button", { type: "button", text: `Traer la SP ${i + 1} de «Puntos de SP»`, onclick: () => this.bringPoints(i) }))), this.spInfo)];
    if (slot === 1) return [block("rune", "Runas", "Las que suben los puntos de la SP. Cuentan aunque no elijas la armadura. Los de HP/MP dan ataque por franjas (cada 5 puntos) y cuentan en el daño; los de defensa no lo cambian y solo salen en el desglose.", this.grid(SL_FIELDS.filter(([id]) => /^own[13]$/.test(id)).map(([id, label]) => [id, label, 99]), "Runas de la armadura", () => st.sl[ARMOUR]))];
    return [];
  }

  picker(slot) {
    const list = el("div", { class: "dm-pieces" });
    const groups = this.choices(slot);
    const worn = slot === SP_SLOT ? this.st.card : this.st.worn[slot];
    const fill = () => {
      const words = plain(search.value).split(/\s+/).filter(Boolean);
      let left = MAX_PIECES, hidden = 0;
      const rows = groups.flatMap(([title, pieces]) => {
        const found = pieces.filter((p) => words.every((w) => plain(p.name).includes(w) || String(p.level) === w));
        const shown = found.slice(0, left);
        left -= shown.length;
        hidden += found.length - shown.length;
        return shown.length ? [title ? el("div", { class: "dm-group", text: title }) : null, ...shown.map((p) => el("button", { type: "button", class: `ghost${p.id === worn ? " on" : ""}`, onclick: () => this.putOn(slot, p) },
          iconEl(itemInfo(p.id).i), el("span", { class: "dm-piece-text" }, el("span", { text: p.name + (p.level ? ` (${p.level})` : "") }), slot === SP_SLOT ? null : el("span", { class: "small dm-orange", text: bonusText(pieceBonus(p)).join(" · ") }))))] : [];
      }).filter(Boolean);
      list.replaceChildren(...(rows.length ? rows : [el("div", { class: "muted small", text: "Nada se llama así." })]), ...(hidden ? [el("div", { class: "muted small", text: `Y ${hidden} más: escribe parte del nombre o su nivel.` })] : []));
    };
    const search = el("input", { type: "search", placeholder: "Nombre o nivel…", "aria-label": "Buscar objeto", oninput: fill });
    fill();
    return el("div", { class: "dm-picker" }, search, list);
  }

  putOn(slot, piece) {
    this.putPiece(slot, piece);
    this.openSlot(slot, false);
    this.refill();
  }

  // Vacía el hueco, también lo escrito a mano en él.
  takeOff(slot) {
    this.clearSlot(slot);
    this.fillEffects();
    this.openSlot(slot, true);
  }

  clearSlot(slot) {
    const { st } = this;
    const column = COLUMN_OF[slot];
    if (slot === SP_SLOT) { st.card = 0; this.fillSkills(true); } else st.worn[slot] = 0;
    if (slot === 1) st.sl[ARMOUR] = cleanDamage(null).sl[ARMOUR];
    if (column !== undefined) {
      const empty = cleanDamage(null);
      st.options[column] = empty.options[column];
      st.sl[column] = empty.sl[column];
      st.chances = st.chances.filter((c) => c.from !== column);
      if (column === FAIRY) st.fairy = empty.fairy; else st.weapons[column] = empty.weapons[column];
      if (column === MAIN) st.runes = empty.runes;
    }
  }

  drawSlots() {
    this.slotGrid.replaceChildren(...SLOTS.map(([slot, label]) => {
      const piece = slot === SP_SLOT ? this.card : this.pieceAt(slot);
      const text = piece ? `${label}: ${piece.name}` : `${label}: vacío`;
      return el("button", { type: "button", class: `dm-slot${slot >= 13 ? slot === 17 ? " pet" : " costume" : ""}${slot === this.slot ? " on" : ""}`, title: text, "aria-label": text, "aria-pressed": String(slot === this.slot), onclick: () => this.openSlot(slot) },
        piece ? iconEl(itemInfo(piece.id).i) : el("span", { class: "dm-slot-name", text: label }));
    }));
  }

  // Con la tarjeta puesta se usan sus habilidades; sin ella, las de la clase. fresh: se acaba de cambiar de tarjeta.
  fillSkills(fresh = false) {
    const owner = this.card?.owner ?? this.st.cls;
    const skills = this.data.skills.filter((s) => s.owner === owner);
    if (fresh || !skills.some((s) => s.id === this.st.skill)) this.st.skill = skills[0]?.id || 0;
    fillSelect(this.skillSelect, skills.map((s) => [s.id, s.name]), this.st.skill);
    this.render();
  }

  fillEffects() {
    this.effectRows.replaceChildren(...this.st.chances.map((c, i) => {
      const kind = el("select", { "aria-label": `Efecto ${i + 1}`, onchange: () => { c.kind = kind.value; this.render(); } });
      fillSelect(kind, EFFECTS, c.kind);
      const number = (key, max, label) => {
        const box = el("input", { type: "number", min: "0", max: String(max), step: "1", value: String(c[key]), "aria-label": `${label} del efecto ${i + 1}`, oninput: () => { c[key] = clamp(box.value, 0, max); this.render(); } });
        return box;
      };
      return el("div", { class: "dm-effect" }, number("chance", 100, "Probabilidad"), el("span", { text: "% de probabilidad:" }), kind, number("percent", 999, "Aumento"), el("span", { text: "%" }),
        el("button", { type: "button", class: "ghost", "aria-label": `Quitar el efecto ${i + 1}`, text: "✕", onclick: () => { this.st.chances.splice(i, 1); this.fillEffects(); this.render(); } }));
    }));
    this.addEffect.disabled = this.st.chances.length >= MAX_EFFECTS;
  }

  fillFound() {
    const words = plain(this.search.value).split(/\s+/).filter(Boolean);
    if (!words.length) { this.found.replaceChildren(); return; }
    const list = this.data.monsters.filter((m) => words.every((w) => m.search.includes(w) || String(m.level) === w));
    this.found.replaceChildren(...list.slice(0, MAX_FOUND).map((m) => el("button", { type: "button", class: `ghost${m.id === this.st.mob ? " on" : ""}`, onclick: () => this.pick(m) },
      el("span", { text: m.name }), el("span", { class: "muted small", text: `Nv. ${m.level}${m.hero ? ` (+${m.hero})` : ""}${m.element ? ` · ${ELEMENTS[m.element]}` : ""}${m.boss ? " · jefe" : ""}` }))),
      list.length > MAX_FOUND ? el("div", { class: "muted small", text: `Y ${fmt.format(list.length - MAX_FOUND)} más: escribe algo más del nombre o su nivel.` }) : list.length ? "" : el("div", { class: "muted small", text: "Ningún monstruo se llama así." }));
  }

  pick(mob) {
    this.st.mob = mob.id;
    this.st.hp = hpOf(mob);
    this.search.value = "";
    this.fillFound();
    this.refill();
  }

  // Elige un monstruo desde su ficha, esté o no abierta la página.
  async choose(id) {
    await this.open();
    const mob = this.data?.monsters.find((m) => m.id === id);
    if (mob) this.pick(mob);
  }

  bringPoints(i) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(POINTS_KEY)); } catch { /* nada guardado */ }
    const points = cleanStore(saved).variants[i];
    [this.st.sp.attack, , this.st.sp.element, this.st.sp.hp] = STATS.map((_, stat) => effective(points, stat).total);
    // Sin perfección escrita allí, se queda la que había.
    if (points.perfection.some(Boolean)) [this.st.sp.perfAttack, , this.st.sp.perfElement] = points.perfection;
    this.st.sp.worn = true; // ya llevan los SL de las armas
    this.st.sheet.totalsCard = NO_CARD; // estos totales ya no son los de la captura
    this.refill();
  }

  // Lo deja todo como la primera vez. Se puede deshacer mientras no se cambie nada.
  clearAll() {
    this.replaceAll(cleanDamage(null));
  }

  // Cambia el estado entero por otro y ofrece deshacerlo.
  replaceAll(st) {
    const before = JSON.stringify(this.st);
    this.cleared = null;
    this.st = st;
    this.start();
    const empty = JSON.stringify(this.st);
    if (before === empty) return;
    this.cleared = { before, empty };
    this.undoButton.classList.remove("hidden");
  }

  // ---------------------------------------------------------------- compartir
  buildShare() {
    this.shareText = el("textarea", { rows: "12", spellcheck: "false", "aria-label": "Texto de la configuración" });
    this.shareNote = el("div", { class: "small", role: "status" });
    this.shareBox = pane("Importar o exportar",
      el("div", { class: "small muted", text: "Copia este texto para guardar o compartir la configuración, o pega aquí otro y pulsa «Usar configuración»." }),
      this.shareText, this.shareNote,
      el("div", { class: "row" }, el("button", { type: "button", class: "primary", text: "Copiar", onclick: () => this.copyShare() }),
        el("button", { type: "button", text: "Usar configuración", onclick: () => this.importShare() }),
        el("button", { type: "button", class: "ghost", text: "Volver a sacar la actual", onclick: () => this.exportShare() }))).box;
    this.shareBox.classList.add("hidden");
    return this.shareBox;
  }

  toggleShare() {
    const open = this.shareBox.classList.contains("hidden");
    this.shareBox.classList.toggle("hidden", !open);
    if (open) this.exportShare();
  }

  readShared(text) { return readConfig(text, { data: this.data, blank: cleanDamage(null), wear }); }

  tellShare(text, warning = false) {
    this.shareNote.textContent = text;
    this.shareNote.className = warning ? "small op-warn" : "small muted";
  }

  exportShare() {
    const { text, notes } = writeConfig(this.st, { data: this.data, known: this.known, gearOf, spTotals, read: (x) => this.readShared(x) });
    this.shareText.value = text;
    this.tellShare(notes.join(" "), true);
  }

  async copyShare() {
    try {
      await navigator.clipboard.writeText(this.shareText.value);
      this.tellShare("Copiado.");
    } catch {
      this.shareText.select();
      this.tellShare("No he podido copiarlo: está seleccionado, pulsa Ctrl+C.", true);
    }
  }

  importShare() {
    const text = this.shareText.value;
    let read;
    try { read = this.readShared(text); } catch (e) { this.tellShare(e.message, true); return; }
    this.replaceAll(cleanDamage(read.st));
    this.shareBox.classList.remove("hidden"); // la página se acaba de volver a montar
    this.shareText.value = text;
    this.tellShare(["Configuración puesta.", ...read.notes].join(" "), read.notes.length > 0);
  }

  undoClear() {
    this.st = cleanDamage(JSON.parse(this.cleared.before));
    this.cleared = null;
    this.start();
  }

  clearGear() {
    const empty = cleanDamage(null);
    for (const key of ["weapons", "options", "runes", "worn", "sl", "chances", "fairy", "title", "boosts"]) this.st[key] = empty[key];
    this.openSlot(this.slot);
    this.refill();
  }

  // ---------------------------------------------------------------- capturas
  buildCaptures() {
    const file = el("input", { type: "file", accept: "image/*", multiple: true, class: "hidden", "aria-label": "Capturas del equipo", onchange: () => { this.readAll([...file.files]); file.value = ""; } });
    this.pending = []; // lo leído que aún no se ha puesto
    this.shots = el("div", { class: "dm-shots", role: "status" });
    this.allButton = el("button", { type: "button", class: "primary hidden", text: "Poner todo en su sitio", onclick: () => this.useAll() });
    const drop = el("div", { class: "dm-drop",
      ondragover: (e) => { e.preventDefault(); drop.classList.add("on"); }, ondragleave: () => drop.classList.remove("on"),
      ondrop: (e) => { e.preventDefault(); drop.classList.remove("on"); this.readAll([...e.dataTransfer.files]); } },
      el("button", { type: "button", class: "primary", text: "Subir capturas", onclick: () => file.click() }), el("span", { class: "muted", text: "También puedes arrastrarlas aquí o pegarlas con Ctrl+V." }), file);
    if (!this.pasting) document.addEventListener("paste", (e) => {
      const images = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (this.page.classList.contains("hidden") || !images.length) return;
      e.preventDefault();
      this.readAll(images);
    });
    this.pasting = true; // una sola vez, aunque la página se vuelva a montar
    return pane("Equipo desde capturas", drop,
      el("div", { class: "small muted", text: "Para poner todos los objetos de una vez, sube una captura de la ventana de equipo del juego, sin ampliar ni reducir: se reconocen por su icono." }),
      el("div", { class: "small muted", text: !CAN_READ ? "Leer las fichas de los objetos, con sus conchas y runas, solo funciona en el programa de Windows (Mecapoluto.exe). La imagen no sale de tu dispositivo." : "Para los números, una captura por pieza: la ficha de cualquier objeto, las armas con la ventana de runas al lado, el hada puesta y las dos páginas de la tarjeta SP. Se reconoce qué objeto es y va a su hueco. Puedes subirlas todas juntas. La imagen no sale de tu ordenador." }), el("div", { class: "row" }, this.allButton), this.shots).box;
  }

  // Los bonos que se están aplicando y, de la SP y del hada, cuánto viene del equipo.
  renderBonuses(gear) {
    const { st } = this;
    const rows = gear.map((g) => [g.label ? `${g.label}: ${g.name}` : g.name, bonusText(g)]).filter(([, lines]) => lines.length);
    this.autoList.replaceChildren(...(rows.length ? rows.map(([name, lines]) => el("div", {}, el("b", { text: name }), el("div", { class: "dm-orange", text: lines.join(" · ") })))
      : [el("div", { class: "muted", text: "Elige las piezas, las pasivas y los efectos de familia que llevas: aquí salen los bonos que dan." })]));

    const { perfAttack, perfElement } = st.sp;
    this.perfectionInfo.textContent = perfAttack || perfElement ? `La perfección suma ${fmt.format(perfectionValue(0, perfAttack))} de ataque y ${perfectionValue(2, perfElement)} % de elemento, ya contados en el daño.` : "Sin perfección: escribe los números entre paréntesis de la tarjeta para contarla.";
    const split = pointsBreakdown(st, gear);
    const sources = spSources(st, gear.filter((g) => !g.included));
    this.bonusTable.classList.toggle("hidden", !split && (st.sp.worn || !sources.length));
    this.bonusNote.textContent = "";
    const row = (name, values, sign = "+", cls = "") => el("tr", { class: cls }, el("th", { scope: "row", text: name }), values.map((v) => el("td", { text: v > 0 ? `${sign}${v}` : String(v) })));
    if (split) {
      this.bonusBody.replaceChildren(row("Repartidos por ti", split.points, ""), ...split.pieces.map((p) => row(p.name, p.values)),
        ...(split.rest.some(Boolean) ? [row("Resto del equipo", split.rest)] : []), row("Total con el equipo", split.totals, "", "sl-compare-group"));
      this.bonusNote.textContent = split.rest.some((v) => v < 0) ? "Alguna cuenta sale negativa: las piezas suman más de lo que dice la tarjeta. Revisa los números o si llevabas otro equipo."
        : split.rest.some(Boolean) ? "«Resto del equipo» es lo que no viene de las piezas que has puesto." : "";
    } else if (!st.sp.worn) {
      const total = spTotals(st, gear);
      this.bonusBody.replaceChildren(...sources.map((p) => row(p.name, p.values)));
      this.bonusNote.textContent = sources.length ? `Con los bonos del equipo: ${total.attack} de ataque, ${total.element} de elemento y ${total.hp} de HP/MP.` : "";
    }
    const { percent, element, worn } = st.fairy;
    const known = [...st.options, st.runes, ...gear.filter((g) => (worn ? g.included !== false : !g.included)).map((g) => g.options)].reduce((sum, o) => sum + (o.fairy || 0), 0);
    this.fairyInfo.textContent = !element || !known ? "" : worn ? `De ese ${percent} %, ${known} vienen de lo que llevas puesto: sin el equipo sería un ${percent - known} %.` : `Con los bonos del equipo (+${known}): ${percent + known} %.`;
  }

  async readAll(files) {
    for (const file of files) {
      const card = el("div", { class: "dm-shot" }, el("div", { class: "muted", text: "Leyendo la captura…" }));
      this.shots.append(card);
      try {
        const slots = await this.findEquipment(file);
        if (slots) this.showEquipment(card, file, slots);
        else if (CAN_READ) this.showGear(card, file, await readShot(file));
        else throw new Error("No veo la ventana de equipo en esta captura. Tiene que salir entera y sin ampliar ni reducir.");
      } catch (e) {
        card.replaceChildren(el("div", { class: "danger-text", text: e.message }), el("button", { type: "button", class: "ghost", text: "Quitar", onclick: () => card.remove() }));
      }
    }
  }

  // Los objetos de una captura de la ventana de equipo: [{ slot, empty, pieces }], con los que tienen ese icono. null si no es esa ventana.
  async findEquipment(file) {
    if (!file.type.startsWith("image/")) return null;
    const all = (slot) => (slot === SP_SLOT ? this.data.cards : this.data.pieces.filter((p) => p.slot === slot));
    const iconOf = (piece) => itemInfo(piece.id).i;
    const found = await readWindow(file, SLOTS.map(([slot]) => slot), (slot) => new Set(all(slot).map(iconOf)));
    return found && found.map(({ slot, empty, icons }) => ({ slot, empty, pieces: all(slot).filter((p) => icons.includes(iconOf(p))) }));
  }

  // Pone lo reconocido, cada cosa en su hueco. Lo que ya estaba puesto no se toca: así no se pierden sus números.
  wearEquipment(slots) {
    const { st } = this;
    // Primero, lo que dice la clase: las armas, la armadura y, si no la aclaran, la especialista.
    const sp = slots.find((s) => s.slot === SP_SLOT);
    const guide = [...CLASS_SLOTS, SP_SLOT].map((slot) => slots.find((s) => s.slot === slot)).find(({ pieces }) => pieces.length && ownClass(pieces[0]) >= 0 && pieces.every((p) => p.classes === pieces[0].classes));
    if (guide && ownClass(guide.pieces[0]) !== st.cls) { st.cls = ownClass(guide.pieces[0]); this.dropForeign(); }
    for (const found of [sp, ...slots.filter((s) => s !== sp)]) {
      const { slot } = found;
      const seen = found.pieces.length;
      found.pieces = found.pieces.filter((p) => p.classes & (1 << st.cls));
      if (slot === SP_SLOT) { // de las tarjetas repetidas solo se enseña una
        const owners = found.pieces.map((p) => p.owner);
        found.pieces = this.cardsOf(st.cls).flat().filter((c) => owners.includes(c.owner));
      }
      const worn = slot === SP_SLOT ? st.card : st.worn[slot];
      found.chosen = found.pieces.find((p) => p.id === worn) || found.pieces.toSorted((a, b) => (b.level || 0) - (a.level || 0))[0] || null;
      found.fresh = !!found.chosen && found.chosen.id !== worn;
      found.foreign = seen > 0 && !found.chosen;
      if (found.empty && worn) this.clearSlot(slot);
      else if (found.fresh) this.putPiece(slot, found.chosen);
    }
    this.fillSkills();
    this.openSlot(this.slot);
    this.refill();
  }

  putPiece(slot, piece) {
    if (slot === SP_SLOT) { if (this.followClass(piece)) this.st.card = piece.id; this.fillSkills(true); } else wear(this.st, piece);
  }

  // Lo que se ha puesto desde la ventana de equipo. Si varios objetos tienen el mismo icono, se puede elegir cuál es.
  showEquipment(box, file, slots) {
    const before = JSON.stringify(this.st);
    this.wearEquipment(slots);
    const url = URL.createObjectURL(file);
    const close = () => { URL.revokeObjectURL(url); box.remove(); };
    const undo = () => {
      this.st = cleanDamage(JSON.parse(before));
      this.fillSkills();
      this.openSlot(this.slot);
      this.refill();
      close();
    };
    const rows = slots.map(({ slot, empty, pieces, chosen, foreign }) => {
      const label = SLOTS.find(([id]) => id === slot)[1];
      const names = pieces.map((p) => [p.id, p.name + (p.level ? ` (${p.level})` : "")]);
      const pick = names.length > 1 ? el("select", { "aria-label": `${label}: cuál es`, onchange: () => { this.putPiece(slot, pieces.find((p) => p.id === Number(pick.value))); this.openSlot(slot); this.refill(); } }) : null;
      if (pick) fillSelect(pick, names, chosen.id);
      return el("div", { class: "dm-found-piece" }, chosen ? iconEl(itemInfo(chosen.id).i) : el("span", { class: "dm-empty" }),
        el("div", {}, el("div", { class: "small muted", text: label }), pick || el("div", { class: chosen || empty ? "" : "op-warn", text: chosen ? names[0][1] : empty ? "Vacío" : foreign ? `No es de la clase ${CLASSES[this.st.cls]}` : "No lo reconozco: elígelo tú" })));
    });
    const known = slots.filter((s) => s.chosen).length, lost = slots.filter((s) => !s.chosen && !s.empty && !s.foreign).length;
    const arms = slots.some((s) => s.fresh && (s.slot === 0 || s.slot === 5));
    box.replaceChildren(el("img", { src: url, alt: "Captura subida", class: "dm-thumb" }),
      el("div", { class: "dm-shot-body" }, el("b", { text: `He puesto ${known} objetos${lost ? ` y ${lost} no los reconozco` : ""}.` }),
        slots.some((s) => s.pieces.length > 1) ? el("div", { class: "small muted", text: "Hay objetos distintos con el mismo icono: comprueba los que tienen un menú." }) : null,
        slots.some((s) => s.foreign) ? el("div", { class: "small op-warn", text: "La clase sale de las armas y la armadura y, si no la aclaran, de la especialista. Lo que es de otra clase no se ha puesto." }) : null,
        arms ? el("div", { class: "small op-warn", text: "El daño de las armas nuevas es el de la lista, sin rareza: pon el de tu ficha, su mejora y sus conchas." }) : null,
        el("div", { class: "dm-found-pieces" }, rows),
        el("div", { class: "row" }, el("button", { type: "button", text: "Vale", class: "primary", onclick: close }), el("button", { type: "button", class: "ghost", text: "Deshacer", onclick: undo }))));
  }

  // Lo leído, para corregirlo antes de ponerlo en el equipo.
  showGear(box, file, { text, gear }) {
    const { card } = gear;
    const piece = card ? null : gear.piece || findPiece(gear, this.data.pieces.filter((p) => p.slot !== TITLE));
    if (piece) usePiece(gear, piece);
    const bonus = piece ? bonusText(pieceBonus(piece)) : [];
    const check = (id) => (gear.missing.includes(id) ? ": falta un número, míralo" : gear.doubts.includes(id) ? ": no lo leo claro, míralo" : "");
    const effect = Object.fromEntries(EFFECTS);
    const line = (label, owner, key, max) => {
      const input = el("input", { type: "number", min: "0", max: String(max), step: "1", value: String(owner[key] || 0), "aria-label": `Leído: ${label}`, oninput: () => { owner[key] = clamp(input.value, 0, max); } });
      return el("label", { class: "dm-read" }, el("span", { text: label }), input);
    };
    const wearing = card ? this.findCard(card.title) : null;
    const unsure = (id) => (card.sure[id] ? "" : ": no lo leo claro, míralo");
    const lines = card ? (card.sp ? [...SP_FIELDS, ["defence", "Defensa", 999]].map(([id, label, max]) => line(label + unsure(id), card.sp, id, max))
      : STATS.map((s, i) => line(s.name + unsure(["attack", "defence", "element", "hp"][i]), card.points, i, 120))) : [
      ...(gear.weapon ? BASE.map(([id, label, max]) => line(label + check(`weapon.${id}`), gear.weapon, id, max)) : []),
      ...(gear.fairy ? [line(`Hada de ${ELEMENTS[gear.fairy.element].toLowerCase()} (%)${check("fairy.percent")}`, gear.fairy, "percent", 999)] : []),
      ...[["shell", "Conchas", SHELL_OPTIONS, gear.options, ""], ["own", gear.fairy ? "Opciones del hada" : "Efectos propios", gear.fairy ? FAIRY_OPTIONS : OWN_OPTIONS, gear.options, ""], ["rune", "Runas", RUNE_OPTIONS, gear.runes || {}, "runes."]].flatMap(([kind, title, list, from, prefix]) => {
        const found = list.filter(({ id }) => id in from);
        // Los SL de la concha van con ella; los puntos de SP, con las runas o con los efectos de la pieza.
        const points = SL_FIELDS.filter(([id]) => gear.sl?.[id] && (kind === "shell" ? id.startsWith("shell") : id.startsWith("own") && (kind === "rune") === Object.keys(gear.runes || {}).length > 0));
        return found.length || points.length ? [el("div", { class: `dm-read-title dm-${gear.fairy && kind === "own" ? "fairy" : kind}`, text: title }), ...found.map(({ id, name, unit }) => line(`${name}${unit ? ` (${unit})` : ""}${check(prefix + id)}`, from, id, MAX_VALUE)), ...points.map(([id, label]) => line(label + check(`sl.${id}`), gear.sl, id, 999))] : [];
      }),
      ...(gear.chances.length ? [el("div", { class: "dm-read-title dm-own", text: "Efectos con probabilidad" })] : []),
      ...gear.chances.flatMap((c) => [line(`${effect[c.kind]}: probabilidad (%)`, c, "chance", 100), line(`${effect[c.kind]}: cuánto (%)`, c, "percent", 999)]),
    ];
    const url = URL.createObjectURL(file);
    const entry = { gear, close: () => { URL.revokeObjectURL(url); box.remove(); this.pending = this.pending.filter((x) => x !== entry); this.showAllButton(); },
      refuse: () => { other.textContent = `«${(gear.piece || wearing).name}» no es de la clase ${CLASSES[this.st.cls]}. Cambia antes las armas y la armadura, o la clase.`; other.classList.remove("hidden"); } };
    const other = el("div", { class: "small op-warn hidden", role: "alert" });
    const use = (place) => {
      if (this.place(gear, place)) entry.close();
      else entry.refuse();
      this.refill();
    };
    const named = { [MAIN]: "Poner en la principal", [SECOND]: "Poner en la secundaria", [FAIRY]: "Poner el hada", piece: "Poner en su hueco", sp: "Poner la SP", points: "Poner el reparto" };
    const places = piece && COLUMN_OF[piece.slot] === undefined ? ["piece"] : !lines.length ? [] : card ? [card.sp ? "sp" : "points"] : piece ? [COLUMN_OF[piece.slot]] : gear.weapon ? (gear.main ? [MAIN, SECOND] : [SECOND, MAIN]) : gear.fairy ? [FAIRY] : [MAIN, SECOND];
    const title = card?.kind === "points" ? `Reparto de ${wearing ? wearing.name : "la especialista"}, sin los bonos del equipo. Con su otra página, la de los personajes, sale cuánto suma el equipo:`
      : !text.trim() ? "Aquí solo hay iconos, sin texto que leer. Sube la ficha de cada pieza."
      : card ? `Tarjeta de ${wearing ? wearing.name : "especialista (no sé cuál: elígela arriba)"}. Revisa los puntos:`
      : piece ? `Es «${piece.name}». Sus bonos salen de los datos del juego${lines.length ? "; revisa el resto" : ""}:`
      : gear.weapon ? "No sé qué arma es: elígela después en su hueco. Esto he leído:"
      : lines.length ? "No sé qué objeto es: elígelo en su hueco y sus bonos saldrán solos. Esto he leído:" : "No reconozco ningún dato que afecte al daño en esta captura.";
    box.replaceChildren(
      el("img", { src: url, alt: "Captura subida", class: "dm-thumb" }),
      el("div", { class: "dm-shot-body" }, el("b", { text: title }), piece ? el("div", { class: "dm-bonus" }, bonus.length ? bonus.map((line) => el("div", { text: line })) : el("div", { class: "muted", text: "No da ningún bono que afecte al daño a monstruos." })) : null, el("div", { class: "dm-reads" }, lines),
        !card && Object.values(gear.sl || {}).some(Boolean) ? el("div", { class: "small muted", text: "Los SL y puntos de SP no se suman al daño: ya vienen en los totales de la tarjeta. Sirven para el desglose." }) : null,
        el("details", {}, el("summary", { text: "Ver el texto leído" }), el("pre", { text: text || "(nada)" })),
        other, el("div", { class: "row" }, places.map((place, i) => el("button", { type: "button", class: i ? "" : "primary", text: named[place], onclick: () => use(place) })),
          el("button", { type: "button", class: "ghost", text: "Descartar", onclick: entry.close }))));
    if (places.length) this.pending.push(entry);
    this.showAllButton();
  }

  showAllButton() { this.allButton.classList.toggle("hidden", this.pending.length < 2); }

  // false si la pieza es de otra clase y no puede cambiarla: entonces no se pone.
  place(gear, place) {
    const { st } = this;
    if (place === "piece" || COLUMNS[place]) {
      if (gear.piece && !this.followClass(gear.piece)) return false;
      if (place === "piece") {
        wear(st, gear.piece);
        if (gear.piece.slot === 1) for (const [id] of SL_FIELDS) st.sl[ARMOUR][id] = gear.sl[id] || 0;
      } else applyGear(st, gear, place);
    } else {
      const card = this.findCard(gear.card.title);
      if (card && !this.followClass(card)) return false;
      if (place === "points") {
        st.sheet.points = [...gear.card.points];
        st.sheet.pointsCard = card?.id || 0;
        // Sin los totales, sirven los repartidos: los bonos del equipo se suman solos.
        if (st.sheet.totalsCard !== st.sheet.pointsCard) Object.assign(st.sp, { attack: gear.card.points[0], element: gear.card.points[2], hp: gear.card.points[3], worn: false });
      } else {
        const { defence, ...sp } = gear.card.sp;
        Object.assign(st.sp, sp, { worn: true });
        Object.assign(st.sheet, { defence, totalsCard: card?.id || 0 });
      }
      if (card && card.id !== st.card) {
        st.card = card.id;
        st.skill = 0;
      }
    }
    this.fillSkills();
    this.openSlot(this.slot);
    return true;
  }

  useAll() {
    const entries = [...this.pending];
    const isCard = ({ place }) => place === "sp" || place === "points";
    // Las tarjetas, al final: la clase la dicen antes las armas y la armadura.
    const list = placesFor(entries.map((x) => x.gear)).map((place, i) => ({ place, entry: entries[i] })).filter(({ place }) => place !== null).sort((x, y) => isCard(x) - isCard(y));
    for (const { place, entry } of list) if (this.place(entry.gear, place)) entry.close(); else entry.refuse();
    this.refill();
  }

  // La tarjeta cuyo nombre sale en el título; entre varias, la de nombre más largo.
  findCard(title) {
    return this.data.cards.filter((c) => title.includes(plain(c.name))).sort((a, b) => b.name.length - a.name.length)[0] || null;
  }

  // ---------------------------------------------------------------- resultado
  render() {
    const { st, mob, skill } = this;
    if (!this.outcomeBody) return; // aún se está montando la página
    if (this.cleared && JSON.stringify(this.st) !== this.cleared.empty) { this.cleared = null; this.undoButton.classList.add("hidden"); }
    localStorage.setItem(KEY, JSON.stringify(st));
    const gear = gearOf(st, this.data.pieces);
    this.renderBonuses(gear);
    this.renderTitle(gear);
    this.skillInfo.textContent = skill ? `${KINDS[skill.kind] || "Según el arma"}, con el arma ${skill.second ? "secundaria" : "principal"}. ${ELEMENTS[skill.element] === "Ninguno" ? "Sin elemento" : `Elemento ${ELEMENTS[skill.element].toLowerCase()}`}. Ataque +${fmt.format(skill.attack)}${skill.element ? `, elemento +${fmt.format(skill.power)}` : ""}. Recarga: ${skill.cooldown.toLocaleString("es-ES")} s.` : "";
    this.mobInfo.replaceChildren(...(mob ? [
      el("b", { text: mob.name }),
      el("div", { text: `Nivel ${mob.level}${mob.hero ? ` (+${mob.hero})` : ""} · ${raceName(mob)}${mob.boss ? " · jefe de mapa" : ""} · ${mob.element ? `elemento ${ELEMENTS[mob.element].toLowerCase()}` : "sin elemento"}` }),
      el("div", { text: `Defensa: ${KINDS.map((name, i) => `${name.toLowerCase()} ${fmt.format(defenceOf(mob, i).total)}`).join(" · ")} · armadura +${mob.plus}` }),
      el("div", { text: `Resistencias: ${ELEMENTS.slice(1).map((name, i) => `${name.toLowerCase()} ${mob.resist[i + 1]}`).join(" · ")}` }),
      ...(this.onOpenMonster ? [el("button", { type: "button", text: "Ver su ficha", onclick: () => this.onOpenMonster(mob.id) })] : []),
    ] : [el("div", { class: "muted", text: "Busca un monstruo para ver el daño que le haces." })]));

    const ready = mob && skill;
    this.outcomeBox.classList.toggle("hidden", !ready);
    this.result.replaceChildren();
    this.note.textContent = "";
    if (!ready) return;
    const f = fighter({ ...st, sp: spTotals(st, gear), gear }, mob, skill);
    const { list, average } = outcomes(f, mob);
    const normal = list.find((o) => !o.critical && !o.active.length);
    const critical = list.find((o) => o.critical && !o.active.length);
    const big = (label, text, cls = "") => el("div", { class: `dm-number ${cls}` }, el("span", { text: label }), el("b", { text }));
    this.result.replaceChildren(big("Daño medio", round(average), "main"), big("Normal", `${round(normal.min)} ~ ${round(normal.max)}`),
      big(`Crítico (${f.critChance} %)`, f.critChance ? `${round(critical.min)} ~ ${round(critical.max)}` : "—"), st.hp ? big("Golpes para matarlo, de media", fmt.format(Math.ceil(st.hp / average))) : "");
    const notes = [];
    if (!f.max) notes.push(`Falta el daño del arma ${f.hand ? "secundaria" : "principal"}.`);
    if (f.element && !f.elementPct && !f.elementFlat) notes.push(`La habilidad es de ${ELEMENTS[f.element].toLowerCase()}: sin un hada de ese elemento no hace daño elemental.`);
    if (f.close) notes.push("A distancia de 1 casilla o menos, los ataques a distancia hacen el 70 % del daño.");
    this.note.textContent = notes.join(" ");
    const results = list.filter((o) => o.probability > 0).sort((a, b) => b.probability - a.probability);
    this.outcomeBody.replaceChildren(...results.slice(0, MAX_RESULTS).map((o) => el("tr", {},
      el("th", { scope: "row", text: [o.critical ? "Crítico" : "Normal", ...o.active.map((c) => chanceText(c))].join(" · ") }),
      el("td", { text: pct(o.probability) }), el("td", { text: `${round(o.min)} ~ ${round(o.max)}` }), el("td", { class: "sl-value", text: round(o.average) }))),
      results.length > MAX_RESULTS ? el("tr", {}, el("th", { scope: "row", text: `Otras ${results.length - MAX_RESULTS} combinaciones` }), el("td", { text: pct(results.slice(MAX_RESULTS).reduce((sum, o) => sum + o.probability, 0)) }), el("td", {}), el("td", {})) : "",
      el("tr", { class: "sl-compare-group" }, el("th", { scope: "row", text: "Media de todo" }), el("td", { text: "100 %" }), el("td", {}), el("td", { class: "sl-value", text: round(average) })));
  }
}
