// Simulador de experiencia: la que dan a la hora los monstruos elegidos de uno o varios mapas.
// Lo que pide cada nivel: nosapki.com/es/quests. Reducciones y experiencia de héroe: guías de Decathlon y Sesper en forum.nostale.gameforge.com (temas 843 y 375).
// Los bonos de nivel bajo, el reparto en grupo y lo que cambia en el Acto 4 y en los reinos, contrastados con la calculadora de nosapki.com. La de los aventureros, de OpenNos.
import { el, fmt, localReady } from "./bazar.js";
import { BonusPane, CLASSES } from "./bonosxp.js";
import { loadEffects } from "./efectos.js";
import { MapPicker, actOf, colorOf, dots, failed, loadMaps, mapEl, pane } from "./mapas.js";
import { loadMonsters, mobLevel, pictureEl } from "./monstruos.js";

const SAVED = "gv.experiencia";
const MAX = { level: 99, hero: 99, job: 80 };
const ADVENTURER_JOB = 20;
const PARTY_BONUS = [0, 50, 110]; // % que suma el grupo antes de repartir: solo, dos y tres
const PARTY_LAND = { xp: [0, 130, 290], job: [0, 150, 350] }; // el mismo en el Acto 4 y en el Reino de la Muerte, donde solo pesa el nivel
const DEAD = 150, ALIVE = [2750, 2751, 2758]; // los mapas del Reino de la Muerte y los del de los Vivos
const PARTY_ALIVE = [1, 1.1, 1.15]; // en el de los Vivos no se reparte: cada uno se lleva esto
const OLD_HERO = 80; // desde ese nivel de héroe, los monstruos de ese nivel o menos dan mucha menos
const BOSS = 3, COLD = { xp: 0.2, job: 0.5 }; // por cuánto multiplica el jefe del reino, y el Acto 4 sin calor
const FREE_JOB = 70; // desde ese nivel de monstruo, la profesión no baja por la diferencia de nivel
const GROUPS = 3, SECONDS = 45, WIDTH = 16; // lo que lleva un mapa recién elegido; WIDTH, en casillas del juego
const TAP = 6, NEAR = 14; // píxeles: lo que se puede mover el ratón sin que sea un trazo, y a qué distancia se acierta un monstruo
const KINDS = [["xp", "Experiencia", "level"], ["hero", "De héroe", "hero"], ["job", "De profesión", "job"]];
const HERO_ACTS = /^Acto (6|7|8|9|10)$/;
// Los tipos de mapa: [clave, nombre].
const ZONES = [["low", "Actos 1 a 5"], ["act4", "Acto 4"], ["high", "Acto 6 en adelante"], ["dead", "Reino de la Muerte"], ["alive", "Reino de los Vivos"]];
const byName = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const plural = (n, one, many) => `${fmt.format(n)} ${n === 1 ? one : many}`;
const whole = (n) => fmt.format(Math.round(n));
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// ---------------------------------------------------------------- lo que pide cada nivel
const XP_STEPS = [[7, 60], [15, 120], [40, 380], [60, 1400], [80, 5000], [83, 9000], [85, 13000], [97, 15000]]; // desde ese nivel, lo que se suma por nivel²
const XP_FIRST = [0, 300, 840, 1800, 3300, 5460, 8400];
const HERO_XP = [
  300, 949560, 1068540, 1197000, 1335300, 1483800, 1642860, 1812840, 1994100, 2187000, 2391900, 2609160, 2839110, 3082080, 3338400, 3608400, 3892410, 4190760,
  4503780, 4831800, 5175150, 5534160, 5909100, 6300240, 6707850, 7132200, 7573560, 8032200, 8508390, 9002400, 9514500, 10044960, 10594020, 11161920, 11748900, 12355200,
  12981060, 13626720, 14292420, 14978400, 15684900, 16412160, 17160390, 17929800, 18720600, 19533000, 20367210, 21223440, 22101900, 23002800, 23926350, 24872760, 25842210, 26834880,
  27850950, 33224190, 38207817, 43938990, 50529837, 58109313, 66825710, 76690397, 87714858, 99910689, 113289604, 127863436, 143644131, 160643760, 178874511, 198348697, 219078750, 241077230,
  264356821, 288930334, 314810709, 342011013, 370544447, 400424341, 431664161, 464277505, 498278109, 533679845, 570496724, 608742899, 648432662, 689580448, 732200839, 776308560, 821918484, 869045633,
  917705181, 967912450, 1019682918, 1073032217, 1127976135, 1184530619, 1242711773, 1302535866, 1364019326,
];

const XP = (() => {
  const need = [...XP_FIRST];
  for (let level = XP_FIRST.length; level < MAX.level; level++) need[level] = need[level - 1] + (level + 1) ** 2 * XP_STEPS.findLast(([from]) => level >= from)[1];
  return need;
})();

