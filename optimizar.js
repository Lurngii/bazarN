// Optimizar: simuladores de mejora y recetas de fabricación, con lo que cuesta cada tirada según NosBazar.
// Los porcentajes y materiales están en datos/optimizacion.json (origen: nosapki.com; las hadas, las conchas y la apuesta, nostar.fr).
// El reparto de opciones del equipo de héroe es el de NosCore (GitHub), ajustado con unos 5.000 anuncios reales.
import { GRADE_COLORS, RARE_COLORS, RARE_NAMES, apiSearch, dbSetting, el, fmt, gradeIndex, iconEl, itemInfo, loadItems, shellText, sleep, orName } from "./bazar.js";
import { parsePrice } from "./avisos.js";
import { Wheel } from "./ruleta.js";
import { EXTRAS, Fairy } from "./hadas.js";
import { SpPoints } from "./puntos.js";
import { Damage } from "./dano.js";
import { Profit } from "./beneficio.js";

const GOLD = 1046;
const SHELL_UNDO = 13447;         // Abrillantador de mejoras de conchas
const SHELL_CLEAN = 13449;        // Limpiador de mejoras de conchas
const PAGE = 30;                  // anuncios por página de NosBazar
const GROUP = 30;                 // materiales que se piden juntos a NosBazar
const RETRIES = 3;                // si NosBazar rechaza una petición
const MAX_PAGES = 10;             // páginas por material: con más ofertas que esas, se usa la última vista
const MAX_ROLLS = 100000;         // tope de tiradas al optimizar «hasta alcanzar»
// En el orden de la ventana del juego, que es también el de los iconos de datos/perfeccion.png. El número, su peso en el sorteo.
const PERFECTION_STATS = [["Ataque", 3], ["Defensa", 3], ["Elemento", 3], ["HP/MP", 3], ["Res. fuego", 1], ["Res. agua", 1], ["Res. luz", 1], ["Res. tinieblas", 1]];

// Almas brillantes y sus equivalentes de dragón (de +0 a +15): con pergamino protector solo se gastan al acertar.
const SOULS = [2283, 2284, 2285, 2511, 2512, 2513];

// states: lo que puede salir, en el orden de los porcentajes. effect: qué pasa con cada uno si nada lo evita
// pityFrom: desde ese nivel cada tirada sin éxito llena una barra (tanto como el % de éxito) y, llena, la siguiente sale segura.
//   up sube, broken queda inutilizado hasta repararlo, lost se pierde, down baja un nivel.
// eventDrops: el resultado que, según los anuncios oficiales, baja con los eventos. No dan cifras: se entiende que el otro no cambia.
// options: objetos que se pueden usar. saves evita ese resultado y se gasta en cada tirada; fixes lo repara y se gasta solo entonces.
const SIMS = {
  sp: {
    menu: "Mejora SP", classes: true, button: "Mejorar", empty: "Elige una tarjeta",
    states: [["Éxito", "ok", "up"], ["Alma destruida", "warn", "broken"], ["Fallo", "bad"]], brokenLabel: "Alma destruida", eventDrops: 1,
    options: [
      { id: "protect", group: "scroll", label: "Pergamino protector", item: (level) => (level < 10 ? 1363 : level < 15 ? 1364 : 9287), saves: 1, spares: SOULS },
      { id: "premium", group: "scroll", label: "Pergamino prémium (mitad de oro, plumas y cristales)", item: (level) => (level < 10 ? 9497 : level < 15 ? 9498 : 9499), saves: 1, half: [GOLD, 2282, 1030], spares: SOULS },
      { id: "revive", label: "Reanimar el alma si se destruye", item: () => 1365, fixes: 1 },
    ],
    note: "Con pergamino protector, hasta +15 los fallos no gastan las almas (ni la piel, la sangre o el corazón de dragón): en varios intentos se cuentan una sola vez. En las SP9 a SP12 y los oficios sí se gastan siempre.",
  },
  perfeccion: {
    menu: "Mejora perfección", classes: true, button: "Perfeccionar", empty: "Elige una tarjeta",
    states: [["Éxito", "ok", "up"], ["Fallo", "bad"]], options: [],
    note: "Las gemas de perfección no se venden en el bazar: escribe tú lo que te cuestan.", noFrostale: true,
  },
  equipo: {
    menu: "Optimización de equipo", button: "Optimizar", empty: "Elige un arma o una armadura",
    states: [["Éxito", "ok", "up"], ["Nivel fijado", "warn", "broken"], ["Fallo", "bad", "lost"]], brokenLabel: "Nivel fijado", eventDrops: 2,
    options: [
      { id: "protect", group: "scroll", label: "Pergamino de protección", item: () => 1218, saves: 2 },
      { id: "golden", group: "scroll", label: "Pergamino dorado (mitad de oro y de polvo de Cella)", item: () => 5369, saves: 2, half: [GOLD, 1014] },
      { id: "amulet", label: "Amuleto del refuerzo si se fija el nivel", item: () => 284, fixes: 1 },
    ],
    pityFrom: 10, pityScroll: "protect", // sin pergamino, un fallo destruye el objeto y se pierde la barra
    note: "Todas las armas y armaduras piden los mismos materiales.",
  },
  runas: {
    menu: "Runas", button: "Tallar runa", empty: "Elige un arma o una armadura",
    states: [["Éxito", "ok", "up"], ["Daño", "warn", "broken"], ["Fallo", "bad"]], brokenLabel: "Dañada",
    options: [
      { id: "lucky", group: "scroll", label: "Pergamino de runas afortunadas", item: () => 5823, saves: 1, keeps: 2 },
      { id: "premium", group: "scroll", label: "Pergamino prémium (+30 % de éxito, mitad de oro)", item: () => 9574, saves: 1, keeps: 2, half: [GOLD], bonus: 30 },
      { id: "anvil", label: "Reparar con el yunque si se daña", item: () => 5811, fixes: 1 },
    ],
    note: "Con cualquiera de los pergaminos, la mitad de los fallos no gasta los materiales. El precio por tirada cuenta el gasto completo.",
  },
  conchas: {
    menu: "Mejora de conchas", button: "Mejorar", empty: "Elige el rango de la concha", shell: true,
    tools: [[SHELL_UNDO, 1], [SHELL_CLEAN, 1]],
    states: [["Éxito", "ok", "up"], ["Fallo gordo", "warn", "down"], ["Fallo", "bad"]],
    options: [
      { id: "protect", group: "scroll", label: "Pergamino de protección", item: () => 13448, saves: 1 },
      { id: "strong", group: "scroll", label: "Pergamino poderoso (+3 % de éxito, mitad de oro)", item: () => 13589, saves: 1, keeps: 2, half: [GOLD], plus: 3 },
      { id: "divine", group: "scroll", label: "Mejora divina (éxito seguro)", item: () => 13590, saves: 1, sure: true },
    ],
    note: "Se sortea qué rango sube, con dos mejoras como mucho en cada uno. Si sale uno que ya las tiene, es un fallo: por eso el éxito baja cuantos más rangos completes. Con el pergamino poderoso, la mitad de los fallos no gasta los materiales.",
  },
  tatuajes: {
    menu: "Tatuajes", button: "Mejorar", empty: "Elige un tatuaje",
    states: [["Éxito", "ok", "up"], ["Fallo gordo", "warn", "down"], ["Fallo", "bad"]], eventDrops: 2,
    options: [{ id: "protect", label: "Pergamino de guardado", item: () => 5815, saves: 1 }],
  },
  hadas: {
    menu: "Hadas", button: "Mejorar", empty: "Elige un hada", fairy: true, tools: EXTRAS,
    states: [["Éxito", "ok", "up"], ["Nivel fijado", "warn", "broken"], ["Fallo", "bad"]], brokenLabel: "Nivel fijado", eventDrops: 2,
    options: [
      { id: "protect", label: "Pergamino protector de Hada", item: () => 13200, saves: 1 },
      { id: "tool", label: "Herramienta de oro si se fija el nivel", item: () => 13202, fixes: 1 },
    ],
  },
  apuesta: {
    menu: "Apuesta de calidad", button: "Apostar", empty: "Elige un arma o una armadura", bet: true,
    states: [["Éxito", "ok", "bet"], ["Fallo", "bad", "lost"]],
    // for: en qué equipo se puede usar. uses: apuestas que aguanta. onFail: solo se gasta al fallar. raises: sube una rareza.
    // better: solo cambia la rareza si mejora. reroll: vuelve a sortear las opciones de concha.
    options: [
      { id: "random", for: "heroe", group: "scroll", label: "Pergamino bendito aleatorio (+10 %)", item: () => 13789, saves: 1, bonus: 10, onFail: true, reroll: true },
      { id: "static", for: "heroe", group: "scroll", label: "Pergamino bendito estático (+10 %)", item: () => 13814, saves: 1, bonus: 10, onFail: true },
      { id: "sureRandom", for: "heroe", group: "scroll", label: "Pergamino garantizado aleatorio", item: () => 13802, saves: 1, sure: true, reroll: true },
      { id: "sureStatic", for: "heroe", group: "scroll", label: "Pergamino garantizado estático", item: () => 13839, saves: 1, sure: true },
      { id: "amuletRandom", for: "heroe", group: "scroll", label: "Amuleto bendito aleatorio (+10 %, 3 usos)", item: () => 4262, saves: 1, bonus: 10, uses: 3, onFail: true, reroll: true },
      { id: "amuletStatic", for: "heroe", group: "scroll", label: "Amuleto bendito estático (+10 %, 3 usos)", item: () => 4264, saves: 1, bonus: 10, uses: 3, onFail: true },
      { id: "cursed", for: "heroe", group: "scroll", label: "Amuleto maldito del Fernon (solo protege)", item: () => 4574, saves: 1, onFail: true },
      { id: "raiseRandom", for: "heroe", group: "scroll", label: "Aumento de rareza aleatorio (+1 seguro)", item: () => 4261, saves: 1, sure: true, raises: true, reroll: true },
      { id: "raiseStatic", for: "heroe", group: "scroll", label: "Aumento de rareza de bronce, estático (+1 seguro)", item: () => 4263, saves: 1, sure: true, raises: true },
      { id: "scroll", for: "normal", group: "scroll", label: "Pergamino de protección (nunca baja)", item: () => 1218, saves: 1, better: true },
      { id: "blessed", for: "normal", group: "scroll", label: "Amuleto bendito (+10 %, 3 usos)", item: () => 282, saves: 1, bonus: 10, uses: 3, onFail: true },
      { id: "protect", for: "normal", group: "scroll", label: "Amuleto de la protección (3 usos)", item: () => 283, saves: 1, uses: 3, onFail: true },
      { id: "guardWeapon", for: "normal-w", group: "scroll", label: "Protección de apuestas, arma (3 usos)", item: () => 257, saves: 1, uses: 3, onFail: true },
      { id: "guardArmor", for: "normal-a", group: "scroll", label: "Protección de apuestas, equipamiento (3 usos)", item: () => 258, saves: 1, uses: 3, onFail: true },
      { id: "raise", for: "normal", group: "scroll", label: "Aumento de rareza (+1 seguro)", item: () => 259, saves: 1, sure: true, raises: true },
    ],
    note: "Al acertar sale una rareza al azar, que puede ser menor que la que tenías. Sin protección, un fallo destruye el equipo. Los objetos aleatorios vuelven a sortear las opciones de concha en cada éxito; los estáticos las conservan. Los pergaminos y amuletos benditos o de protección para apostar solo se gastan al fallar, y el coste cuenta los fallos que se esperan de media. El juego no publica los porcentajes: estos son los que mejor encajan con las apuestas contadas por jugadores.",
  },
  crafteo: { menu: "Crafteo", empty: "Elige qué fabricar", note: "El coste no incluye el equipo del que se parte: se da por hecho que ya lo tienes.", craft: true, noFrostale: true, options: [], states: [] },
};

