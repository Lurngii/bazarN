// Los bonos de experiencia: lo que suma cada objeto, título y efecto, cómo se juntan y el desplegable donde se marca lo que se tiene.
// Valores y cuentas contrastados con la calculadora de nosapki.com/es/calculators/exp.
import { el, fmt, iconEl, itemInfo } from "./bazar.js";
import { smallIcon } from "./efectos.js";

// Lo que se lleva puesto, uno de cada: [clave, nombre, [[objeto, % de nivel y profesión, % de héroe]]].
const WORN = [
  ["hat", "Sombrero", [[4344, 5, 0], [8795, 5, 3]]],
  ["face", "Accesorio", [[4609, 0, 5], [4610, 0, 5]]],
  ["charm", "Amuleto", [[4052, 10, 0], [4053, 15, 0], [4057, 15, 0], [4993, 15, 0], [4357, 20, 0], [4361, 40, 0]]],
  ["suit", "Disfraz", [[4829, 0, 15], [4402, 0, 15], [4553, 0, 0], [4577, 0, 15], [4604, 0, 0], [4660, 0, 10], [4679, 0, 0], [4785, 0, 10], [4789, 0, 10], [4787, 0, 10], [4791, 0, 10], [8518, 0, 0], [8564, 0, 0], [8680, 0, 0], [8707, 0, 0], [8757, 0, 0], [8860, 0, 20], [8884, 0, 0], [8928, 0, 0]]],
  ["head", "Gorro de disfraz", [[4827, 0, 15], [4401, 0, 15], [4555, 0, 10], [4579, 10, 13], [4606, 0, 15], [4616, 10, 0], [4681, 10, 10], [4793, 0, 0], [4797, 0, 0], [4795, 0, 0], [4799, 0, 0], [8520, 0, 0], [8566, 0, 20], [8682, 0, 0], [8709, 0, 0], [8759, 0, 0], [8862, 0, 0], [8886, 0, 0], [8930, 0, 0], [4429, 0, 10], [4527, 0, 0]]],
  ["wings", "Alas de disfraz", [[4531, 0, 0], [4557, 0, 0], [4608, 0, 0], [4683, 0, 0], [8568, 0, 0], [8888, 0, 0]]],
  ["skin", "Aspecto de arma", [[8546, 0, 3], [8598, 5, 0], [8699, 5, 0], [8867, 8, 0], [8919, 0, 8]]], // los de las demás clases suman lo mismo: se guarda siempre la espada
  ["mini", "Minimascota", [[8693, 5, 0], [8788, 5, 3], [8907, 5, 5]]],
];
// Los títulos llevan además lo que es para el nivel sin la profesión y lo que es solo para la profesión.
const TITLES = [[9326, 0, 0, 10, 0], [9325, 0, 0, 5, 0], [13038, 0, 0, 3, 0], [9324, 0, 0, 2, 0], [9328, 0, 0, 0, 10], [9327, 0, 0, 0, 5], [9354, 0, 0, 0, 2], [9488, 3, 0], [13072, 0, 12], [9331, 0, 10], [9330, 0, 5], [13054, 0, 5], [13053, 0, 5], [13052, 0, 5], [9329, 0, 2]];
// Lo que añade llevar el conjunto entero: [objetos, % de nivel y profesión, % de héroe].
const SETS = [
  [[4553, 4555, 4557], 0, 20], [[4604, 4606, 4608], 0, 15], [[4660, 4616], 0, 20], [[4679, 4681, 4683], 0, 30],
  [[4785, 4793], 0, 30], [[4789, 4797], 0, 30], [[4787, 4795], 0, 30], [[4791, 4799], 0, 30], [[8518, 8520], 30, 0], [[8564, 8566, 8568], 0, 30],
  [[8680, 8682], 0, 55], [[8707, 8709], 0, 55], [[8757, 8759], 0, 60], [[8860, 8862], 0, 50], [[8884, 8888], 0, 50], [[8886, 8888], 0, 20], [[8928, 8930], 0, 80], [[4527, 4531], 0, 20],
];
export const CLASSES = [["adventurer", "Aventurero"], ["sword", "Espadachín"], ["archer", "Arquero"], ["mage", "Mago"], ["martial", "Artista marcial"]];
// El mismo aspecto para cada clase, en el orden de CLASSES y sin el aventurero, que no puede llevarlos.
const SKINS = { 8546: [8546, 8550, 8552, 8548], 8598: [8598, 8602, 8604, 8600], 8699: [8699, 8701, 8703, 8705], 8867: [8867, 8869, 8871, 8873], 8919: [8919, 8921, 8923, 8925] };
const SKIN_NAMES = { 8546: "De chocolate dulce", 8598: "Láser", 8699: "Florido", 8867: "Del Guardián del Zodíaco", 8919: "Del Rey de las Nieves" };
const GEM = 146; // la bendición de la Gema del Alma: solo para la profesión y con la especialista puesta
// Los efectos que no pueden estar a la vez van en el mismo grupo: [[efecto, % de nivel y profesión, % de héroe]].
// Las bendiciones con apartado propio: de cada uno, solo una activa a la vez.
const BLESSINGS = [
  ["Pociones de experiencia", [[114, 30, 0], [119, 20, 0], [95, 10, 0], [868, 25, 0], [874, 25, 0]]], // los platos sustituyen a la poción
  ["Saciedad", [[861, 2, 0], [862, 4, 0], [863, 8, 0]]],
  ["Bendiciones de mascota", [[937, 0, 7], [840, 0, 5], [842, 0, 2], [4319, 0, 15], [4456, 0, 15], [4080, 0, 10], [4136, 0, 10], [4241, 0, 10], [1458, 0, 7], [647, 0, 5], [4030, 0, 5], [4076, 0, 5], [4244, 0, 5], [4079, 0, 3]]],
  ["Bendiciones de evento", [[330, 30, 0], [331, 10, 0], [163, 10, 0], [107, 10, 0], [168, 10, 0], [375, 10, 0]]], // que solo valga una lo supone el usuario
  ["Bendiciones de alas", [[4121, 10, 0], [4183, 10, 0], [4234, 10, 0], [4333, 15, 0], [4433, 0, 10]]],
  ["Flor de Sonido", [[378, 5, 0], [379, 10, 0]]],
];
const EFFECTS = [
  [[121, 100, 0]], [[360, 10, 0]], // el 360 no cuenta para la profesión
  [[319, 5, 0]], [[325, 10, 0]], [[713, 3, 0]],
];
const CLASH = [325, 330, 331]; // estos tampoco pueden estar a la vez, aunque vayan en apartados distintos
const rivalsOf = (id, list) => [...list.map(([v]) => v), ...(CLASH.includes(id) ? CLASH : [])];
const ONLY_LEVEL = 360;
// Los que solo cuentan en el Reino de los Vivos. Las dos primeras no pueden estar a la vez.
const ALIVE = [[[1427, 20, 0], [1431, 10, 0]], [[1425, 0, 20]]];
// Estos dos no suman: multiplican. [efecto, por cuánto la de nivel y profesión, % de héroe, que sí se suma]
const ARTS = [[684, 2, 0], [1424, 1, 75]];
const RANKS = ["F", "E", "D", "C", "B", "A", "S"];
const up = (...list) => list.map((n) => [0, n]);
// Los compañeros con especialista: [efecto del rango F, nombre, [[% de nivel y profesión, % de héroe] por rango], su tarjeta].
const MATES = [
  [3000, "Princesita Venus", [[5, 0], [7, 0], [9, 0], [11, 0], [13, 0], [15, 0], [20, 0]], 4825],
  [3021, "Amora", [[3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [10, 0], [15, 0]], 4413],
  [3014, "Aprendiz de maga Yuna", [[2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7], [10, 10]], 4405],
  [3049, "Prototipo de Halitus", [[4, 2], [5, 3], [6, 4], [7, 5], [8, 6], [10, 8], [15, 10]], 8515],
  [3042, "Halitus-15", up(1, 2, 3, 4, 6, 9, 12), 8513],
  [3028, "Perti Unala", up(5, 7, 9, 11, 13, 15, 20), 4446],
  [3035, "Akenatón", up(5, 7, 9, 11, 13, 15, 20), 4547],
  [3091, "Dama vampírica Marie", up(5, 7, 9, 11, 13, 15, 20), 8718],
  [3056, "Arquera elfa Silvana Forga", up(5, 7, 9, 11, 13, 17, 25), 8571],
  [3126, "Amazona véspida Feraspa", up(5, 7, 9, 11, 13, 18, 25), 8796],
  [3007, "Ragnar, guerrero óseo", up(1, 3, 5, 7, 9, 11, 15), 4326],
  [3161, "Nezarun benevolente", up(5, 7, 9, 11, 13, 20, 30), 8877],
];
const MEDAL = 5655;
const BOOKS = [[5, "Nivel 1: +5 %"], [10, "Nivel 2: +10 %"]];
const FAMILY = [["xp5", "Experiencia +5 %", 5, 0], ["xp3", "Experiencia +3 %", 3, 0], ["hero3", "Experiencia de héroe +3 %", 0, 3]]; // solo para el nivel, no para la profesión
// Lo que multiplica tener fuera la mascota y el compañero: PETS[mascota][compañero].
const PETS = { "": { "": 1, on: 1.0625, off: 1.0625 }, on: { "": 1.045, on: 1.08, off: 0.88 }, off: { "": 0.95, on: 1, off: 0.8 } };
const PET_STATES = [["", "No llevo"], ["on", "Activa"], ["off", "Derrotada"]], MATE_STATES = [["", "No llevo"], ["on", "Activo"], ["off", "Derrotado"]];
const MAX_SHELL = 22, MAX_FAIRY = 13, MAX_SP = 99, SP_HALF = 20;

// Por cuánto se multiplica cada experiencia con todo lo marcado: { xp, hero, job }. more: lo que se añade a mano, en %: { xp, hero, job }. alive: si es en el Reino de los Vivos.
// Los bonos se suman entre sí; el arte marcial, la mascota y el evento multiplican. La de héroe lleva lo mismo que la de nivel y, encima, lo suyo.
export function multOf(gear, more = {}, alive = false) {
  let both = 0, level = 0, job = 0, hero = more.hero || 0;
  const add = (list, id) => { const row = list.find(([v]) => v === id); if (row) { both += row[1]; hero += row[2]; level += row[3] || 0; job += row[4] || 0; } };
  for (const [key, , list] of WORN) add(list, gear[key]);
  for (const [items, a, b] of SETS) if (items.every((v) => WORN.some(([key]) => gear[key] === v))) { both += a; hero += b; }
  add(TITLES, gear.title);
  for (const list of [...EFFECTS, ...BLESSINGS.map(([, rows]) => rows), ...(alive ? ALIVE : [])]) for (const row of list) if (gear.fx?.includes(row[0])) {
    if (row[0] === ONLY_LEVEL) level += row[1]; else add([row], row[0]);
  }
  const rank = MATES.find(([id]) => id === gear.mate)?.[2][gear.rank ?? RANKS.length - 1];
  if (rank) { both += rank[0]; hero += rank[1]; }
  for (const [key, , a, b] of FAMILY) if (gear.family?.includes(key)) { level += a; hero += b; }
  both += (gear.medal ? 10 : 0) + (gear.book || 0) + (gear.fairyXp || 0);
  hero += gear.fairyHero || 0;
  const gem = gear.sp && gear.fx?.includes(GEM) ? 50 : 0;
  const art = ARTS.find(([id]) => id === gear.art);
  if (art) hero += art[2];
  const all = (art?.[1] || 1) * (1 + (gear.event || 0) / 100);
  const xp = (1 + (both + level + (gear.shellXp || 0) + (more.xp || 0)) / 100) * all * PETS[gear.pet || ""][gear.partner || ""];
  return {
    xp, hero: xp * (1 + hero / 100),
    // Con la especialista puesta la profesión solo se lleva la mitad, y nada hasta que la especialista llega al nivel 20.
    job: (1 + (both + gem + job + (gear.shellJob || 0) + (more.job || 0)) / 100) * all * (gear.sp ? (gear.sp < SP_HALF ? 0 : 0.5) : 1),
  };
}

export const multText = (n) => `×${fmt.format(Math.round(n * 1000) / 1000)}`;
const gives = (a, b, level = 0, job = 0) => [a ? `+${a} %` : "", b ? `héroe +${b} %` : "", level ? `nivel y héroe +${level} %` : "", job ? `profesión +${job} %` : ""].filter(Boolean).join(" · ") || "Solo con su conjunto";

// El desplegable. gear: lo marcado, que se cambia aquí; more: lo que se añade a mano; field: crea una casilla de número (la de la página).
export class BonusPane {
  constructor({ gear, more, effects, field, onChange }) {
    this.gear = gear;
    this.more = more;
    this.effects = effects;
    this.field = field;
    this.onChange = onChange;
    this.cls = "sword";
    this.land = null; // el reino o acto con el que se echan las cuentas de arriba
    this.fixed = false; // si se ha elegido a mano y no según cada mapa
    // De lo guardado antes, uno solo de los que no pueden estar a la vez.
    for (const [, list] of BLESSINGS) {
      const on = list.map(([id]) => id).filter((id) => gear.fx?.includes(id));
      if (on.length > 1) gear.fx = gear.fx.filter((id) => !on.slice(1).includes(id));
    }
    this.sum = el("span", { class: "xb-sum" });
    this.body = el("div", { class: "op-body xb-body" });
    this.box = el("details", { class: "op-pane xb" }, el("summary", { class: "op-title" }, "Tus bonos de experiencia: marca todo lo que tienes", this.sum), this.body);
    this.build();
  }

  // Lo que suma todo lo marcado. Un aventurero no lleva ni especialista ni aspecto de arma.
  mult(alive) { return multOf(this.cls === "adventurer" ? { ...this.gear, skin: undefined, sp: undefined } : this.gear, this.more, alive); }

  setContext({ cls, land, fixed }) {
    const rebuild = cls !== this.cls;
    Object.assign(this, { cls, land, fixed });
    if (rebuild) this.build(); else this.refresh();
  }

  // Apaga lo que no cuenta en el tipo de mapa elegido a mano.
  onlyIn(lands, box) { this.marks.push(() => box.classList.toggle("xb-off", this.fixed && !lands.includes(this.land))); return box; }

  build() {
    const { gear } = this;
    const at = CLASSES.findIndex(([id]) => id === this.cls) - 1;
    const looks = (v) => SKINS[v]?.[at] || v;
    this.marks = []; // lo que hay que repasar al cambiar algo
    const fx = (id) => this.effects.byId.get(id);
    const number = (label, key, max, note) => el("label", { class: "xb-number" }, el("span", {}, label, note ? el("span", { class: "small muted", text: note }) : null), this.field(label, gear[key], (n) => { gear[key] = n || undefined; this.refresh(); }, { max, placeholder: "0" }));
    const section = (title, ...children) => el("section", { class: "xb-section" }, el("h3", { text: title }), ...children);

    this.body.replaceChildren(
      el("div", { class: "xb-bar" }, el("span", { class: "small muted", text: "«+5 %» cuenta para el nivel, la profesión y el héroe; «héroe +5 %», solo para el héroe." }),
        el("button", { type: "button", text: "Quitar todo", onclick: () => { for (const key of Object.keys(gear)) delete gear[key]; for (const key of Object.keys(this.more)) delete this.more[key]; this.build(); this.onChange(); } })),
      section("Equipo",
        ...WORN.filter(([key]) => key !== "skin" || at >= 0).map(([key, name, list]) => this.choice(key, name, list.map(([v, a, b]) => ({ id: v, name: SKIN_NAMES[v] || itemInfo(v).n, gives: gives(a, b), icon: () => iconEl(itemInfo(looks(v)).i) })))),
        this.setNote = el("div", { class: "small xb-set" })),
      section("Conchas, hada y especialista",
        el("div", { class: "xb-numbers" }, number("Concha: experiencia de combate", "shellXp", MAX_SHELL, "En %, la mejor de tus dos armas"), number("Concha: experiencia de profesión", "shellJob", MAX_SHELL, "En %, la mejor de tus dos armas"),
          number("Hada: experiencia", "fairyXp", MAX_FAIRY, "En %"), number("Hada: experiencia de héroe", "fairyHero", MAX_FAIRY, "En %"),
          at < 0 ? null : number("Nivel de tu especialista", "sp", MAX_SP, "Vacío si vas sin ella. Con ella puesta, tu profesión gana la mitad, y nada hasta su nivel 20"))),
      section("Título, medalla y libro",
        el("div", { class: "xb-chips" }, TITLES.map(([v, a, b, level, job]) => this.chip("title", v, null, itemInfo(v).n, gives(a, b, level, job)))), // todos tienen el mismo icono
        this.choice("medal", "Medalla", [{ id: true, name: itemInfo(MEDAL).n, gives: gives(10), icon: () => iconEl(itemInfo(MEDAL).i) }]),
        this.pills("book", "Libro de experiencia", [[undefined, "No lo tengo"], ...BOOKS])),
      section("Mascota y compañero",
        this.pills("pet", "Mascota", PET_STATES), this.pills("partner", "Compañero", MATE_STATES),
        this.choice("mate", "Especialista del compañero", MATES.map(([id, name, ranks, card]) => ({ id, name, gives: () => gives(...ranks[gear.rank ?? RANKS.length - 1]), icon: () => iconEl(itemInfo(card).i) }))),
        this.pills("rank", "Rango de su habilidad", RANKS.map((text, i) => [i, text]), RANKS.length - 1)),
      section("Familia", el("div", { class: "xb-chips" }, FAMILY.map(([key, name]) => this.chip("family", key, [key], name)))),
      section("Efectos activos",
        el("div", { class: "xb-chips" }, EFFECTS.flatMap((list) => list.map(([id, a, b]) => this.chip("fx", id, rivalsOf(id, list), fx(id).name, id === ONLY_LEVEL ? gives(0, 0, a) : gives(a, b), smallIcon(this.effects, fx(id), 30)))),
          this.chip("fx", GEM, [GEM], fx(GEM).name, "Profesión +50 %, con la especialista puesta", smallIcon(this.effects, fx(GEM), 30))),
        ...BLESSINGS.flatMap(([title, list]) => [el("h4", { text: `${title} (solo una activa)` }),
          el("div", { class: "xb-chips" }, list.map(([id, a, b]) => this.chip("fx", id, rivalsOf(id, list), fx(id).name, gives(a, b), smallIcon(this.effects, fx(id), 30))))]),
        el("h4", { text: "Arte marcial de Tart Hapendam (solo una activa)" }),
        el("div", { class: "xb-chips" }, ARTS.map(([id, by, b]) => this.chip("art", id, null, fx(id).name.replace(/\.$/, ""), by > 1 ? `×${by}` : gives(0, b), smallIcon(this.effects, fx(id), 30))))),
      this.onlyIn(["alive"], section("Reino de los Vivos",
        el("div", { class: "small muted", text: "Solo cuentan en los mapas de ese reino. Sabiduría de la vida y Conocimiento de la vida no pueden estar a la vez." }),
        el("div", { class: "xb-chips" }, ALIVE.flatMap((list) => list.map(([id, a, b]) => this.chip("fx", id, list.map(([v]) => v), fx(id).name, gives(a, b), smallIcon(this.effects, fx(id), 30))))))),
      section("Evento y mapas especiales",
        el("div", { class: "xb-numbers" }, number("Evento de experiencia", "event", 200, "En %: 100 es el doble")),
        el("div", { class: "xb-chips" }, this.onlyIn(["act4"], this.chip("heat", true, null, "Calor en Glacernon", "Acto 4: sin él, ×0,2 y profesión ×0,5")), this.onlyIn(["dead", "alive"], this.chip("boss", true, null, "Jefe del reino presente", "Reino de la Muerte y de los Vivos: ×3")))),
      section("Otros bonos",
        el("div", { class: "xb-numbers" }, [["xp", "Nivel"], ["hero", "Héroe"], ["job", "Profesión"]].map(([key, name]) => el("label", { class: "xb-number" }, el("span", {}, name, el("span", { class: "small muted", text: "En %, si algo no está arriba" })),
          this.field(`Otros bonos, en %: ${name}`, this.more[key], (n) => { this.more[key] = n || 0; this.refresh(); }, { max: 10000, placeholder: "0" }))))));
    this.refresh();
  }

  // Una fila de iconos de la que se elige uno; al volver a pulsarlo se quita.
  choice(key, label, list) {
    const { gear } = this;
    const said = el("div", { class: "small xb-said" });
    const givesOf = (o) => (typeof o.gives === "function" ? o.gives() : o.gives);
    const buttons = list.map((o) => el("button", { type: "button", class: "xb-slot", "aria-label": o.name, onclick: () => { gear[key] = gear[key] === o.id ? undefined : o.id; this.changed(); } }, o.icon()));
    this.marks.push(() => {
      list.forEach((o, i) => { const on = gear[key] === o.id; buttons[i].classList.toggle("on", on); buttons[i].setAttribute("aria-pressed", String(on)); buttons[i].title = `${o.name}: ${givesOf(o)}`; });
      const mine = list.find((o) => o.id === gear[key]);
      said.replaceChildren(...(mine ? [el("b", { text: mine.name }), ` ${givesOf(mine)}`] : ["Ninguno"]));
    });
    return el("div", { class: "xb-row", role: "group", "aria-label": label }, el("div", { class: "xb-label" }, el("span", { text: label }), said), el("div", { class: "xb-slots" }, buttons));
  }

  // Lo mismo, con texto en vez de iconos.
  pills(key, label, list, start = list[0][0]) {
    const { gear } = this;
    const buttons = list.map(([id, text]) => el("button", { type: "button", class: "av-tab", text, onclick: () => { gear[key] = id === start ? undefined : id; this.changed(); } }));
    const row = el("div", { class: "xb-row", role: "group", "aria-label": label }, el("div", { class: "xb-label" }, el("span", { text: label })), el("div", { class: "av-tabs" }, buttons));
    this.marks.push(() => {
      list.forEach(([id], i) => { const on = (gear[key] ?? start) === (id ?? start); buttons[i].classList.toggle("on", on); buttons[i].setAttribute("aria-pressed", String(on)); });
      if (key === "rank") row.classList.toggle("hidden", !gear.mate);
    });
    return row;
  }

  // Un botón con nombre. rivals: los que se quitan al marcarlo, si se guarda en una lista; null si es el único valor de su clave.
  chip(key, id, rivals, name, text, icon = null) {
    const { gear } = this;
    const on = () => (rivals ? !!gear[key]?.includes(id) : gear[key] === id);
    const button = el("button", { type: "button", class: "xb-chip", onclick: () => {
      const was = on();
      if (!rivals) gear[key] = was ? undefined : id;
      else gear[key] = [...(gear[key] || []).filter((v) => !rivals.includes(v)), ...(was ? [] : [id])];
      this.changed();
    } }, icon, el("span", {}, el("span", { text: name }), text ? el("span", { class: "small xb-gives", text }) : null));
    this.marks.push(() => { button.classList.toggle("on", on()); button.setAttribute("aria-pressed", String(on())); });
    return button;
  }

  changed() { this.refresh(); this.onChange(); }

  refresh() {
    for (const mark of this.marks) mark();
    const { gear } = this;
    const sets = SETS.filter(([items]) => items.every((v) => WORN.some(([key]) => gear[key] === v)));
    const sum = (i) => sets.reduce((n, set) => n + set[i], 0);
    this.setNote.textContent = sets.length ? `Por llevar el conjunto: ${gives(sum(1), sum(2))} más.` : "";
    const m = this.mult(this.land === "alive");
    this.sum.textContent = `Nivel ${multText(m.xp)} · Héroe ${multText(m.hero)} · Profesión ${multText(m.job)}`;
  }
}