// La experiencia para subir desde ese nivel; 0 si ya no sube o no se sabe.
export const xpNeed = (level) => XP[level] || 0;
export const heroNeed = (hero) => HERO_XP[hero] || 0;
export function jobNeed(job, adventurer) {
  if (job < 1 || job >= (adventurer ? ADVENTURER_JOB : MAX.job)) return 0;
  return adventurer ? 2200 + 700 * (job - 1) : 14500 + 4500 * Math.min(job - 1, 39) + 15000 * Math.max(0, job - 40);
}

// ---------------------------------------------------------------- lo que da un monstruo
// Lo que queda según cuántos niveles se le sacan. late: del acto 6 en adelante, que deja cinco niveles más.
export function levelGap(level, mobLevel, late) {
  const over = level - mobLevel - (late ? 10 : 5);
  return over <= 0 ? 1 : [0.9, 0.7, 0.5, 0.3][over - 1] ?? 0.1;
}

// Lo mismo con el nivel de héroe, que también baja si el monstruo está muy por encima.
export function heroGap(hero, mobHero) {
  const d = hero - mobHero;
  const old = hero >= OLD_HERO && mobHero <= OLD_HERO ? 0.3 : 1;
  if (Math.abs(d) >= 20) return 0;
  if (d > 10 || d < -10) return 0.1 * old;
  return old * (d >= 5 ? [0.9, 0.7, 0.5, 0.4, 0.3, 0.2][d - 5] : d <= -7 ? [0.9, 0.7, 0.5, 0.3][-7 - d] : 1);
}

// La parte de uno en el grupo: pesa su nivel más la mitad del de héroe. others: [{ level, hero }]; bonus: % que suma el grupo; flat: solo pesa el nivel.
export function partyShare({ level, hero }, others, bonus = PARTY_BONUS[others.length], flat = false) {
  if (!others.length) return 1;
  const weight = (m) => (m.level || level || 1) + (flat ? 0 : (m.level ? m.hero || 0 : hero || 0) / 2);
  const own = weight({ level, hero });
  return (1 + bonus / 100) * own / others.reduce((sum, m) => sum + weight(m), own);
}

// Lo mismo según el tipo de mapa, para la experiencia ("xp", que vale también para la de héroe) o la profesión ("job").
export function shareIn(land, player, key = "xp") {
  const n = player.others.length;
  if (land === "alive") return PARTY_ALIVE[n] * (1 + (player.party || 0) / 100);
  const flat = land === "act4" || land === "dead";
  return partyShare(player, player.others, player.party ?? (flat ? PARTY_LAND[key][n] : undefined), flat);
}

// Las reglas de un tipo de mapa elegido a mano. own: las del propio mapa.
export function rulesOf(zone, own) {
  if (!zone) return own;
  if (zone === "low") return { land: null, heroMap: false, late: false };
  if (zone === "high") return { land: null, heroMap: true, late: true };
  if (zone === "alive") return { land: zone, heroMap: true, late: false };
  return { land: zone, heroMap: own.heroMap, late: own.heroMap };
}
const zoneOf = ({ land, heroMap }) => land || (heroMap ? "high" : "low");

// Lo que da matar a uno: { xp, hero, job } y gap y heroGap, lo que se pierde por el nivel. player: { level, hero, mult: lo que sale de multOf, multAlive: lo mismo en el Reino de los Vivos, heat, boss, others, party }; los niveles sin poner no reducen nada.
// land: "act4", "dead" o "alive" si el mapa es del Acto 4, del Reino de la Muerte o del de los Vivos.
export function killOf(mob, player, { late, heroMap, land }) {
  const { level, hero } = player;
  const mult = (land === "alive" && player.multAlive) || player.mult;
  const gap = level ? levelGap(level, mob.level, late) : 1;
  const jobGap = level && mob.level < FREE_JOB ? levelGap(level, mob.level, late) : 1;
  const ofHero = mob.hero && hero ? heroGap(hero, mob.hero) : 1;
  const special = (key) => shareIn(land, player, key) * (land === "act4" && !player.heat ? COLD[key] : 1) * ((land === "dead" || land === "alive") && player.boss ? BOSS : 1);
  const xpHere = special("xp");
  const early = !level || level > 18 ? 1 : level > 5 ? 2 : 3;
  const earlyJob = !level || level > 20 ? 1 : level > 12 ? 2 : 3;
  return {
    gap, heroGap: ofHero,
    xp: mob.xp * early * gap * xpHere * mult.xp,
    hero: heroMap ? mob.xp / 25 * gap * ofHero * xpHere * mult.hero : 0,
    job: mob.job * earlyJob * jobGap * special("job") * mult.job,
  };
}

// Cuánto dura una vuelta. work: segundos en matarlo todo; kinds: [{ respawn, value }], value lo que da matarlos una vez.
// Cada monstruo se mata en la primera vuelta en la que ya ha vuelto a salir, así que a veces compensa no esperar a los más lentos: se queda la que más da a la hora y, si dan lo mismo, la más larga.
export function lapOf(work, kinds) {
  const every = (lap, respawn) => Math.max(1, Math.ceil(respawn / lap - 1e-9)) * lap;
  let best = null;
  for (const lap of new Set([work, ...kinds.map(({ respawn }) => Math.max(work, respawn))])) {
    if (!(lap > 0)) continue;
    const gain = kinds.reduce((sum, { respawn, value }) => sum + value / every(lap, respawn), 0);
    if (!best || gain > best.gain * (1 + 1e-9) || (gain > best.gain * (1 - 1e-9) && lap > best.lap)) best = { lap, gain };
  }
  const lap = best?.lap || 1;
  return { lap, kills: (respawn) => 3600 / every(lap, respawn) };
}