// Las tarjetas de cada clase, de la SP1 en adelante. Las que no están aquí no son de ninguna.
const SP_CLASSES = [
  ["Espadachín", [901, 902, 909, 910, 4500, 4497, 4493, 4489, 4581, 8521, 8712, 8889]],
  ["Arquero", [903, 904, 911, 912, 4501, 4498, 4492, 4488, 4582, 8522, 8713, 8890]],
  ["Mago", [905, 906, 913, 914, 4502, 4499, 4491, 4487, 4583, 8523, 8714, 8891]],
  ["Artista marcial", [4486, 4485, 4437, 4532, 4580, 8524, 8715, 8892]],
];

// En los datos van agrupadas por los materiales que piden: aquí, por clase. Devuelve [clase, [[tarjeta, materiales]]].
export function byClass(groups) {
  const types = new Map(groups.flatMap(([, type, list]) => list.map((v) => [v, type])));
  const classed = new Set(SP_CLASSES.flatMap(([, list]) => list));
  return [...SP_CLASSES, ["Sin clase", [...types.keys()].filter((v) => !classed.has(v))]]
    .map(([name, list]) => [name, list.filter((v) => types.has(v)).map((v) => [v, types.get(v)])])
    .filter(([, list]) => list.length);
}

// Como replaceChildren, pero salta los huecos (null).
const put = (box, ...children) => box.replaceChildren(...children.filter((c) => c != null));

let data = null;
async function loadData() {
  if (data) return data;
  const r = await fetch("datos/optimizacion.json");
  if (!r.ok) throw new Error("No puedo leer los datos de optimización.");
  data = await r.json();
  return data;
}

// ---------------------------------------------------------------- cálculos
// Comprando de la oferta más barata en adelante: el precio unitario de aquella con la que se llega a la cantidad.
export function priceFor(offers, need) {
  let total = 0;
  for (const [i, o] of offers.entries()) {
    total += o.amount;
    if (total >= need) return { price: o.price, offers: i + 1, enough: true, total };
  }
  return { price: offers.at(-1)?.price ?? 0, offers: offers.length, enough: false, total };
}

// Los precios de varios materiales con las menos peticiones posibles: NosBazar los devuelve juntos, ordenados por objeto y precio.
// jobs: [{ market, q }]; ask(vnums, index): los anuncios de esa página, o null si se ha parado; found(job, precio): según se van sabiendo.
export async function searchPrices(jobs, ask, found) {
  const offers = new Map();
  let pending = [...jobs].sort((a, b) => a.market - b.market);
  let asked = pending.map((j) => j.market);
  let index = 0;
  while (pending.length) {
    const items = await ask(asked, index);
    if (!items) return;
    for (const it of items) {
      if (!offers.has(it.item_vnum)) offers.set(it.item_vnum, []);
      offers.get(it.item_vnum).push({ price: it.bazar_price, amount: it.amount });
    }
    const end = items.length < PAGE;
    const last = items.at(-1)?.item_vnum;
    const priceOf = (job) => priceFor((offers.get(job.market) || []).sort((a, b) => a.price - b.price), job.q);
    // De los anteriores al último ya se ha visto todo; del último basta con llegar a la cantidad o al tope.
    const ready = (job) => end || job.market < last || (job.market === last && (priceOf(job).enough || offers.get(last).length >= MAX_PAGES * PAGE));
    const done = pending.filter(ready);
    pending = pending.filter((job) => !done.includes(job));
    for (const job of done) found(job, priceOf(job));
    // Si del último ya no hace falta más, se pide de nuevo sin él para saltarse el resto de sus anuncios.
    if (pending.some((job) => job.market === last)) index++;
    else { asked = pending.map((j) => j.market); index = 0; }
  }
}

// Qué hay que comprar y qué craftear para hacer varias piezas. items: [{ v, q }] de una pieza; recipes: de qué se hace cada material;
// crafted: los que se ha elegido craftear; have(v): los que ya se tienen, que se gastan una sola vez aunque hagan falta en varios sitios.
export function craftPlan(items, times, recipes, crafted, have = () => 0) {
  const parts = (v) => (crafted.has(v) && recipes[v]) || [];
  const direct = new Set(items.map(({ v }) => v));
  const shown = []; // en el orden en que se enseñan, cada uno una vez y bajo lo que lo necesita
  const listed = new Set();
  const show = (v, depth) => {
    if (listed.has(v) || (depth && direct.has(v))) return;
    listed.add(v);
    shown.push({ v, depth });
    for (const [m] of parts(v)) show(m, depth + 1);
  };
  for (const { v } of items) show(v, 0);
  // Para las cuentas, cada material va después de todo lo que lo usa.
  const order = [];
  const seen = new Set();
  const visit = (v) => {
    if (seen.has(v)) return;
    seen.add(v);
    for (const [m] of parts(v)) visit(m);
    order.unshift(v);
  };
  for (const { v } of items) visit(v);
  const demand = new Map();
  const add = (v, q) => demand.set(v, (demand.get(v) || 0) + q);
  for (const { v, q } of items) add(v, q * times);
  const buy = new Map();
  const make = new Map();
  for (const v of order) {
    const missing = Math.max(0, (demand.get(v) || 0) - have(v));
    if (!parts(v).length) { buy.set(v, missing); continue; }
    make.set(v, missing);
    for (const [m, q] of parts(v)) add(m, q * missing);
  }
  return { shown, demand, buy, make };
}

// Porcentajes con el extra del evento o del pergamino: lo que gana el éxito lo pierden los demás.
// drops: el resultado que baja, si se sabe; los otros solo ceden lo que a ese no le llegue. Sin él, bajan todos en proporción.
export function withBonus(chances, factor, drops = 0) {
  const win = Math.min(100, chances[0] * factor);
  const rest = 100 - chances[0];
  if (drops) {
    const left = Math.max(0, chances[drops] - (win - chances[0]));
    const others = rest - chances[drops];
    return [win, ...chances.slice(1).map((c, i) => (i + 1 === drops ? left : others ? c * (100 - win - left) / others : 0))];
  }
  return [win, ...chances.slice(1).map((c) => (rest ? c * (100 - win) / rest : 0))];
}

// ---- conchas: cada mejora va a la opción de un rango, que se sortea
const GRADES = ["C", "B", "A", "S"];

// Lo que pesa cada rango en el sorteo. Los que la concha no tiene van para el más alto que tenga.
export function gradeWeights(row, type) {
  const top = GRADES.indexOf(type);
  return row.map((w, i) => (i > top ? 0 : i === top ? row.slice(i).reduce((a, b) => a + b, 0) : w));
}

// Los rangos en los que caen las mejoras si se pone el nivel a mano.
export function shellOrder(type, level) {
  const top = GRADES.indexOf(type);
  return ["B", "C", "B", "C", "A", "S", "A", "S"].filter((g) => GRADES.indexOf(g) <= top).slice(0, level);
}

const openWeights = (level, st) => gradeWeights(level.w, st.type).map((w, i) => (st.shell.filter((g) => g === GRADES[i]).length < 2 ? w : 0));

// ---- apuesta: los porcentajes de éxito y con qué probabilidad sale cada rareza (de la 1 en adelante) si hay éxito
export function betLevels({ niveles, reparto }, st) {
  const dist = reparto[st.type.startsWith("heroe") ? "heroe" : "normal"];
  return niveles.slice(0, dist.length).map((level) => ({ ...level, dist }));
}

// Con qué probabilidad se pasa de cada rareza a las demás en una apuesta: [{ fail, to: [R0, R1…] }]. to no cuenta el equipo destruido.
function betMoves(sim, levels, st) {
  const used = sim.options.filter((o) => st.used.has(o.id));
  const safe = used.some((o) => o.saves === 1);
  return levels.map((level, from) => {
    const [win, lose] = chancesOf(sim, level, st).map((c) => c / 100);
    const to = Array(levels.length + 1).fill(0);
    if (safe) to[from] += lose;
    if (used.some((o) => o.raises)) to[from + 1] += win;
    else for (const [i, share] of level.dist.entries()) to[used.some((o) => o.better) && i + 1 <= from ? from : i + 1] += win * share / 100;
    return { fail: lose, to };
  });
}

// Apuestas y fallos que se esperan de media al hacer hasta times seguidas. Se para en la rareza máxima o si el equipo se destruye.
export function betTimes(sim, levels, st, times) {
  const moves = betMoves(sim, levels, st);
  let now = Array(levels.length + 1).fill(0);
  now[st.level] = 1;
  let rolls = 0;
  let fails = 0;
  for (let n = 0; n < times; n++) {
    const next = now.map(() => 0);
    let alive = 0;
    for (const [from, { fail, to }] of moves.entries()) {
      alive += now[from];
      fails += now[from] * fail;
      for (const [i, p] of to.entries()) next[i] += now[from] * p;
    }
    if (alive < 1e-9) break;
    rolls += alive;
    now = next;
  }
  return { rolls, fails };
}

// Lo mismo hasta alcanzar una rareza, sin límite de apuestas: las veces que se pasa por cada rareza, resolviendo el sistema.
// Solo vale con un objeto que proteja el equipo; si no, casi siempre se destruye antes.
export function betUntil(sim, levels, st, goal) {
  const moves = betMoves(sim, levels, st);
  // visitas[i] = (1 si se empieza en i) + las que llegan a i desde las demás
  const rows = Array.from({ length: goal }, (_, i) => [...Array.from({ length: goal }, (_, from) => (i === from ? 1 : 0) - moves[from].to[i]), i === st.level ? 1 : 0]);
  for (let i = 0; i < goal; i++) {
    for (let k = 0; k < goal; k++) {
      if (k === i) continue;
      const f = rows[k][i] / rows[i][i];
      for (let c = i; c <= goal; c++) rows[k][c] -= f * rows[i][c];
    }
  }
  const visits = rows.map((row, i) => row[goal] / row[i]);
  return { rolls: visits.reduce((a, b) => a + b, 0), fails: visits.reduce((n, v, i) => n + v * moves[i].fail, 0) };
}

// Cuántos hacen falta de un material para esas apuestas.
const betNeed = ({ q, onFail }, { rolls, fails }) => q * (onFail ? fails : rolls);

// Los materiales de una receta sin lo primero, que es el arma, armadura o accesorio del que se parte: se da por hecho que ya se tiene.
const craftItems = (recipe) => recipe.m.slice(1).map(([v, q]) => ({ v, q }));

// Cada nivel de crafteo es de un acto del juego.
const ACTS = [[80, "Acto 8 (C80)"], [90, "Acto 9 (C90)"], [99, "Acto 10 (C99)"]];

const usable = (o, type) => !o.for || type.startsWith(o.for);

// Las opciones de concha con las que sale un equipo de héroe de esa rareza: primero el tipo de concha y luego cada hueco,
// sin que ninguna opción salga dos veces, tampoco con otra letra. El nivel (1 a 12) es el rango de la opción; en las armaduras se le suman 12.
export function rollShells(tables, rarity, armor, random = Math.random) {
  if (rarity < 1) return { kind: "", shells: [] };
  const pick = (list, weight) => {
    let left = random() * list.reduce((n, x) => n + weight(x), 0);
    return list.find((x) => (left -= weight(x)) < 0) || list.at(-1);
  };
  const [kind] = pick(tables.tipos, ([, w]) => w);
  const i = rarity - 1;
  const sure = (list) => list.map((level) => [level, 1]);
  const slots = kind === "Perfecta" ? [...sure(tables.perfecta[i]), ...tables.extraPerfecta[i].map((level) => [level, 0.5])]
    : [...sure(tables.normal[i]), ...(kind === "Especial" ? [[tables.especial[i], 1]] : kind === "PvP" ? tables.pvp[i].map((level) => [level, level === 10 && !armor ? 0.8 : 1]) : [])];
  const shells = [];
  for (const [level, chance] of slots) {
    if (chance < 1 && random() >= chance) continue;
    const grade = level + (armor ? 12 : 0);
    const free = tables.opciones[armor ? "a" : "w"][level].filter(([vnum]) => !shells.some((s) => s.vnum === vnum));
    if (!free.length) continue;
    const [vnum, min, max] = pick(free, ([, , , w]) => w);
    shells.push({ vnum, grade, value: min + Math.floor(random() * (max - min + 1)), upgrade: 0 });
  }
  return { kind, shells: shells.sort((a, b) => a.grade - b.grade) };
}