// ---------------------------------------------------------------- lo elegido en un mapa
// Los trazos van en casillas del juego y seguidos: [x, y, x, y…].
export function insideZone(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [points[i], points[i + 1], points[j], points[j + 1]];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function nearPath(points, width, x, y) {
  const far = (i) => {
    const [ax, ay, bx, by] = points.slice(i, i + 4);
    const [dx, dy] = [bx - ax, by - ay];
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(ax + t * dx - x, ay + t * dy - y);
  };
  for (let i = 0; i + 3 < points.length; i += 2) if (far(i) <= width / 2) return true;
  return false;
}

// Repite lo que se ha ido haciendo en un mapa y devuelve, de cada monstruo, qué puntos están marcados (on) y cuántos de los que no tienen sitio conocido (extra).
// steps: { a: "zone", p, off } · { a: "path", p, w, off } · { a: "dot", m, x, y, on } · { a: "mob", m, on } · { a: "extra", m, n } · { a: "all", on }
export function pickedOf(map, steps) {
  const state = map.mobs.map(([, count, spots]) => ({ on: Array(spots.length / 2).fill(false), extra: 0, lost: count - spots.length / 2 }));
  const whole = (s, on) => { s.on.fill(on); s.extra = on ? s.lost : 0; };
  for (const step of steps) {
    if (step.a === "all") state.forEach((s) => whole(s, step.on));
    else if (step.a === "mob") { if (state[step.m]) whole(state[step.m], step.on); }
    else if (step.a === "extra") { if (state[step.m]) state[step.m].extra = clamp(step.n, 0, state[step.m].lost); }
    else map.mobs.forEach(([, , spots], m) => {
      if (step.a === "dot" && step.m !== m) return;
      for (let i = 0; i < spots.length; i += 2) {
        const [x, y] = [spots[i], spots[i + 1]];
        if (step.a === "dot") { if (x === step.x && y === step.y) state[m].on[i / 2] = step.on; }
        else if (step.a === "zone" ? insideZone(step.p, x, y) : nearPath(step.p, step.w, x, y)) state[m].on[i / 2] = !step.off;
      }
    });
  }
  return state;
}

const isStroke = ({ a }) => a === "zone" || a === "path";
const countOf = ({ on, extra }) => on.filter(Boolean).length + extra;

// De lo elegido en cada mapa, lo que se saca: { maps: [{ lap, kills, xp, hero, job }], total: { xp, hero, job }, hours }.
// entries: [{ work, mobs: [{ mob, count, kill }] }]. together: en una hora se va rotando por todos; si no, una hora entera en cada uno.
export function gainOf(entries, together) {
  const kinds = (list) => list.flatMap(({ mobs }) => mobs.map(({ mob, count, kill }) => ({ respawn: mob.respawn, value: count * (kill.xp || 1) })));
  const busy = entries.filter(({ mobs }) => mobs.length);
  const shared = together ? lapOf(busy.reduce((sum, { work }) => sum + work, 0), kinds(busy)) : null;
  const maps = entries.map((entry) => {
    const sum = { lap: 0, kills: 0, xp: 0, hero: 0, job: 0 };
    if (!entry.mobs.length) return sum;
    const { lap, kills } = shared || lapOf(entry.work, kinds([entry]));
    sum.lap = lap;
    for (const { mob, count, kill } of entry.mobs) {
      const n = count * kills(mob.respawn);
      sum.kills += n;
      for (const [key] of KINDS) sum[key] += n * kill[key];
    }
    return sum;
  });
  const total = Object.fromEntries(["kills", ...KINDS.map(([key]) => key)].map((key) => [key, maps.reduce((sum, m) => sum + m[key], 0)]));
  return { maps, total, hours: together ? Math.min(1, busy.length) : busy.length };
}

// ---------------------------------------------------------------- la página
const time = (s) => [[Math.floor(s / 3600), "h"], [Math.floor(s / 60) % 60, "min"], [Math.round(s % 60), "s"]].filter(([n]) => n).map(([n, unit]) => `${n} ${unit}`).join(" ") || "0 s";
const percent = (n) => `${fmt.format(n >= 100 ? Math.round(n) : Number(n.toPrecision(3)))} %`;
const svg = (tag, attrs) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const numberOf = (input, max, min = 0) => (input.value.trim() === "" || !Number.isFinite(Number(input.value)) ? null : clamp(Math.floor(Number(input.value)), min, max));

export class Experience {
  constructor(pages, page) {
    this.page = page;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVED)); } catch { /* estropeado: se empieza de cero */ }
    this.st = { level: null, hero: null, job: null, cls: saved?.adventurer ? "adventurer" : "sword", zone: null, bonus: {}, gear: {}, need: {}, others: [], party: null, together: true, maps: [], ...saved };
    delete this.st.adventurer; // lo que se guardaba antes de poder elegir la clase
    this.pages = pages;
    pages.add("experiencia", { box: page, open: () => this.open() });
  }

  save() { try { localStorage.setItem(SAVED, JSON.stringify(this.st)); } catch { /* sin sitio: se queda sin guardar */ } }

  async open() {
    if (this.cards) return true;
    try { [this.maps, this.mobs, this.effects] = await Promise.all([loadMaps(), loadMonsters(), loadEffects()]); await localReady; } catch (e) {
      this.page.replaceChildren(...failed("Experiencia", `${e.message} Sal de esta página y vuelve a entrar.`));
      return true;
    }
    this.st.maps = this.st.maps.filter(({ id }) => this.maps.byId.get(id)?.mobs.length);
    this.cards = new Map();
    this.cardBox = el("div", { class: "xp-maps" });
    this.totalBox = el("div", { class: "sl-scroll" });
    const picker = new MapPicker({ id: "xpMaps", maps: this.maps, mobs: this.mobs, usable: (map) => map.mobs.length, picked: this.st.maps.map(({ id }) => id), onChange: (ids) => this.setMaps(ids) });
    this.bonus = new BonusPane({ gear: this.st.gear, more: this.st.bonus, effects: this.effects, field: this.field.bind(this), onChange: () => this.update() });
    this.page.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Experiencia" })),
      el("div", { class: "xp-top" }, this.playerPane(), el("div", { class: "xp-side" }, this.zonePane(), this.groupPane())), this.bonus.box, pane("Mapas que vas a farmear", picker.box), this.cardBox, this.totalPane());
    this.setMaps(this.st.maps.map(({ id }) => id));
    return true;
  }

  // Un campo de número que guarda lo que se escribe y vuelve a echar las cuentas.
  field(label, value, set, { max, min = 0, placeholder = "", width } = {}) {
    const input = el("input", { type: "number", min, max, step: 1, placeholder, "aria-label": label, value: value ?? "", style: width ? `width:${width}px` : null,
      oninput: () => { set(numberOf(input, max, min)); this.update(); },
      onblur: () => { const n = numberOf(input, max, min); input.value = n ?? ""; } });
    return input;
  }

  playerPane() {
    const { st } = this;
    this.needInputs = {};
    this.multTexts = {};
    const row = (key, name, at) => {
      const need = this.field(`Experiencia que pide tu nivel: ${name}`, st.need[key], (n) => { st.need[key] = n || undefined; }, { max: 1e13, width: 140 });
      this.needInputs[key] = need;
      const level = this.field(name, st[at], (n) => { st[at] = n; st.need[key] = undefined; need.value = ""; }, { max: MAX[at], min: at === "hero" ? 0 : 1 });
      return el("tr", {}, el("th", { text: name }), el("td", {}, level),
        el("td", {}, this.multTexts[key] = el("b", { class: "xp-mult" })), el("td", {}, need));
    };
    return pane("Tu personaje",
      this.tabs("Clase", CLASSES, () => st.cls, (id) => { st.cls = id; st.need.job = undefined; this.needInputs.job.value = ""; }),
      el("div", { class: "sl-scroll" }, el("table", { class: "sl-table xp-player" },
        el("thead", {}, el("tr", {}, ["", "Nivel", "Bonos", "Pide para subir"].map((text) => el("th", { text })))),
        el("tbody", {}, row("xp", "Nivel", "level"), row("hero", "Nivel de héroe", "hero"), row("job", "Profesión", "job")))),
      el("div", { class: "small muted", text: "Todo es opcional. Sin tu nivel se ven las cantidades, pero no los porcentajes ni lo que se pierde por diferencia de nivel. Si lo que pide tu nivel no es lo que ves en el juego, escríbelo tú." }));
  }

  // Una fila de botones de la que siempre hay uno elegido.
  tabs(label, list, get, set) {
    const buttons = list.map(([id, text]) => el("button", { type: "button", class: "av-tab", text, onclick: () => { set(id); show(); this.update(); } }));
    const show = () => list.forEach(([id], i) => { const on = id === get(); buttons[i].classList.toggle("on", on); buttons[i].setAttribute("aria-pressed", String(on)); });
    show();
    return el("div", { class: "av-tabs", role: "group", "aria-label": label }, buttons);
  }

  zonePane() {
    const { st } = this;
    this.zoneText = el("div", { class: "small muted" });
    return pane("Tipo de mapa", this.tabs("Tipo de mapa", [[null, "Automático"], ...ZONES], () => st.zone, (id) => { st.zone = id; }), this.zoneText);
  }

  groupPane() {
    const { st } = this;
    const members = el("div", { class: "xp-members" });
    const bonus = this.field("Bono del grupo, en %", st.party, (n) => { st.party = n; }, { max: 1000 });
    this.partyInput = bonus;
    const bonusRow = el("label", { class: "xp-line" }, "Bono del grupo (%)", bonus);
    const size = el("div", { class: "av-tabs", role: "group", "aria-label": "Cuántos sois" });
    const show = () => {
      size.replaceChildren(...["Solo", "2", "3"].map((text, n) => el("button", { type: "button", class: `av-tab${n === st.others.length ? " on" : ""}`, "aria-pressed": String(n === st.others.length), text,
        onclick: () => { st.others = Array.from({ length: n }, (_, i) => st.others[i] || {}); st.party = null; bonus.value = ""; show(); this.update(); } })));
      members.replaceChildren(...st.others.map((m, i) => el("div", { class: "xp-line" }, el("span", { text: `Compañero ${i + 1}` }),
        el("label", {}, "Nivel", this.field(`Nivel del compañero ${i + 1}`, m.level, (n) => { m.level = n; }, { max: MAX.level, min: 1 })),
        el("label", {}, "Héroe", this.field(`Nivel de héroe del compañero ${i + 1}`, m.hero, (n) => { m.hero = n; }, { max: MAX.hero })))));
      bonusRow.classList.toggle("hidden", !st.others.length);
    };
    show();
    this.shareText = el("div", { class: "small muted" });
    return pane("Grupo", size, members, bonusRow, this.shareText);
  }

  totalPane() {
    const { st } = this;
    const way = (together, text) => {
      const input = el("input", { type: "radio", name: "xpWay", onchange: () => { st.together = together; this.update(); } });
      input.checked = st.together === together;
      return el("label", { class: "op-check" }, input, text);
    };
    this.ways = el("div", { class: "bn-bar", role: "group", "aria-label": "Cómo repartir el tiempo" }, way(true, "Rotando: una hora entre todos los mapas"), way(false, "Por separado: una hora en cada mapa"));
    return pane("Total", this.ways, this.totalBox, el("div", { class: "small muted", text: "Es lo máximo que puedes sacar sin parar. En el Acto 4 cambia mucho según haya calor o no: márcalo en tus bonos." }));
  }

  setMaps(ids) {
    this.st.maps = ids.map((id) => this.st.maps.find((m) => m.id === id) || { id, groups: GROUPS, seconds: SECONDS, width: WIDTH, steps: [] });
    for (const id of [...this.cards.keys()]) if (!ids.includes(id)) this.cards.delete(id);
    for (const entry of this.st.maps) if (!this.cards.has(entry.id)) this.cards.set(entry.id, new MapCard(this, entry, this.maps.byId.get(entry.id)));
    this.cardBox.replaceChildren(...this.st.maps.map(({ id }) => this.cards.get(id).box));
    this.update();
  }

  get player() {
    const { st } = this;
    return { level: st.level, hero: st.hero, job: st.job, mult: this.bonus.mult(false), multAlive: this.bonus.mult(true), heat: st.gear.heat, boss: st.gear.boss, others: st.others, party: st.party ?? undefined };
  }

  // Lo que pide el nivel de cada tipo; 0 si no se ha dicho el nivel o no se sabe.
  get needs() {
    const { st } = this;
    const adventurer = st.cls === "adventurer";
    const known = { xp: st.level ? xpNeed(st.level) : 0, hero: st.hero != null ? heroNeed(st.hero) : 0, job: st.job ? jobNeed(st.job, adventurer) : 0 };
    for (const [key, , at] of KINDS) this.needInputs[key].placeholder = known[key] ? fmt.format(known[key]) : st[at] == null ? "" : st[at] >= (at === "job" && adventurer ? ADVENTURER_JOB : MAX[at]) ? "Nivel máximo" : "Sin dato";
    return Object.fromEntries(KINDS.map(([key]) => [key, st.need[key] || known[key]]));
  }

  update() {
    const { st } = this;
    const cards = st.maps.map(({ id }) => this.cards.get(id));
    for (const card of cards) card.rules = rulesOf(st.zone, card.own);
    const zones = st.zone ? [st.zone] : ZONES.map(([id]) => id).filter((id) => cards.some((card) => zoneOf(card.own) === id));
    const only = zones.length === 1 ? zones[0] : null; // con un solo tipo, los bonos de arriba son los suyos
    this.bonus.setContext({ cls: st.cls, land: only, fixed: !!st.zone });
    const { player } = this;
    const mult = only === "alive" ? player.multAlive : player.mult;
    const entries = cards.map((card) => card.entryFor(player));
    const needs = this.needs;
    for (const [key] of KINDS) this.multTexts[key].textContent = `${mult[key] < 1 ? "−" : "+"}${percent(Math.abs(mult[key] - 1) * 100)}`;
    this.zoneText.textContent = zoneNote(st.zone, zones, player);
    this.partyInput.placeholder = only === "alive" ? "0" : String(only === "act4" || only === "dead" ? PARTY_LAND.xp[st.others.length] : PARTY_BONUS[st.others.length]);
    const { maps, total, hours } = gainOf(entries, st.together);
    this.shareText.textContent = shareNote(zones, player);
    cards.forEach((card, i) => card.show(maps[i], needs, st.together && cards.length > 1));
    this.ways.classList.toggle("hidden", cards.length < 2);
    this.totalBox.replaceChildren(!total.kills ? el("div", { class: "muted", text: cards.length ? "Marca los monstruos que vas a matar en cada mapa." : "Elige los mapas que vas a farmear." })
      : gainTable([...(cards.length > 1 ? cards.map((card, i) => [card.map.name, maps[i]]) : []), [hours > 1 ? `Total en ${hours} horas` : "Total en una hora", total]], needs));
    this.save();
  }
}

// Lo que cambia en el tipo de mapa elegido. zones: los que hay, si es automático.
function zoneNote(zone, zones, { heat, boss }) {
  const king = boss ? "Con el jefe del reino, ×3." : "Si está el jefe del reino, márcalo en tus bonos: ×3.";
  return {
    low: "Sin experiencia de héroe.",
    act4: `${heat ? "Con calor, la experiencia va entera." : "Sin calor, la experiencia se queda en ×0,2 y la de profesión en ×0,5: si lo hay, márcalo en tus bonos."} En grupo solo cuenta el nivel, no el de héroe.`,
    high: "También dan experiencia de héroe, y la experiencia baja si le sacas al monstruo más de 10 niveles, en vez de 5.",
    dead: `En grupo solo cuenta el nivel, no el de héroe. ${king}`,
    alive: `Cuentan las bendiciones de este reino y en grupo no se reparte la experiencia. ${king}`,
  }[zone] || `Cada mapa usa las reglas que le tocan.${zones.length ? ` Ahora: ${zones.map((id) => ZONES.find(([z]) => z === id)[1]).join(", ")}.` : ""}`;
}

// Lo que te llevas en grupo en cada tipo de mapa.
function shareNote(zones, player) {
  if (!player.others.length) return "Sin grupo te llevas toda la experiencia.";
  const said = (id) => {
    const land = id === "low" || id === "high" ? null : id;
    const [xp, job] = ["xp", "job"].map((key) => percent(shareIn(land, player, key) * 100));
    return xp === job ? `el ${xp}` : `el ${xp} (de profesión, el ${job})`;
  };
  const list = zones.length ? zones : ["low"];
  const same = list.every((id) => said(id) === said(list[0]));
  return same ? `Te llevas ${said(list[0])} de la experiencia de cada monstruo.` : `De la experiencia de cada monstruo te llevas: ${list.map((id) => `${ZONES.find(([z]) => z === id)[1]}, ${said(id)}`).join("; ")}.`;
}