export function pickState(chances, random = Math.random()) {
  let sum = 0;
  for (let i = 0; i < chances.length; i++) {
    sum += chances[i];
    if (random * 100 < sum) return i;
  }
  return chances.length - 1;
}

const newState = () => ({ group: 0, subject: "", type: "", level: 0, broken: false, misses: 0, frostale: false, used: new Set(), event: false, eventPct: 50, mode: "one", target: 0, tries: 1, stats: {}, spent: {}, rolls: 0, points: null, message: "", tone: "", got: {}, kind: "", shells: [] });

// Tiradas sin éxito que llenan la barra de ese nivel; 0 si no tiene. Los eventos no la llenan antes.
export const pityOf = (sim, levels, index) => (sim.pityFrom <= index && levels[index] ? Math.round(100 / levels[index].p[0]) : 0);

// Una tirada: cambia el estado y devuelve qué ha salido, o null si no se puede tirar.
export function roll(sim, levels, st, random = Math.random) {
  const level = levels[st.level];
  if (!level) return null;
  const options = sim.options.filter((o) => st.used.has(o.id));
  const spend = (v, q) => { st.spent[v] = (st.spent[v] || 0) + q; };
  const fix = options.find((o) => o.fixes);
  if (st.broken) {
    if (!fix) return null;
    spend(fix.item(st.level), 1);
    st.broken = false;
  }
  const need = pityOf(sim, levels, st.level);
  const sure = need > 0 && st.misses >= need;
  const state = sure ? 0 : pickState(chancesOf(sim, level, st), random());
  const { gold, items } = costOf(sim, level, st);
  const kept = options.some((o) => o.keeps === state) && random() < 0.5; // el pergamino salva los materiales, no el oro
  spend(GOLD, gold);
  for (const { v, q, scroll, once, onFail } of items) if (scroll ? state || !onFail : !kept && !(once && state)) spend(v, q);
  const row = st.stats[st.level] ||= sim.states.map(() => 0);
  row[state]++;
  st.rolls++;
  st.misses = need && state ? Math.min(need, st.misses + 1) : 0;
  const saved = options.some((o) => o.saves === state);
  const effect = saved ? "" : sim.states[state][2] || "";
  let grade = "";
  if (sim.shell && effect === "up") {
    const weights = openWeights(level, st);
    const sum = weights.reduce((a, b) => a + b, 0);
    grade = GRADES[pickState(weights.map((w) => w * 100 / sum), random())];
    st.shell.push(grade);
  } else if (sim.shell && effect === "down") grade = st.shell.pop(); // se pierde la última mejora
  let same = false; // el pergamino no deja que baje la rareza
  if (effect === "bet") {
    const rarity = options.some((o) => o.raises) ? st.level + 1 : pickState(level.dist, random()) + 1;
    same = rarity <= st.level && options.some((o) => o.better);
    if (!same) {
      st.level = rarity;
      st.got[rarity] = (st.got[rarity] || 0) + 1;
    }
  }
  if (effect === "up") st.level++;
  else if (effect === "down") st.level = Math.max(0, st.level - 1);
  else if (effect === "lost") { st.level = 0; st.misses = 0; }
  else if (effect === "broken") {
    if (fix?.fixes === state) spend(fix.item(st.level), 1);
    else st.broken = true;
  }
  return { state, saved, effect, kept, sure, grade, same, reroll: effect === "bet" && options.some((o) => o.reroll) };
}

// El aviso de debajo de las opciones: cómo se calcula el evento, sin darlo por seguro.
export function eventNotice(sim) {
  const names = sim.states.slice(1).map(([label]) => `«${label}»`);
  if (names.length < 2) return "Aviso: el aumento puede cambiar de un evento a otro. Revisa el anuncio del evento por si acaso.";
  const how = sim.eventDrops ? `lo que sube el éxito se resta primero de ${names[sim.eventDrops - 1]}` : `lo que sube el éxito se reparte entre ${names.join(" y ")}`;
  return `Aviso: con el evento, ${how}. Es una estimación: revisa el anuncio del evento por si acaso.`;
}

// Lo que cambia un porcentaje con lo elegido, entre paréntesis; nada si queda igual. Resta los números ya redondeados, para que cuadren.
export function changeText(base, now) {
  const round = (n) => Math.round(n * 100) / 100;
  const change = round(round(now) - round(base));
  return change ? ` (${change > 0 ? "+" : "−"}${fmt.format(Math.abs(change))} %)` : "";
}

export function chancesOf(sim, level, st) {
  const used = sim.options.filter((o) => st.used.has(o.id));
  if (used.some((o) => o.sure)) return level.p.map((_, i) => (i ? 0 : 100));
  let base = level.p;
  if (sim.shell) {
    // Si el sorteo cae en un rango completo, lo que era éxito pasa a ser un fallo normal.
    const win = base[0] * openWeights(level, st).reduce((a, b) => a + b, 0) / 100;
    base = [win, base[1], base[2] + base[0] - win];
  }
  const bonus = used.find((o) => o.bonus)?.bonus || 0;
  const chances = withBonus(base, (1 + (st.event ? st.eventPct : 0) / 100) * (1 + bonus / 100), sim.eventDrops);
  const plus = used.find((o) => o.plus)?.plus || 0;
  return plus && chances[0] ? withBonus(chances, (chances[0] + plus) / chances[0]) : chances;
}

// Lo que gasta una tirada: oro y objetos, con los pergaminos elegidos. La mitad del pergamino y la de Frostale se suman, redondeando hacia arriba.
export function costOf(sim, level, st) {
  const options = sim.options.filter((o) => st.used.has(o.id));
  const half = new Set(options.flatMap((o) => o.half || []));
  const cut = (v, q) => {
    const cost = half.has(v) ? Math.ceil(q / 2) : q;
    return st.frostale && !sim.noFrostale ? Math.ceil(cost / 2) : cost;
  };
  // once: solo se gasta al acertar, así que en cada nivel se paga una vez por muchos intentos que haga falta.
  const spared = new Set(options.flatMap((o) => o.spares || []));
  const items = (level.m[st.type] || level.m[0] || Object.values(level.m)[0]).map(([v, q]) => ({ v, q: cut(v, q), ...(spared.has(v) ? { once: true } : {}) }));
  for (const o of options) if (o.saves != null) items.push({ v: o.item(st.level), q: 1 / (o.uses || 1), scroll: true, ...(o.onFail ? { onFail: true } : {}) });
  return { gold: cut(GOLD, level.oro), items };
}

// Éxito garantizado de un nivel: las tiradas que faltan (contando la segura) y lo que gasta cada una, siempre con pergamino.
export function pityCost(sim, levels, index, st) {
  const need = pityOf(sim, levels, index);
  if (!need) return null;
  const safe = sim.options.some((o) => st.used.has(o.id) && o.group === "scroll");
  const used = safe ? st.used : new Set([...st.used, sim.pityScroll]);
  const done = index === st.level ? Math.min(need, st.misses) : 0;
  return { need, done, rolls: need - done + 1, ...costOf(sim, levels[index], { ...st, level: index, used }) };
}

// ---------------------------------------------------------------- ventana
export class Optimizer {
  // places: root y wheelRoot, los huecos de los botones; page, wheelPage, pointsPage, damagePage, materialsPage y profitPage, los de las páginas. La NosRueda va aparte pero comparte los precios.
  constructor(view, places, pages) {
    this.view = view;
    this.page = places.page;
    this.materialsPage = places.materialsPage;
    this.pages = pages;
    this.states = {};              // lo que hay puesto en cada simulador
    this.prices = {};              // «servidor|objeto» → { p: precio } y, si es de NosBazar, t: cuándo, q: para cuántos, few: los que había si no bastaban
    this.stock = {};               // «servidor|objeto» → los que se tienen
    this.queue = [];               // precios pendientes de buscar; el primero es el que se está buscando
    this.noOffers = new Set();     // los que no tenían ofertas la última vez
    this.progress = [];
    this.listRows = [];
    this.listGroups = [];
    this.crafted = new Set(JSON.parse(localStorage.getItem("gv.optimizar.craftear") || "[]")); // materiales que se craftean en vez de comprarse
    this.discount = localStorage.getItem("gv.optimizar.descuento") === "1";
    this.frostale = localStorage.getItem("gv.optimizar.frostale") === "1"; // vale para todos los simuladores
    this.build(places);
    this.ready = Promise.all([dbSetting("optimizar-precios"), dbSetting("optimizar-inventario")]).then(([prices, stock]) => {
      // Antes se guardaba solo el número, y siempre era un precio puesto a mano.
      this.prices = Object.fromEntries(Object.entries(prices || {}).map(([k, p]) => [k, typeof p === "number" ? { p } : p]));
      this.stock = stock || {};
    }).catch((e) => console.warn("No puedo leer los precios guardados:", e));
  }

  build({ root, wheelRoot, wheelPage, pointsPage, damagePage, profitPage }) {
    const optimize = this.navGroup("Optimizar", Object.entries(SIMS).map(([key, sim]) => [key, sim.menu]));
    const simulate = this.navGroup("Simulación", [["puntos", "Puntos de SP"], ["dano", "Daño PvE"], ["beneficio", "Beneficio de crafteo"], ["experiencia", "Experiencia"], ["reparto", "Reparto de loot"]]);
    this.menus = { optimize, simulate };
    const pane = (title, ...children) => {
      const head = el("div", { class: "op-title", text: title });
      const body = el("div", { class: "op-body" }, ...children);
      return { box: el("section", { class: "op-pane" }, head, body), head, body };
    };
    this.main = pane("");
    this.settings = el("div", { class: "op-settings" });
    this.picker = pane("Seleccionar");
    this.stats = pane("Estadísticas");

    // Precios.
    this.server = el("div", { class: "muted small" });
    this.rowsBox = el("div", { class: "op-prices" });
    this.reload = el("button", { type: "button", title: "Busca en NosBazar los precios de esta ventana y sustituye los que haya", text: "↻ Actualizar precios", onclick: () => this.updatePrices(this.windowPrices()) });
    this.discountBox = el("input", { type: "checkbox", checked: this.discount, onchange: () => this.setDiscount(this.discountBox.checked) });
    this.triesLabel = el("span");
    this.tries = el("input", { type: "number", min: "1", max: "99999", step: "1", oninput: () => this.triesChanged() });
    this.tries.addEventListener("change", () => { this.tries.value = String(this.st.tries); });
    this.oneLabel = el("span");
    this.oneTotal = el("b");
    this.allLabel = el("span");
    this.allTotal = el("b");
    this.missing = el("div", { class: "op-missing small" });
    this.pricePane = pane("Precios", this.server,
      el("label", { class: "op-check op-frostale", title: "Quita del coste los materiales que ya tienes" }, this.discountBox, el("b", { text: "Descontar lo que tengo" })),
      this.rowsBox, this.progressBox(),
      el("div", { class: "row" }, this.reload, el("button", { type: "button", text: "Todos los materiales", onclick: () => this.pages.go("materiales") })),
      el("label", { class: "op-tries" }, this.triesLabel, this.tries),
      el("div", { class: "op-total" }, this.oneLabel, this.oneTotal),
      el("div", { class: "op-total big" }, this.allLabel, this.allTotal), this.missing);

    this.frostaleBox = el("input", { type: "checkbox", checked: this.frostale, onchange: () => {
      this.frostale = this.frostaleBox.checked;
      localStorage.setItem("gv.optimizar.frostale", this.frostale ? "1" : "0");
      this.st.frostale = this.frostale;
      this.render();
    } });
    this.frostaleRow = el("label", { class: "op-check op-frostale", title: "Oro y materiales a la mitad, redondeando hacia arriba" }, this.frostaleBox, el("b", { text: "Frostale" }), el("span", { class: "muted small", text: "Costes a la mitad" }));
    this.server.after(this.frostaleRow);
    this.pity = pane("Éxito garantizado");
    this.average = pane("Coste medio");
    this.fairy = new Fairy(this, pane);

    this.title = el("b");
    this.page.append(el("div", { class: "av-head" }, this.title),
      this.fairy.tabs,
      el("div", { class: "op-layout" },
        el("div", { class: "op-left" }, this.main.box, this.fairy.main.box, this.settings, this.picker.box, this.fairy.editor.box, this.fairy.table.box, this.stats.box),
        el("div", { class: "op-right" }, this.pricePane.box, this.fairy.side.box, this.fairy.prices.box, this.pity.box, this.average.box)));

    // Todos los materiales.
    this.listServer = el("div", { class: "muted small" });
    this.listFilter = el("input", { type: "search", placeholder: "Buscar en todas las secciones", "aria-label": "Buscar materiales por nombre en todas las secciones", oninput: () => this.filterMaterials() });
    this.listTabs = el("div", { class: "av-tabs", role: "group", "aria-label": "Secciones" });
    this.listBody = el("div", { class: "op-list-body" });
    this.back = el("button", { type: "button", onclick: () => this.pages.go(this.key) });
    this.materialsPage.append(
      el("div", { class: "av-head" }, el("b", { text: "Materiales y precios" }), el("span", { class: "spacer" }), this.back),
      this.listServer,
      el("div", { class: "row" }, this.listFilter, el("button", { type: "button", class: "primary", title: "Busca todos en NosBazar y sustituye los precios que haya", text: "↻ Actualizar todos", onclick: () => this.updatePrices(this.allSellable()) })),
      this.progressBox(), this.listTabs, this.listBody);
    this.materialsButton = el("button", { type: "button", text: "Materiales y precios", onclick: () => this.pages.go("materiales") });
    root.append(optimize.wrap, simulate.wrap);
    this.wheel = new Wheel(this, wheelRoot, wheelPage);
    for (const key of Object.keys(SIMS)) this.pages.add(key, { box: this.page, open: () => this.open(key) });
    this.pages.add("nosrueda", { box: wheelPage, open: () => this.openWheel(), close: () => this.wheel.finish() });
    this.points = new SpPoints(pointsPage);
    this.pages.add("puntos", { box: pointsPage });
    this.damage = new Damage(damagePage);
    this.pages.add("dano", { box: damagePage, open: () => this.damage.open() });
    this.pages.add("materiales", { box: this.materialsPage, open: () => this.openMaterials() });
    this.profit = new Profit(this, profitPage);
    this.pages.add("beneficio", { box: profitPage, open: () => this.openProfit() });
    this.pages.link(this.materialsButton, ["materiales"]);
    this.pages.link(this.wheel.button, ["nosrueda"]);
  }

  // Si ahora se está viendo un simulador.
  get shown() { return !this.page.classList.contains("hidden"); }

  async openWheel() {
    if (!await this.prepare()) return false;
    this.wheel.open(data.ruleta);
    return true;
  }

  // Lo que se puede fabricar y vender que no es equipo: los materiales de «Crafteo» y el resto de crafteos del juego.
  profitRecipes() {
    return [...Object.entries(data.recetas).map(([v, m]) => ({ v: Number(v), q: 1, g: data.grupos_receta[v], m })), ...(data.otros || [])];
  }

  // Lo que se sabe de un objeto para su ficha: con qué se fabrica, en qué recetas se gasta ([{ v, need }]) y en qué simuladores ([{ key, text }]).
  async linksOf(v) {
    await loadData();
    const recipes = [...data.crafteo.map((r) => ({ v: r.v, q: 1, m: r.m })), ...this.profitRecipes()];
    const used = new Map();
    for (const r of recipes) {
      const need = r.m.find(([item]) => item === v)?.[1];
      if (need && !used.has(r.v)) used.set(r.v, need);
    }
    const sims = [];
    for (const [key, sim] of Object.entries(SIMS)) {
      if (sim.craft) continue;
      const levels = data[key].niveles;
      const at = levels.flatMap(({ m }, i) => (Object.values(m).some((list) => list.some(([item]) => item === v)) ? [i] : []));
      const option = sim.options.find((o) => levels.some((_, i) => o.item(i) === v));
      if (at.length) sims.push({ key, text: sim.menu + (sim.bet || at.length === levels.length ? "" : `, de +${at[0]} a +${at.at(-1) + 1}`) });
      else if (option || sim.tools?.some(([item]) => item === v)) sims.push({ key, text: sim.menu });
    }
    return { made: recipes.filter((r) => r.v === v), used: [...used].map(([item, need]) => ({ v: item, need })), sims };
  }

  // Los objetos de los que se conoce alguna receta.
  async madeItems() {
    await loadData();
    return new Set([...data.crafteo, ...this.profitRecipes()].map((r) => r.v));
  }

  async openProfit() {
    if (!await this.prepare()) return false;
    this.profit.open(this.profitRecipes(), data.tipos);
    return true;
  }

  // Un apartado de la barra lateral con sus páginas: entries es [página, texto]. Cada uno se abre y se cierra por su cuenta, y se recuerda.
  navGroup(text, entries) {
    const saved = `gv.barra.${text}`;
    const toggle = (open) => {
      menu.classList.toggle("hidden", !open);
      button.setAttribute("aria-expanded", String(open));
    };
    const menu = el("div", { class: "nav-items", role: "group", "aria-label": text }, entries.map(([key, label]) => {
      const item = el("button", { type: "button", text: label, onclick: () => this.pages.go(key) });
      this.pages.link(item, [key]);
      return item;
    }));
    const button = el("button", { type: "button", class: "nav-group", text, onclick: () => {
      const open = menu.classList.contains("hidden");
      toggle(open);
      localStorage.setItem(saved, open ? "1" : "0");
    } });
    toggle(localStorage.getItem(saved) === "1");
    this.pages.link(button, entries.map(([key]) => key)); // cerrado, se marca él
    return { wrap: el("div", {}, button, menu), button, menu };
  }

  get sim() { return SIMS[this.key]; }
  get st() { return this.states[this.key]; }
  get levels() {
    if (this.sim.craft) return [];
    if (this.sim.bet) return betLevels(data[this.key], this.st);
    const { niveles } = data[this.key];
    return this.sim.shell ? niveles.slice(0, (GRADES.indexOf(this.st.type) + 1) * 2) : niveles;
  }
  get level() { return this.levels[this.st.level]; } // sin nivel: ya está al máximo
  // El nivel tal como se escribe: la apuesta va por rareza.
  lv(n) { return `${this.sim.bet ? "R" : "+"}${n}`; }
  get serverId() { return Number(this.view.f.server.value); }

  async prepare() {
    try {
      await Promise.all([loadData(), loadItems([]), this.ready]); // los nombres e iconos salen de los datos de la app
      return true;
    } catch (e) {
      this.view.setStatus(e.message);
      return false;
    }
  }

  // Prepara la página de un simulador. Devuelve si se puede enseñar.
  async open(key) {
    const turn = this.turn = {};
    if (!await this.prepare()) return false;
    if (turn !== this.turn) return true; // ya se ha pedido otro
    this.key = key;
    if (!this.states[key]) {
      const st = this.states[key] = newState();
      if (key === "crafteo") st.tier = 80;
      else st.type = data[key].grupos?.[0][1] || "0";
      if (key === "perfeccion") st.points = PERFECTION_STATS.map(() => 0);
      if (this.sim.shell) st.shell = [];
      if (this.sim.fairy) this.fairy.init(data[key]);
      if (this.sim.shell || this.sim.bet) st.subject = data[key].grupos[0][2][0][0];
      st.target = this.levels.length;
    }
    this.st.frostale = this.frostale;
    this.frostaleRow.classList.toggle("hidden", !!this.sim.noFrostale);
    this.pity.box.classList.toggle("hidden", !this.sim.pityFrom);
    this.average.box.classList.toggle("hidden", !this.sim.bet);
    this.title.textContent = this.sim.menu;
    this.main.head.textContent = this.sim.fairy ? "Mejorar" : this.sim.menu;
    this.layout();
    this.tries.value = String(this.st.tries);
    this.rowsKey = "";
    this.renderSettings();
    this.renderPicker();
    this.render();
    return true;
  }

  // Qué recuadros se ven: las hadas tienen dos apartados y el crafteo no lleva ajustes ni estadísticas.
  layout() {
    const enchanting = this.fairy.enchanting;
    for (const box of [this.main.box, this.picker.box, this.pricePane.box]) box.classList.toggle("hidden", enchanting);
    for (const box of [this.settings, this.stats.box]) box.classList.toggle("hidden", enchanting || !!this.sim.craft);
    this.fairy.show(!!this.sim.fairy);
  }

  setDiscount(on) {
    this.discount = this.discountBox.checked = on;
    localStorage.setItem("gv.optimizar.descuento", on ? "1" : "0");
    this.render();
  }

  render() {
    this.renderMain();
    if (!this.sim.craft) { this.renderLevel(); this.renderStats(); }
    this.renderPrices();
  }

  // ---- lo que pide ahora mismo una tirada (o una pieza)
  cost() {
    if (this.sim.craft) {
      const recipe = data.crafteo.find((r) => r.v === this.st.subject);
      return recipe ? { gold: 0, gear: recipe.m[0][0], items: craftItems(recipe) } : null;
    }
    return this.level ? costOf(this.sim, this.level, this.st) : null;
  }

  subjectName() {
    const { subject } = this.st;
    return typeof subject === "number" ? itemInfo(subject).n : subject;
  }

  // Los tatuajes son habilidades: van por nombre y con su icono en los datos.
  subjectIcon() {
    const { subject } = this.st;
    if (typeof subject === "number") return iconEl(itemInfo(subject).i);
    const tattoo = subject && data[this.key].grupos.flatMap(([, , list]) => list).find(([name]) => name === subject);
    return tattoo ? iconEl(tattoo[1]) : null;
  }