// Una fila por mapa: lo que se gana de cada tipo y qué parte del nivel es. La última es el total.
function gainTable(rows, needs) {
  const cell = (gain, need) => el("td", {}, el("b", { text: whole(gain) }), need ? el("div", { class: "xp-percent", text: `+${percent(gain / need * 100)}` }) : null);
  return el("table", { class: "sl-table xp-gain" },
    el("thead", {}, el("tr", {}, ["", "Monstruos", ...KINDS.map(([, name]) => name)].map((text) => el("th", { text })))),
    el("tbody", {}, rows.map(([name, gain]) => el("tr", {}, el("th", { text: name }), el("td", { text: whole(gain.kills) }), KINDS.map(([key]) => cell(gain[key], needs[key]))))));
}

// Un mapa de los elegidos: su dibujo, donde se marca la ruta, y la lista de sus monstruos.
class MapCard {
  constructor(page, entry, map) {
    this.page = page;
    this.entry = entry;
    this.map = map;
    this.tool = "zone";
    this.off = false;
    const act = actOf(map.id);
    const land = map.id === DEAD ? "dead" : ALIVE.includes(map.id) ? "alive" : act === "Acto 4" ? "act4" : null;
    const heroMap = HERO_ACTS.test(act) || map.mobs.some(([id]) => page.mobs.byId.get(id).hero);
    this.own = { land, heroMap, late: heroMap && land !== "alive" }; // las reglas del mapa; rules, las que se usan
    this.rules = this.own;
    this.kinds = map.mobs.map(([id, count, spots], m) => ({ m, mob: page.mobs.byId.get(id), count, lost: count - spots.length / 2, spots }))
      .sort((a, b) => a.mob.level - b.mob.level || a.mob.hero - b.mob.hero || byName.compare(a.mob.name, b.mob.name));
    this.build();
  }