  renderMain() {
    const { sim, st } = this;
    const cost = this.cost();
    const slot = (icon) => el("span", { class: "op-slot" }, icon);
    const max = this.levels.length;
    const name = this.subjectName() || sim.empty;
    const recipe = sim.craft && data.crafteo.find((r) => r.v === st.subject);
    const need = this.level ? pityOf(sim, this.levels, st.level) : 0;
    const sure = need > 0 && st.misses >= need;
    const chances = sim.craft || !this.level ? null : sure ? sim.states.map((_, i) => (i ? 0 : 100)) : chancesOf(sim, this.level, st);
    const pct = (n) => `${fmt.format(Math.round(n * 100) / 100)} %`;
    // Se enseña el porcentaje sin evento ni objetos y, al lado, lo que cambia con ellos.
    const base = chances && chancesOf(sim, this.level, { ...st, event: false, used: new Set() });
    put(this.main.body,
      el("div", { class: "op-top" },
        slot(this.subjectIcon()),
        el("div", {}, sim.states.map(([label, tone], i) => el("div", { class: `op-${tone}`, title: chances ? pct(chances[i]) : null, text: `${label}: ${chances ? pct(base[i]) + changeText(base[i], chances[i]) : "-"}` })),
          recipe ? [el("div", { class: "op-ok", text: `Nivel de héroe ${recipe.heroe}` }), el("div", { class: "muted", text: recipe.clase || "Todas las clases" })] : null)),
      el("div", { class: "op-name", text: sim.craft ? name : `${name}${st.level ? ` ${this.lv(st.level)}` : ""}${sim.bet && st.level ? ` ${RARE_NAMES[st.level]}` : ""}${st.level >= max ? " (máximo)" : ""}${st.broken ? ` · ${sim.brokenLabel}` : ""}` }),
      need ? el("div", { class: "op-pity" }, el("progress", { max: String(need), value: String(st.misses), "aria-label": "Barra de éxito garantizado" }),
        el("div", { class: sure ? "op-ok small" : "muted small", text: sure ? "Barra llena: la próxima tirada sale segura" : `Éxito garantizado: ${pct(st.misses / need * 100)} · ${need - st.misses === 1 ? "falta 1 fallo" : `faltan ${fmt.format(need - st.misses)} fallos`}` })) : null,
      sim.bet ? this.shellBox() : null,
      cost ? el("div", { class: "op-plus", text: "+", "aria-hidden": "true" }) : null,
      cost ? el("div", { class: "op-mats" },
        cost.gold ? this.material(GOLD, cost.gold, "Oro") : null,
        cost.gear ? this.material(cost.gear, 1) : null,
        cost.items.map(({ v, q }) => this.material(v, q))) : null,
      sim.craft ? null : el("div", { class: "op-go" }, el("button", { type: "button", class: "op-button", disabled: !this.level, text: sim.button, onclick: () => this.run() })),
      el("div", { class: `op-message ${st.tone ? `op-${st.tone}` : ""}`, role: "status", text: st.message }),
      sim.fairy ? this.fairy.box() : null,
      sim.shell && st.level ? el("div", { class: "row op-tools" },
        el("button", { type: "button", disabled: st.undone, title: st.undone ? "No se puede usar dos veces seguidas: antes hay que volver a mejorar" : "Gasta 1 Abrillantador de mejoras de conchas", text: "Quitar la última mejora", onclick: () => this.undoShell(false) }),
        el("button", { type: "button", title: "Gasta 1 Limpiador de mejoras de conchas", text: "Volver a +0", onclick: () => this.undoShell(true) })) : null,
      st.points ? this.pointsBox() : null,
      sim.bet && chances ? this.betBox(chances[0]) : null,
      sim.note ? el("div", { class: "muted small", text: sim.note }) : null);
  }

  // Los totales de perfección, colocados como en el juego: dos filas de cuatro iconos. Entre paréntesis, porque allí van así junto a los de optimización.
  pointsBox() {
    const { points } = this.st;
    return el("div", { class: "pf-stats" }, PERFECTION_STATS.map(([label], i) => el("div", { class: "pf-stat", title: label },
      orName(el("span", { class: "pf-icon", role: "img", "aria-label": label, style: `background-position:${i * 100 / (PERFECTION_STATS.length - 1)}% 0` }), "datos/perfeccion.png", label),
      el("b", { class: "pf-value", text: `(+${points[i]})` }))));
  }

  // Las opciones de concha que lleva ahora el equipo de héroe.
  shellBox() {
    const { st } = this;
    if (!st.type.startsWith("heroe") || !st.level) return null;
    return el("div", { class: "op-shells" }, el("div", { class: "muted small", text: `Tipo de concha: ${st.kind}` }),
      st.shells.map((s) => el("div", { style: `color:${GRADE_COLORS[gradeIndex(s.grade)] || "#fff"}`, text: shellText(s) })));
  }

  // Qué rareza puede salir en esta apuesta y cuántas veces ha salido.
  betBox(win) {
    const { sim, st } = this;
    const used = sim.options.filter((o) => st.used.has(o.id));
    const raises = used.some((o) => o.raises);
    const better = used.some((o) => o.better);
    const pct = (n) => `${n.toLocaleString("es", { maximumFractionDigits: n < 0.1 ? 3 : 2 })} %`;
    return el("div", { class: "op-points" }, this.level.dist.map((share, i) => {
      const rarity = i + 1;
      const chance = raises ? (rarity === st.level + 1 ? 100 : 0) : better && rarity <= st.level ? 0 : win * share / 100;
      return el("div", { title: RARE_NAMES[rarity] }, el("span", { style: `color:${RARE_COLORS[rarity]}`, text: `R${rarity}` }),
        el("b", { text: pct(chance) }), el("span", { class: "muted", text: `${fmt.format(st.got[rarity] || 0)} ${st.got[rarity] === 1 ? "vez" : "veces"}` }));
    }));
  }

  rollShells() {
    Object.assign(this.st, rollShells(data.apuesta.conchas, this.st.type.startsWith("heroe") ? this.st.level : 0, this.st.type.endsWith("-a")));
  }

  material(v, q, unit = "") {
    const { n, i } = itemInfo(v);
    return el("div", { class: "op-mat", title: n }, el("span", { class: "op-slot" }, iconEl(i)), el("span", { class: "op-mat-name", text: n }), el("b", { text: `${fmt.format(q)}${unit ? ` ${unit.toLowerCase()}` : ""}` }));
  }

  // ---- ajustes
  renderSettings() {
    const { sim, st } = this;
    if (sim.craft) return;
    const max = this.levels.length;
    const number = (value, min, top, onchange) => {
      const input = el("input", { type: "number", min: String(min), max: String(top), step: "1", value: String(value) });
      input.addEventListener("change", () => {
        const n = Math.min(top, Math.max(min, Math.round(Number(input.value)) || 0));
        input.value = String(n);
        onchange(n);
      });
      return input;
    };
    const mode = (value, ...children) => el("label", { class: "op-check" },
      el("input", { type: "radio", name: "op-mode", checked: st.mode === value, onchange: () => { st.mode = value; } }), ...children);
    this.levelInput = number(st.level, 0, max, (n) => { st.level = n; st.broken = false; st.misses = 0; this.resetPoints(); this.say(""); this.render(); });
    this.brokenBox = sim.brokenLabel ? el("input", { type: "checkbox", onchange: () => { st.broken = this.brokenBox.checked; this.render(); } }) : null;
    this.manyLabel = el("span");
    this.targetInput = number(st.target, 1, max, (n) => { st.target = n; });
    const boxes = {};
    const optionRow = (o) => {
      boxes[o.id] = el("input", { type: "checkbox", checked: st.used.has(o.id), onchange: (e) => {
        if (e.target.checked) {
          st.used.add(o.id);
          // Solo cabe un pergamino a la vez.
          for (const other of sim.options) if (o.group && other !== o && other.group === o.group) { st.used.delete(other.id); boxes[other.id].checked = false; }
        } else st.used.delete(o.id);
        this.render();
      } });
      return el("label", { class: "op-check" }, boxes[o.id], el("span", { text: o.label }));
    };
    this.gradeInputs = sim.shell ? GRADES.slice(0, GRADES.indexOf(st.type) + 1).map((g) => [g, number(0, 0, 2, (n) => {
      st.shell = [...st.shell.filter((x) => x !== g), ...Array(n).fill(g)];
      st.level = st.shell.length;
      this.say("");
      this.render();
    })]) : [];
    const column = (title, ...children) => el("div", {}, el("b", { text: title }), ...children);
    put(this.settings,
      column("Ajustes", el("label", { class: "op-check" }, sim.bet ? "Rareza R" : "Nivel +", this.levelInput),
        this.brokenBox ? el("label", { class: "op-check" }, this.brokenBox, sim.brokenLabel) : null),
      column("Al pulsar el botón", mode("one", "1 tirada"), mode("many", this.manyLabel), mode("until", `Hasta alcanzar ${sim.bet ? "R" : "+"}`, this.targetInput)),
      sim.shell ? column("Mejoras de cada rango", ...this.gradeInputs.map(([g, input]) => el("label", { class: "op-check" }, `${g} +`, input))) : null,
      sim.options.length ? column("Usar objeto", ...sim.options.filter((o) => usable(o, st.type)).map(optionRow)) : null,
      column("Evento", el("label", { class: "op-check" }, el("input", { type: "checkbox", checked: st.event, onchange: (e) => { st.event = e.target.checked; this.render(); } }),
        "+", number(st.eventPct, 0, 500, (n) => { st.eventPct = n; this.render(); }), "% de éxito")),
      el("div", { class: "op-warn small op-notice", text: eventNotice(sim) }));
  }

  renderLevel() {
    this.levelInput.value = String(this.st.level);
    for (const [g, input] of this.gradeInputs) input.value = String(this.st.shell.filter((x) => x === g).length);
    if (this.brokenBox) this.brokenBox.checked = this.st.broken;
    this.manyLabel.textContent = `Los intentos elegidos (${fmt.format(this.st.tries)})`;
  }

  // ---- elegir qué se mejora o se fabrica
  renderPicker() {
    const { st, sim } = this;
    const choose = (subject, type) => { st.subject = subject; if (type) st.type = type; st.misses = 0; this.say(""); this.renderPicker(); this.render(); };
    const cell = (entry, type) => {
      const [v, n, i] = Array.isArray(entry) ? [entry[0], ...entry] : [entry, itemInfo(entry).n, itemInfo(entry).i];
      return el("button", { type: "button", class: `op-cell${st.subject === v ? " on" : ""}`, title: n, "aria-label": n, "aria-pressed": String(st.subject === v), onclick: () => choose(v, type) }, iconEl(i));
    };
    const group = (name, cells) => el("div", { class: "op-group" }, el("div", { class: "muted small", text: name }), el("div", { class: "op-cells" }, cells));
    if (sim.craft) {
      const tiers = [80, 90, 99].map((t) => el("button", { type: "button", class: `av-tab${st.tier === t ? " on" : ""}`, "aria-pressed": String(st.tier === t), text: `C${t}`, onclick: () => { st.tier = t; this.renderPicker(); } }));
      const list = data.crafteo.filter((r) => r.nivel === st.tier);
      const kinds = [...new Set(list.map((r) => r.tipo))];
      const item = (r) => el("button", { type: "button", class: `op-item${st.subject === r.v ? " on" : ""}`, "aria-pressed": String(st.subject === r.v), onclick: () => choose(r.v) },
        iconEl(itemInfo(r.v).i), el("span", {}, el("span", { text: itemInfo(r.v).n }), el("span", { class: "muted small", text: `C${r.heroe}${r.clase ? ` · ${r.clase}` : ""}` })));
      this.picker.body.replaceChildren(el("div", { class: "av-tabs" }, tiers),
        ...kinds.map((k) => el("div", { class: "op-group" }, el("div", { class: "muted small", text: k }), el("div", { class: "op-items" }, list.filter((r) => r.tipo === k).map(item)))));
      return;
    }
    if (sim.bet) {
      const pick = (subject, type) => {
        st.type = type;
        st.used.clear(); // cada equipo tiene sus objetos
        st.level = Math.min(st.level, this.levels.length);
        st.target = this.levels.length;
        this.resetPoints();
        this.renderSettings();
        choose(subject, type);
      };
      this.picker.body.replaceChildren(el("div", { class: "op-items" }, data[this.key].grupos.map(([, type, [[subject, icon]]]) =>
        el("button", { type: "button", class: `op-item${st.subject === subject ? " on" : ""}`, "aria-pressed": String(st.subject === subject), onclick: () => pick(subject, type) },
          iconEl(icon), el("span", {}, el("span", { text: subject }), el("span", { class: "muted small", text: type.startsWith("heroe") ? "Hasta R8, con opciones de concha" : "Hasta R7" }))))));
      return;
    }
    if (sim.shell) {
      // El rango más alto de sus opciones marca hasta dónde se puede mejorar.
      const pick = (subject, type) => {
        st.type = type;
        st.level = Math.min(st.level, this.levels.length);
        st.target = this.levels.length;
        this.resetPoints();
        this.renderSettings();
        choose(subject, type);
      };
      this.picker.body.replaceChildren(el("div", { class: "op-group" }, el("div", { class: "muted small", text: "Rango más alto de las opciones de la concha" }),
        el("div", { class: "op-items" }, data[this.key].grupos.map(([, type, [[subject, icon]]]) =>
          el("button", { type: "button", class: `op-item${st.subject === subject ? " on" : ""}`, "aria-pressed": String(st.subject === subject), onclick: () => pick(subject, type) },
            iconEl(icon), el("span", {}, el("span", { text: subject }), el("span", { class: "muted small", text: `Hasta +${(GRADES.indexOf(type) + 1) * 2}` })))))));
      return;
    }
    if (sim.classes) {
      this.picker.body.replaceChildren(...byClass(data[this.key].grupos).map(([name, list]) => group(name, list.map(([v, type]) => cell(v, type)))));
      return;
    }
    this.picker.body.replaceChildren(...data[this.key].grupos.map(([name, type, list]) => group(name, list.map((entry) => cell(entry, type)))));
  }

  // ---- simular
  say(text, tone = "") {
    this.st.message = text;
    this.st.tone = tone;
  }

  // Los puntos de perfección y las mejoras de cada rango de la concha, al cambiar el nivel a mano.
  resetPoints() {
    if (this.sim.shell) { this.st.shell = shellOrder(this.st.type, this.st.level); this.st.undone = false; }
    if (this.sim.bet) this.rollShells();
    if (this.sim.fairy) this.fairy.reset();
    if (this.st.points) this.st.points.fill(0);
  }

  // El abrillantador quita la última mejora (no dos veces seguidas) y el limpiador, todas.
  undoShell(all) {
    const { st } = this;
    const item = all ? SHELL_CLEAN : SHELL_UNDO;
    st.spent[item] = (st.spent[item] || 0) + 1;
    const grade = st.shell.at(-1);
    st.shell = all ? [] : st.shell.slice(0, -1);
    st.level = st.shell.length;
    st.undone = !all;
    this.say(all ? "La concha vuelve a +0." : `Quitada la última mejora (rango ${grade}): baja a +${st.level}.`, "warn");
    this.render();
  }

  // Cada nivel de perfección da puntos a una característica al azar: 1 hasta el 60, 2 hasta el 80 y de 3 a 5 después.
  addPoints(level) {
    const { points } = this.st;
    const bag = PERFECTION_STATS.flatMap(([, weight], i) => (points[i] < 50 ? Array(weight).fill(i) : []));
    if (!bag.length) return;
    points[bag[Math.floor(Math.random() * bag.length)]] += level > 80 ? 3 + Math.floor(Math.random() * 3) : level > 60 ? 2 : 1;
  }

  run() {
    const { sim, st, levels } = this;
    if (!st.subject) { this.say(`${sim.empty} abajo, en «Seleccionar».`, "warn"); this.renderMain(); return; }
    if (st.preview) { this.say("Antes elige en «Encantar» si te quedas con el resultado nuevo o con el de antes.", "warn"); this.renderMain(); return; }
    const times = st.mode === "one" ? 1 : st.mode === "many" ? st.tries : MAX_ROLLS;
    if (st.mode === "until" && st.target <= st.level) { this.say(`Ya está en ${this.lv(st.level)}: elige ${sim.bet ? "una rareza" : "un nivel"} mayor en «Hasta alcanzar».`, "warn"); this.renderMain(); return; }
    const counts = sim.states.map(() => 0);
    st.fresh = 0; // opciones de hada conseguidas en esta tanda
    let last = null;
    let done = 0;
    while (done < times && levels[st.level] && !(st.mode === "until" && st.level >= st.target)) {
      const result = roll(sim, levels, st);
      if (!result) break;
      last = result;
      done++;
      counts[result.state]++;
      if (result.effect === "up" && st.points) this.addPoints(st.level);
      if (result.effect === "up" && sim.shell) st.undone = false;
      if (result.effect === "up" && sim.fairy) this.fairy.add(st.level);
      if (result.effect === "bet" && (result.reroll || !st.shells.length)) this.rollShells(); // el que no tenía opciones las recibe
      if (result.effect === "lost" && sim.bet) this.resetPoints();
      if (st.broken || result.effect === "lost") break;
    }
    if (!last) this.say(`${sim.brokenLabel}: marca el objeto que lo repara o quita la casilla para seguir.`, "warn");
    else if (done === 1) {
      const [label, tone] = sim.states[last.state];
      this.say(`${last.sure ? "Éxito garantizado" : label}${last.same ? ", pero con una rareza que no mejora: el pergamino la conserva" : last.effect === "bet" ? `: ahora es ${this.lv(st.level)} ${RARE_NAMES[st.level]}` : last.effect === "up" ? `: ahora está a +${st.level}` : last.saved ? (sim.bet ? ": el equipo estaba protegido" : ": el pergamino lo ha evitado") : last.effect === "lost" ? ": el objeto se ha destruido" : last.effect === "down" ? `: baja a +${st.level}` : ""}${last.grade ? ` (rango ${last.grade})` : ""}${last.kept ? ". Los materiales no se han gastado" : ""}${st.fresh ? `. Opción nueva: ${this.fairy.lastText()}` : ""}.`, tone);
    } else {
      const summary = sim.states.map(([label], i) => (counts[i] ? `${label}: ${fmt.format(counts[i])}` : "")).filter(Boolean).join(" · ");
      this.say(`${fmt.format(done)} tiradas. ${summary}.${last.effect === "lost" ? " El objeto se ha destruido." : ""}${st.fresh ? ` Opciones nuevas: ${st.fresh}.` : ""}`, last.effect === "lost" || st.broken ? "warn" : "ok");
    }
    this.render();
  }

  renderStats() {
    const { sim, st, levels } = this;
    const cells = (list) => list.map((n) => el("td", { text: fmt.format(n) }));
    const totals = sim.states.map((_, i) => Object.values(st.stats).reduce((n, row) => n + row[i], 0));
    // Con muchos niveles (perfección) solo se enseñan los que se han intentado.
    const rows = levels.map((_, i) => i).filter((i) => levels.length <= 21 || st.stats[i]);
    let total = 0;
    let unknown = false;
    for (const [v, q] of Object.entries(st.spent)) {
      const price = this.price(Number(v));
      if (price == null) unknown = true;
      else total += price * q;
    }
    this.stats.body.replaceChildren(
      el("div", { class: "op-stats" }, el("table", {},
        el("thead", {}, el("tr", {}, el("th", { text: sim.bet ? "Apostando desde" : "Nivel" }), sim.states.map(([label, tone]) => el("th", { class: `op-${tone}`, text: label })))),
        el("tbody", {}, rows.map((i) => el("tr", {}, el("th", { text: sim.bet ? this.lv(i) : `+${i + 1}` }), cells(st.stats[i] || sim.states.map(() => 0)))),
          el("tr", { class: "op-sum" }, el("th", { text: "Total" }), cells(totals))))),
      el("div", { class: "row" }, el("span", { class: "grow small", text: `Gastado en la simulación: ${fmt.format(Math.round(total))} de oro en ${fmt.format(st.rolls)} ${st.rolls === 1 ? "tirada" : "tiradas"}${unknown ? " (sin contar lo que no tiene precio)" : ""}${this.discount ? ". Aquí no se descuenta lo que tienes" : ""}` }),
        el("button", { type: "button", text: "Reiniciar", onclick: () => { Object.assign(st, { stats: {}, spent: {}, got: {}, rolls: 0, level: 0, broken: false, misses: 0, enchants: 0 }); this.resetPoints(); this.say(""); this.render(); } })));
  }

  // ---- precios: uno por material y servidor, guardado hasta que se cambie a mano o se pida actualizarlo
  priceKey(v) { return `${this.serverId}|${v}`; }

  price(v) { return v === GOLD ? 1 : this.prices[this.priceKey(v)]?.p ?? null; }

  setPrice(key, entry) {
    if (entry) this.prices[key] = entry;
    else delete this.prices[key];
    dbSetting("optimizar-precios", this.prices).catch((e) => console.warn("No puedo guardar los precios:", e));
  }

  have(v) { return this.stock[this.priceKey(v)] || 0; }

  setHave(v, n) {
    if (n > 0) this.stock[this.priceKey(v)] = n;
    else delete this.stock[this.priceKey(v)];
    dbSetting("optimizar-inventario", this.stock).catch((e) => console.warn("No puedo guardar las cantidades:", e));
  }

  // Lo que hay que comprar de un material, quitando lo que ya se tiene si se ha marcado el descuento.
  toBuy(v, q) { return this.discount ? Math.max(0, q - this.have(v)) : q; }

  // Con qué objeto se busca en el bazar: los pergaminos de producción solo se venden sellados. 0: no se vende.
  marketItem(v) { return data.sellados[v] || (itemInfo(v).unsellable ? 0 : v); }

  plan(items, times, gross = false) {
    return craftPlan(items, times, data.recetas, this.crafted, gross || !this.discount ? undefined : (v) => this.have(v));
  }

  // Lo que sale craftear uno comprando lo que no se craftee; null si falta algún precio.
  craftPrice(v) {
    let total = 0;
    for (const [m, q] of data.recetas[v]) {
      const price = this.crafted.has(m) && data.recetas[m] ? this.craftPrice(m) : this.price(m);
      if (price == null) return null;
      total += price * q;
    }
    return total;
  }

  // Los materiales que se enseñan con su precio: los de una tirada o, en crafteo, también los de lo que se craftea.
  lines(cost) {
    if (!cost) return [];
    if (!this.sim.craft) return cost.items.map((item) => ({ ...item, depth: 0 }));
    const { shown, demand } = this.plan(cost.items, 1, true);
    return shown.map(({ v, depth }) => ({ v, depth, q: demand.get(v) }));
  }

  // Lo que cuestan varias tiradas iguales. unknown: materiales que hay que comprar y no tienen precio.
  // En la apuesta es el gasto medio: lo que solo se gasta al fallar va por los fallos esperados.
  bill(cost, times = 1) {
    const bet = this.sim.bet ? betTimes(this.sim, this.levels, this.st, times) : null;
    return bet ? this.betBill(cost, bet) : this.sumBill(cost, times);
  }

  betBill(cost, bet) {
    let total = cost.gold * bet.rolls;
    let unknown = 0;
    for (const item of cost.items) {
      const buy = this.toBuy(item.v, betNeed(item, bet));
      if (!buy) continue;
      const price = this.price(item.v);
      if (price == null) unknown++;
      else total += price * buy;
    }
    return { total, unknown };
  }

  sumBill(cost, times) {
    let total = cost.gold * times;
    let unknown = 0;
    const list = this.sim.craft ? [...this.plan(cost.items, times).buy] : cost.items.map(({ v, q, once }) => [v, this.toBuy(v, once ? q : q * times)]);
    for (const [v, buy] of list) {
      if (!buy) continue;
      const price = this.price(v);
      if (price == null) unknown++;
      else total += price * buy;
    }
    return { total, unknown };
  }

  serverText() { return `Servidor: ${this.view.f.server.selectedOptions[0]?.textContent || "sin elegir"} (se cambia en «Búsquedas»)`; }