  build() {
    const { map, entry } = this;
    this.kinds.forEach((kind, i) => {
      kind.color = colorOf(i);
      kind.dots = dots(map, kind.spots, kind.color);
      kind.layer = el("div", { class: "mp-layer xp-layer" }, kind.dots);
    });
    this.art = svg("svg", { viewBox: `0 0 ${map.width} ${map.height}`, class: "xp-art", "aria-hidden": "true" });
    this.picture = mapEl(map, 620, this.art, ...this.kinds.map(({ layer }) => layer));
    this.picture.classList.add("xp-draw");
    this.listen();

    const tools = [["zone", "Rodear una zona"], ["path", "Trazar un recorrido"]].map(([tool, text]) => el("button", { type: "button", class: "av-tab", text, onclick: () => { this.tool = tool; showTools(); } }));
    const width = el("input", { type: "range", min: 4, max: 60, step: 1, value: entry.width, "aria-label": "Ancho del recorrido", oninput: () => {
      entry.width = Number(width.value);
      const last = entry.steps.at(-1);
      if (last?.a === "path") last.w = entry.width; // se sigue ajustando el recorrido recién trazado
      this.changed();
    } });
    const widthRow = el("label", { class: "op-check" }, "Ancho", width);
    const showTools = () => {
      tools.forEach((button, i) => { const on = (i === 0) === (this.tool === "zone"); button.classList.toggle("on", on); button.setAttribute("aria-pressed", String(on)); });
      widthRow.classList.toggle("hidden", this.tool !== "path");
    };
    showTools();
    const off = el("input", { type: "checkbox", onchange: () => { this.off = off.checked; } });
    this.wipe = el("button", { type: "button", text: "Limpiar", title: "Quita todo lo marcado en este mapa", onclick: () => this.add({ a: "all", on: false }) });
    this.undo = el("button", { type: "button", text: "Deshacer", onclick: () => { entry.steps.pop(); this.changed(); } });

    const rows = this.kinds.map((kind) => this.row(kind));
    const number = (label, key, max) => el("label", { class: "xp-line" }, label, this.page.field(`${label}: ${map.name}`, entry[key], (n) => { entry[key] = n ?? 0; }, { max }));
    this.result = el("div", { class: "xp-result" });
    const side = el("div", { class: "mp-side" },
      el("div", { class: "bn-bar" }, ...tools, widthRow, el("label", { class: "op-check" }, off, "Quitar en vez de marcar"), this.wipe, this.undo), this.picture,
      el("div", { class: "small muted", text: "Dibuja sobre el mapa con el botón pulsado. Para marcar o quitar un solo monstruo, pulsa su punto." }));
    side.style.setProperty("--w", this.picture.style.width);
    this.box = pane(map.name, el("div", { class: "mp-layout" }, side,
      el("div", { class: "mp-legend" },
        el("div", { class: "row" }, el("button", { type: "button", text: "Marcar todos", onclick: () => this.add({ a: "all", on: true }) })),
        el("div", {}, rows),
        el("div", { class: "xp-pace" }, number("Grupos por vuelta", "groups", 50), number("Segundos por grupo", "seconds", 3600)),
        this.result)));
  }