  // Una fila con el precio y lo que se tiene de un material. quantity: para cuántas unidades se busca al actualizarlo.
  // depth: a qué nivel va dentro de lo que se craftea. craft: si se puede elegir craftearlo.
  priceRow(v, quantity, changed, { depth = 0, craft = false } = {}) {
    const { n, i } = itemInfo(v);
    const unsellable = !this.marketItem(v);
    const sealed = data.sellados[v];
    const input = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", placeholder: "Sin precio", "aria-label": `Precio por unidad de ${n}` });
    input.addEventListener("input", () => {
      const price = parsePrice(input.value);
      if (price >= 0) this.setPrice(this.priceKey(v), { p: price });
      else if (!input.value.trim()) this.setPrice(this.priceKey(v), null);
      this.noOffers.delete(this.priceKey(v));
      changed();
    });
    const have = el("input", { type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "0", "aria-label": `Cantidad que tienes de ${n}` });
    have.addEventListener("input", () => {
      const count = parsePrice(have.value);
      if (count >= 0 || !have.value.trim()) this.setHave(v, Math.floor(count) || 0);
      changed();
    });
    for (const box of [input, have]) box.addEventListener("blur", changed);
    const need = el("span", { class: "muted small" });
    const note = el("div", { class: "muted small op-price-note" });
    const sum = el("b", { class: "bz-price" });
    const reload = unsellable ? null : el("button", { type: "button", class: "ghost", title: "Actualizar con el precio de NosBazar", "aria-label": `Actualizar el precio de ${n} con NosBazar`, text: "↻", onclick: () => this.updatePrices([[v, quantity()]]) });
    const box = el("div", { class: "op-price-row" }, iconEl(i),
      el("div", { class: "grow" }, el("div", { text: n }), need,
        el("div", { class: "op-price-edit" }, el("label", {}, "Precio", input), reload, el("label", { title: sealed ? "Solo los que ya tengas abiertos" : null }, sealed ? "Abiertos" : "Tengo", have), sum), note));
    if (depth) { box.classList.add("op-sub"); box.style.marginLeft = `${depth * 16}px`; }
    let craftBox = null;
    let craftNote = null;
    if (craft && data.recetas[v]) {
      craftBox = el("input", { type: "checkbox", checked: this.crafted.has(v), onchange: () => {
        if (craftBox.checked) this.crafted.add(v);
        else this.crafted.delete(v);
        localStorage.setItem("gv.optimizar.craftear", JSON.stringify([...this.crafted]));
        this.renderPrices();
        this.rows.get(v).craftBox.focus(); // las filas se han rehecho
      } });
      craftNote = el("span", { class: "muted small" });
      box.append(el("label", { class: "op-check op-craft", title: `Se hace con ${data.recetas[v].map(([m, q]) => `${q} × ${itemInfo(m).n}`).join(", ")}` }, craftBox, "Craftear", craftNote));
    }
    return { v, name: n, unsellable, sealed, craftBox, craftNote, box, input, have, need, note, sum };
  }

  fillRow(row) {
    const key = this.priceKey(row.v);
    const saved = this.prices[key];
    // No se toca la casilla en la que se está escribiendo.
    if (document.activeElement !== row.input) row.input.value = saved ? fmt.format(saved.p) : "";
    if (document.activeElement !== row.have) row.have.value = this.have(row.v) ? fmt.format(this.have(row.v)) : "";
    const when = saved?.t ? new Date(saved.t).toLocaleString("es", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
    row.note.textContent = this.queue.some((job) => job.key === key) ? "Buscando en NosBazar…"
      : this.noOffers.has(key) ? `No hay ofertas en NosBazar${saved ? ": se mantiene el precio anterior" : ": escribe tú el precio"}`
        : !saved ? (row.unsellable ? "No se vende en NosBazar: escribe tú el precio" : "") : !saved.t ? "Precio puesto por ti"
          : `NosBazar${row.sealed ? " (sellado)" : ""}, ${when}${saved.few ? `: solo había ${fmt.format(saved.few)} a la venta` : `, comprando ${fmt.format(saved.q)}`}`;
  }

  renderPrices() {
    const cost = this.cost();
    const items = this.lines(cost);
    this.needs = new Map(items.map(({ v, q }) => [v, q]));
    this.server.textContent = this.serverText();
    // Las filas solo se rehacen si cambian los objetos: así no se pierde lo que se está escribiendo.
    const rowsKey = `${this.key}|${this.serverId}|${items.map(({ v, depth }) => `${v}.${depth}`).join()}`;
    if (rowsKey !== this.rowsKey) {
      this.rowsKey = rowsKey;
      this.rows = new Map(items.map(({ v, depth }) => [v, this.priceRow(v, () => this.needs.get(v) || 1, () => { this.renderPrices(); this.renderStatsIfNeeded(); }, { depth, craft: this.sim.craft })]));
      this.gold = el("div", { class: "op-price-row" });
      this.rowsBox.replaceChildren(...(cost ? [this.gold] : [el("div", { class: "muted", text: this.sim.craft ? "Elige qué fabricar para ver su precio." : "Ya está al nivel máximo." })]), ...[...this.rows.values()].map((r) => r.box));
    }
    if (cost) {
      this.gold.classList.toggle("hidden", !cost.gold);
      this.gold.replaceChildren(iconEl(itemInfo(GOLD).i), el("div", { class: "grow", text: "Oro" }), el("b", { class: "bz-price", text: fmt.format(cost.gold) }));
    }
    const one = cost && this.sim.craft ? this.plan(cost.items, 1) : null;
    for (const { v, q } of items) {
      const row = this.rows.get(v);
      this.fillRow(row);
      const price = this.price(v);
      row.sum.textContent = one?.make.has(v) ? "Se craftea" : price != null ? fmt.format(Math.round(price * (one ? one.buy.get(v) : this.toBuy(v, q)))) : "-";
      if (!row.craftNote) continue;
      const made = this.craftPrice(v);
      row.craftNote.textContent = made == null ? "" : `sale a ${fmt.format(Math.round(made))} la unidad${price == null || price === made ? "" : made < price ? " (más barato que comprarlo)" : " (más caro que comprarlo)"}`;
    }
    this.reload.classList.toggle("hidden", !this.windowPrices().length);
    this.renderTotals(cost);
    this.renderPity();
    this.renderAverage();
    if (this.sim.fairy) this.fairy.render();
  }

  renderTotals(cost = this.cost()) {
    const { craft } = this.sim;
    const n = this.st.tries;
    const all = cost && this.bill(cost, n);
    this.triesLabel.textContent = craft ? "Cantidad a fabricar" : "Cantidad de intentos";
    this.oneLabel.textContent = craft ? "Una pieza" : this.sim.bet ? "Una tirada, de media" : "Una tirada";
    const label = `${fmt.format(n)} ${craft ? (n === 1 ? "pieza" : "piezas") : n === 1 ? "tirada" : "tiradas"}`;
    this.allLabel.textContent = this.sim.bet ? `Hasta ${label}, de media` : label;
    const bet = cost && this.sim.bet ? betTimes(this.sim, this.levels, this.st, n) : null;
    const items = new Map((cost?.items || []).map((item) => [item.v, item]));
    this.oneTotal.textContent = cost ? fmt.format(Math.round(this.bill(cost).total)) : "-";
    this.allTotal.textContent = cost ? fmt.format(Math.round(all.total)) : "-";
    this.missing.textContent = all?.unknown ? `Falta el precio de ${all.unknown} ${all.unknown === 1 ? "objeto" : "objetos"}: no ${all.unknown === 1 ? "está" : "están"} en el total.` : "";
    const plan = cost && craft ? this.plan(cost.items, n) : null;
    const once = new Set((cost?.items || []).filter((item) => item.once).map((item) => item.v));
    const onFail = new Set((cost?.items || []).filter((item) => item.onFail).map((item) => item.v));
    for (const [v, q] of this.needs) {
      const make = plan?.make.get(v);
      const buy = plan ? plan.buy.get(v) : bet ? Math.ceil(this.toBuy(v, betNeed(items.get(v), bet)) - 1e-9) : this.toBuy(v, once.has(v) ? q : q * n);
      this.rows.get(v).need.textContent = `${fmt.format(q)} ${once.has(v) ? "solo al acertar" : onFail.has(v) ? "por fallo" : `por ${craft ? "pieza" : "tirada"}`}${make ? ` · hay que craftear ${fmt.format(make)} para ${label}`
        : this.discount ? (buy ? ` · te faltan ${fmt.format(buy)} para ${label}` : ` · no te hacen falta más para ${label}`) : ""}`;
    }
  }

  // Lo que cuesta de media llegar a R7 y a R8 desde la rareza actual con cada objeto que protege el equipo.
  averageRows() {
    const { sim, st, levels } = this;
    if (!sim.bet || !this.level) return [];
    return [7, 8].filter((goal) => goal <= levels.length && goal > st.level).map((goal) => ({
      goal,
      list: sim.options.filter((o) => usable(o, st.type)).map((o) => {
        const own = { ...st, used: new Set([o.id]) };
        const cost = costOf(sim, this.level, own);
        const bet = betUntil(sim, levels, own, goal);
        const item = cost.items.find((x) => x.scroll);
        return { o, cost, bet, need: betNeed(item, bet), item, ...this.betBill(cost, bet) };
      }).sort((a, b) => !!a.unknown - !!b.unknown || a.total - b.total),
    }));
  }

  renderAverage() {
    if (!this.sim.bet) return;
    const groups = this.averageRows();
    this.average.body.replaceChildren(...(groups.length ? groups.map(({ goal, list }) => el("div", { class: "op-pity-list" },
      el("b", { style: `color:${RARE_COLORS[goal]}`, text: `Hasta ${goal < this.levels.length ? `R${goal} o más` : `R${goal}`}, desde R${this.st.level}` }),
      list.map(({ o, bet, need, total, unknown }) => el("div", { class: "op-pity-row" },
        el("div", { class: "op-total" }, el("span", { class: "small", text: o.label }), el("b", { text: unknown ? "Falta algún precio" : fmt.format(Math.round(total)) })),
        el("div", { class: "muted small", text: `${fmt.format(Math.round(bet.rolls))} ${Math.round(bet.rolls) === 1 ? "tirada" : "tiradas"} · ${fmt.format(Math.ceil(need - 1e-9))} ${Math.ceil(need - 1e-9) === 1 ? "objeto" : "objetos"}` }))))) : [el("div", { class: "muted", text: "Ya está al nivel máximo." })]),
      el("div", { class: "muted small", text: `Es una media: algunas veces costará mucho menos y otras, varias veces más. «Actualizar precios» busca también los de estos objetos.${this.discount ? " Descontado lo que tienes." : ""}` }));
  }

  // Las filas de la barra: qué cuesta asegurar cada nivel, aunque aún no se haya llegado a él.
  pityRows() {
    const { sim, st, levels } = this;
    return sim.pityFrom ? levels.map((_, i) => i).filter((i) => i >= st.level && pityOf(sim, levels, i)).map((i) => ({ index: i, ...pityCost(sim, levels, i, st) })) : [];
  }

  renderPity() {
    const { st } = this;
    if (!this.sim.pityFrom) return;
    const rows = this.pityRows();
    const now = pityOf(this.sim, this.levels, st.level);
    // Para poner la barra que ya se tenga en el juego. No se rehace mientras se escribe en ella.
    if (this.missesKey !== `${st.level}|${now}` || !this.missesInput) {
      this.missesKey = `${st.level}|${now}`;
      this.missesInput = el("input", { type: "number", min: "0", max: String(now), step: "1", "aria-label": "Fallos acumulados", oninput: () => {
        st.misses = Math.min(now, Math.max(0, Math.round(Number(this.missesInput.value)) || 0));
        this.renderMain();
        this.renderPity();
      } });
      this.missesInput.addEventListener("change", () => { this.missesInput.value = String(st.misses); });
      this.pityHead = el("label", { class: `op-tries${now ? "" : " hidden"}` }, "Fallos que ya llevas", this.missesInput);
      this.pityList = el("div", { class: "op-pity-list" });
      this.pity.body.replaceChildren(this.pityHead, this.pityList,
        el("div", { class: "muted small", text: "Es el gasto máximo: puede salir antes. Cuenta con pergamino de protección en todas las tiradas y no incluye los amuletos para quitar el nivel fijado." }));
    }
    if (document.activeElement !== this.missesInput) this.missesInput.value = String(st.misses);
    this.pityList.replaceChildren(...(rows.length ? rows.map((r) => {
      const { total, unknown } = this.bill(r, r.rolls);
      return el("div", { class: "op-pity-row" },
        el("div", { class: "op-total" }, el("span", { text: `+${r.index + 1}` }), el("b", { text: unknown ? "Falta algún precio" : fmt.format(Math.round(total)) })),
        el("div", { class: "muted small", text: `${fmt.format(r.rolls - 1)} ${r.rolls === 2 ? "fallo" : "fallos"}${r.done ? " más" : ""} + la tirada segura${unknown ? "" : this.discount ? " · descontado lo que tienes" : ` · ${fmt.format(Math.round(total / r.rolls))} por tirada`}` }));
    }) : [el("div", { class: "muted", text: "Ya está al nivel máximo." })]));
  }

  renderStatsIfNeeded() { if (!this.sim.craft) this.renderStats(); }

  triesChanged() {
    const n = Math.round(Number(this.tries.value));
    this.st.tries = Math.min(99999, Math.max(1, n || 1));
    this.renderTotals();
    if (!this.sim.craft) this.renderLevel();
  }

  // ---- actualizar con NosBazar: solo cuando se pide, de uno en uno
  // Lo de la ventana abierta: la tirada actual y, si lo hay, lo que falte para los éxitos garantizados.
  windowPrices() {
    if (this.sim.fairy) return this.fairy.priceList(this.needs).filter(([v]) => this.marketItem(v));
    const list = new Map(this.needs);
    for (const { items } of this.pityRows()) for (const { v, q } of items) if (!this.needs.has(v)) list.set(v, Math.max(q, list.get(v) || 0));
    for (const { list: rows } of this.averageRows()) for (const { item, need } of rows) if (!this.needs.has(item.v)) list.set(item.v, Math.max(Math.ceil(need), list.get(item.v) || 0));
    for (const [v, q] of this.sim.tools || []) if (!list.has(v)) list.set(v, q);
    return [...list].filter(([v]) => this.marketItem(v));
  }

  // El aviso de cómo va, con su botón de parar; hay uno en cada ventana.
  progressBox() {
    const text = el("span", { class: "muted small grow", role: "status" });
    const stop = el("button", { type: "button", class: "hidden", text: "Parar", onclick: () => this.stopUpdate() });
    this.progress.push({ text, stop });
    return el("div", { class: "row op-progress" }, text, stop);
  }

  tell(message) {
    for (const { text, stop } of this.progress) {
      text.textContent = message;
      stop.classList.toggle("hidden", !this.queue.length);
    }
  }

  stopUpdate() {
    this.queue = [];
    this.stopped = this.updating;
    this.tell("Actualización parada. Los precios ya encontrados se han guardado.");
    this.pricesChanged();
  }

  // Tras cambiar un precio desde fuera de las filas: se repasa lo que esté abierto.
  pricesChanged() {
    if (this.shown && this.key) { this.renderPrices(); this.renderStatsIfNeeded(); }
    if (!this.materialsPage.classList.contains("hidden")) for (const row of this.listRows) this.fillRow(row);
    this.wheel.refresh();
    this.profit.refresh();
  }

  updatePrices(list) {
    const server = this.serverId;
    if (!server) { this.tell("Espera a que se cargue la lista de servidores."); return; }
    for (const [v, q] of list) {
      const key = this.priceKey(v);
      if (!this.queue.some((job) => job.key === key)) this.queue.push({ key, server, v, market: this.marketItem(v), q });
    }
    this.pricesChanged();
    if (!this.updating) this.work();
  }

  async work() {
    this.updating = true;
    let done = 0;
    try {
      while (this.queue.length) {
        const { server } = this.queue[0];
        const group = this.queue.filter((job) => job.server === server).slice(0, GROUP);
        const active = () => group.some((job) => this.queue.includes(job)); // al parar se vacía la cola
        await searchPrices(group, (vnums, index) => this.askPrices(server, vnums, index, active, () => `${done + 1} de ${done + this.queue.length}`), (job, found) => {
          this.queue = this.queue.filter((other) => other !== job);
          done++;
          if (found.offers) {
            this.noOffers.delete(job.key);
            this.setPrice(job.key, { p: found.price, t: Date.now(), q: job.q, ...(found.enough ? {} : { few: found.total }) });
          } else this.noOffers.add(job.key);
        });
        if (this.stopped) { this.stopped = false; done = 0; }
        this.pricesChanged();
      }
      if (done) this.tell(`${done === 1 ? "Precio actualizado" : `${fmt.format(done)} precios actualizados`}.`);
    } catch (e) {
      this.queue = [];
      this.tell(`${e.message} Los precios ya encontrados se han guardado: vuelve a pulsar «Actualizar» para seguir.`);
      this.pricesChanged();
    } finally {
      this.updating = false;
    }
  }

  // Una página de anuncios de varios materiales; si NosBazar la rechaza, se espera y se repite. null: se ha parado.
  async askPrices(server, vnums, index, active, step) {
    this.pricesChanged(); // se enseña lo encontrado hasta ahora
    for (let attempt = 0; ; attempt++) {
      while (active() && this.view.busy) {
        this.tell("Los precios se buscan al acabar la búsqueda en curso.");
        await sleep(1000);
      }
      if (!active()) return null;
      this.tell(`Buscando precios en NosBazar (${step()})…`);
      try {
        const { items } = await apiSearch({ server, lang: "ES", filters: { index, category: 0, sub_category: 0, level: 0, rare: 0, upgrade: 0, order: 0, vnum: vnums } });
        return active() ? items : null;
      } catch (e) {
        if (!active()) return null;
        if (attempt >= RETRIES) throw e;
        const wait = 10 * (attempt + 1);
        this.tell(`NosBazar no ha respondido (suele ser por muchas peticiones seguidas). Reintento en ${wait} s…`);
        for (let i = 0; i < wait && active(); i++) await sleep(1000);
      }
    }
  }
  // ---- todos los materiales
  // Los de los simuladores salen una vez, en el primer apartado que los usa; los de crafteo, todos en su acto. Siempre con lo máximo que pide una tirada (o pieza).
  materials() {
    const extras = "Pergaminos y otros objetos";
    const groups = new Map([...Object.values(SIMS).filter((s) => !s.craft).map((s) => s.menu), extras].map((name) => [name, []]));
    const seen = new Map();
    const add = (name, v, q) => {
      const known = seen.get(v);
      if (known) { known.q = Math.max(known.q, q); return; }
      const entry = { v, q };
      seen.set(v, entry);
      groups.get(name).push(entry);
    };
    for (const [key, sim] of Object.entries(SIMS)) {
      if (sim.craft) continue;
      for (const [index, level] of data[key].niveles.entries()) {
        for (const type of Object.keys(level.m)) {
          for (const { v, q } of costOf(sim, level, { type, level: index, used: new Set(), frostale: this.frostale }).items) add(sim.menu, v, q);
        }
        for (const o of sim.options) add(extras, o.item(index), 1);
      }
      for (const [v, q] of sim.tools || []) add(extras, v, q);
    }
    // En cada acto, los materiales de sus recetas y después lo que haría falta para una pieza crafteándolos todos.
    const every = new Set(Object.keys(data.recetas).map(Number));
    for (const [level, name] of ACTS) {
      const plans = data.crafteo.filter((r) => r.nivel === level).map(craftItems);
      const direct = new Map();
      const inner = new Map();
      const keep = (map, v, q) => map.set(v, Math.max(q, map.get(v) || 0));
      for (const items of plans) for (const { v, q } of items) keep(direct, v, q);
      for (const items of plans) for (const [v, q] of craftPlan(items, 1, data.recetas, every).demand) if (!direct.has(v)) keep(inner, v, q);
      groups.set(`Crafteo: ${name}`, [...direct, ...inner].map(([v, q]) => ({ v, q })));
    }
    // Lo que se vende y lo que se gasta en «Beneficio de crafteo», si no está ya en otro apartado.
    const listed = new Set([...groups.values()].flat().map(({ v }) => v));
    const others = new Map();
    for (const { v, m } of this.profitRecipes()) for (const [item, q] of [[v, 1], ...m]) if (!listed.has(item)) others.set(item, Math.max(q, others.get(item) || 0));
    groups.set("Otros crafteos", [...others].map(([v, q]) => ({ v, q })));
    return groups;
  }

  // Prepara la página de materiales. Devuelve si se puede enseñar.
  async openMaterials() {
    if (!await this.prepare()) return false;
    this.back.classList.toggle("hidden", !this.key);
    if (this.key) this.back.textContent = `← ${this.sim.menu}`;
    this.listServer.textContent = this.serverText();
    this.listRows = [];
    this.listGroups = [...this.materials()].filter(([, entries]) => entries.length).map(([name, entries]) => {
      const rows = entries.map(({ v, q }) => this.priceRow(v, () => q, () => this.fillRows()));
      this.listRows.push(...rows);
      const sellable = entries.filter((_, i) => !rows[i].unsellable).map(({ v, q }) => [v, q]);
      const box = el("section", { class: "op-pane op-list-group" }, el("div", { class: "op-title", text: name }),
        el("div", { class: "op-body" },
          sellable.length ? el("button", { type: "button", text: `↻ Actualizar ${name.startsWith("Crafteo: ") ? `los ${sellable.length} del ${name.slice(9)}` : sellable.length === 1 ? "este" : `estos ${sellable.length}`}`, onclick: () => this.updatePrices(sellable) })
            : el("div", { class: "muted small", text: "Estos materiales no se venden en NosBazar: escribe tú su precio." }),
          el("div", { class: "op-list" }, rows.map((r) => r.box))));
      const tab = el("button", { type: "button", class: "av-tab", onclick: () => { this.listTab = name; this.listFilter.value = ""; this.filterMaterials(); } },
        el("span", { text: name }), el("span", { class: "av-tab-count", text: String(entries.length) }));
      return { name, tab, box, rows, sellable };
    });
    this.listTab ||= this.listGroups[0].name;
    this.listTabs.replaceChildren(...this.listGroups.map((g) => g.tab));
    this.listBody.replaceChildren(...this.listGroups.map((g) => g.box));
    this.filterMaterials();
    this.fillRows();
    return true;
  }

  // Un material puede estar en varios apartados: se busca una vez, para la cantidad mayor.
  allSellable() {
    const list = new Map();
    for (const [v, q] of this.listGroups.flatMap((g) => g.sellable)) list.set(v, Math.max(q, list.get(v) || 0));
    return [...list];
  }

  fillRows() { for (const row of this.listRows) this.fillRow(row); }

  // Se ve la sección elegida; al escribir en el filtro, lo que coincida de todas.
  filterMaterials() {
    const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const text = plain(this.listFilter.value.trim());
    const found = new Set(); // al filtrar, cada material sale una sola vez
    for (const { name, tab, box, rows } of this.listGroups) {
      const on = !text && name === this.listTab;
      tab.classList.toggle("on", on);
      tab.setAttribute("aria-pressed", String(on));
      let shown = 0;
      for (const row of rows) {
        const match = plain(row.name).includes(text) && !(text && found.has(row.v));
        if (match) found.add(row.v);
        row.box.classList.toggle("hidden", !match);
        if (match) shown++;
      }
      box.classList.toggle("hidden", text ? !shown : !on);
    }
  }
}

export { SIMS };