  row(kind) {
    const { mob, m, lost, layer, color } = kind;
    kind.check = el("input", { type: "checkbox", "aria-label": `Marcar todos: ${mob.name}`, onchange: () => this.add({ a: "mob", m, on: kind.check.checked }) });
    kind.text = el("span", { class: "mp-count" });
    kind.info = el("span", { class: "muted small" });
    if (lost) kind.extra = el("input", { type: "number", min: 0, max: lost, step: 1, "aria-label": `${mob.name}: cuántos de los que no están en el mapa`, oninput: () => this.add({ a: "extra", m, n: numberOf(kind.extra, lost) ?? 0 }) });
    return el("div", { class: "xp-mob", onpointerenter: () => layer.classList.add("hot"), onpointerleave: () => layer.classList.remove("hot") },
      el("label", {}, kind.check, el("span", { class: "mp-swatch", style: `background:${color}` }), el("span", { class: "xp-face" }, pictureEl(this.page.mobs, mob, 34)),
        el("span", { class: "xp-mob-text" }, el("span", { text: mob.name }), kind.info), kind.text),
      lost ? el("label", { class: "small muted xp-lost" }, `Sin sitio conocido: ${lost}. Cuento con`, kind.extra) : null);
  }

  add(step) {
    const { steps } = this.entry;
    const last = steps.at(-1);
    if (step.a === "extra" && last?.a === "extra" && last.m === step.m) last.n = step.n;
    else steps.push(step);
    this.changed();
  }

  changed() { this.page.update(); }

  // Dibujar con el ratón o el dedo: un trazo marca lo que pilla y una pulsación cambia el punto que haya debajo.
  listen() {
    const { map, picture } = this;
    const at = (e) => {
      const r = picture.getBoundingClientRect();
      return { px: e.clientX - r.left, py: e.clientY - r.top, x: clamp((e.clientX - r.left) / r.width, 0, 1) * map.width, y: clamp((e.clientY - r.top) / r.height, 0, 1) * map.height, zoom: r.width / map.width };
    };
    const round = (n) => Math.round(n * 10) / 10;
    let start = null, points = null, drawn = null;
    const stop = () => { drawn?.remove(); start = points = drawn = null; };
    picture.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      e.preventDefault();
      picture.setPointerCapture(e.pointerId);
      start = at(e);
      points = [round(start.x), round(start.y)];
    });
    picture.addEventListener("pointermove", (e) => {
      if (!start) return;
      const p = at(e);
      if (!drawn && Math.hypot(p.px - start.px, p.py - start.py) < TAP) return;
      if (Math.hypot(p.x - points.at(-2), p.y - points.at(-1)) >= 1.5) points.push(round(p.x), round(p.y));
      drawn?.remove();
      drawn = this.stroke({ a: this.tool, p: points, w: this.entry.width, off: this.off });
      this.art.append(drawn);
    });
    picture.addEventListener("pointerup", (e) => {
      if (!start) return;
      const p = at(e), list = points, line = !!drawn;
      stop();
      if (!line) this.tap(p);
      else if (list.length >= (this.tool === "zone" ? 6 : 4)) this.add(this.tool === "zone" ? { a: "zone", p: list, off: this.off } : { a: "path", p: list, w: this.entry.width, off: this.off });
    });
    picture.addEventListener("pointercancel", stop);
  }

  tap({ x, y, zoom }) {
    let best = null;
    for (const { m, spots } of this.kinds) for (let i = 0; i < spots.length; i += 2) {
      const far = Math.hypot(spots[i] - x, spots[i + 1] - y) * zoom;
      if (far <= NEAR && (!best || far < best.far)) best = { far, m, i };
    }
    if (!best) return;
    const spots = this.map.mobs[best.m][2];
    this.add({ a: "dot", m: best.m, x: spots[best.i], y: spots[best.i + 1], on: !this.picked[best.m].on[best.i / 2] });
  }

  stroke({ a, p, w, off }) {
    const pairs = p.reduce((text, n, i) => text + (i ? i % 2 ? "," : " " : "") + n, "");
    return a === "zone" ? svg("polygon", { points: pairs, class: off ? "xp-zone off" : "xp-zone" }) : svg("polyline", { points: pairs, class: off ? "xp-path off" : "xp-path", "stroke-width": w });
  }

  // La zona marcada, toda del mismo color. Lo que se quita después se recorta de lo que ya había.
  marked() {
    const { map, entry } = this;
    const from = entry.steps.findLastIndex(({ a }) => a === "all") + 1;
    let area = svg("g", {}), cut = null, cuts = 0, any = false;
    for (const step of entry.steps.slice(from).filter(isStroke)) {
      if (!step.off) { cut = null; any = true; area.append(this.stroke(step)); continue; }
      if (!any) continue;
      if (!cut) {
        const id = `xpCut${map.id}-${++cuts}`;
        cut = svg("mask", { id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: map.width, height: map.height });
        cut.append(svg("rect", { width: map.width, height: map.height, fill: "#fff" }));
        const rest = svg("g", {}), inner = svg("g", { mask: `url(#${id})` });
        inner.append(area);
        rest.append(cut, inner);
        area = rest;
      }
      cut.append(this.stroke(step));
    }
    area.setAttribute("class", "xp-marked");
    return area;
  }

  // Lo que hace falta para las cuentas; de paso se pone al día lo marcado.
  entryFor(player) {
    const { entry, map } = this;
    this.picked = pickedOf(map, entry.steps);
    this.art.replaceChildren(this.marked());
    this.undo.disabled = !entry.steps.length;
    this.wipe.disabled = !this.picked.some(countOf) && !entry.steps.some(isStroke);
    const mobs = [];
    for (const kind of this.kinds) {
      const { mob, m, count } = kind;
      const state = this.picked[m], n = countOf(state);
      const kill = killOf(mob, player, this.rules);
      kind.dots.forEach((dot, i) => dot.classList.toggle("on", state.on[i]));
      kind.check.checked = n === count;
      kind.check.indeterminate = n > 0 && n < count;
      kind.text.textContent = `${n} / ${count}`;
      if (kind.extra && document.activeElement !== kind.extra) kind.extra.value = String(state.extra);
      const less = [kill.gap < 1 ? `${percent(kill.gap * 100)} por tu nivel` : "", this.rules.heroMap && kill.heroGap < 1 ? `héroe al ${percent(kill.heroGap * 100)} por tu nivel de héroe` : ""].filter(Boolean);
      kind.info.textContent = [mobLevel(mob), `${whole(kill.xp)} EXP`, ...(this.rules.heroMap ? [`${whole(kill.hero)} de héroe`] : []), `${whole(kill.job)} de profesión`, `reaparece en ${time(mob.respawn)}`, ...less].join(" · ");
      if (n) mobs.push({ mob, count: n, kill });
    }
    return { work: entry.groups * entry.seconds, mobs };
  }

  show(gain, needs, rotating) {
    const work = this.entry.groups * this.entry.seconds;
    this.result.replaceChildren(...(!gain.kills ? [el("div", { class: "muted", text: "Marca algún monstruo para ver cuánto da." })] : [
      el("div", { class: "small", text: `${time(work)} en matar lo marcado. ${rotating ? `La vuelta a todos los mapas dura ${time(gain.lap)}` : `Cada vuelta dura ${time(gain.lap)}${gain.lap > work ? ", lo que tardan en volver a salir" : ""}`}: ${plural(Number((3600 / gain.lap).toFixed(1)), "vuelta", "vueltas")} a la hora.` }),
      el("div", { class: "sl-scroll" }, gainTable([[rotating ? "En la hora de rotación" : "En una hora", gain]], needs))]));
  }
}
