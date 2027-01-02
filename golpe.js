// Cálculo del daño de un golpe de personaje contra un monstruo. Solo cuentas: la página está en dano.js.
// Los pasos son los que documenta NosCore (github.com/NosCoreIO/NosCore), contrastados con nosapki.com/es/calculators/dmg_pve;
// donde no coinciden (orden de los %, opciones de la otra arma) se sigue a NosApki.
import { statValue, bonusesOf } from "./puntos.js";

export const ELEMENTS = ["Ninguno", "Fuego", "Agua", "Luz", "Tinieblas"];
export const KINDS = ["Cuerpo a cuerpo", "A distancia", "Mágico"];
export const CLASSES = ["Aventurero", "Espadachín", "Arquero", "Mago", "Artista marcial"];
// Lo que crecen fuerza, agilidad e inteligencia cada 10 niveles, por clase.
const GROWTH = [[10, 10, 10], [18, 12, 10], [13, 16, 11], [10, 12, 18], [15, 13, 12]];
// Ataque que cuenta con cada arma: [característica, lo que se suma, tipo de ataque] de la principal y de la secundaria.
const HANDS = [
  [[0, 0, 0], [1, 0, 1]],
  [[0, 0, 0], [1, 0, 1]],
  [[1, 50, 1], [0, 0, 0]],
  [[2, 0, 2], [1, 0, 1]],
  [[0, 0, 0], [1, 20, 1]],
];
// Ventaja por diferencia de mejora entre el arma y la armadura.
const LEAD = [0, 0.1, 0.15, 0.22, 0.32, 0.43, 0.54, 0.65, 0.9, 1.2, 2];
// Multiplicador del elemento, del que ataca (fila) al que recibe (columna): ninguno, fuego, agua, luz y tinieblas.
const ELEMENT_RATE = [[1, 1, 1, 1, 1], [1.3, 1, 2, 1, 1.5], [1.3, 2, 1, 1.5, 1], [1.3, 1.5, 1, 1, 3], [1.3, 1, 1.5, 3, 1]];
// Defensa de cada raza sin armadura, de cerca, de lejos y mágica: nivel · num / den (sumando antes resto) + fijo.
const BASE_DEFENCE = {
  0: [[1, 2, 1, 15], [1, 2, 0, 14], [1, 2, 1, 10]],
  1: [[1, 1, 0, 19], [1, 1, 0, 17], [1, 1, 0, 18]],
  2: [[3, 4, 1, 14], [1, 2, 1, 15], [2, 5, 3, 14]],
  3: [[1, 2, 1, 14], [1, 2, 1, 15], [1, 2, 1, 14]],
  4: [[3, 5, 4, 16], [3, 5, 4, 17], [1, 1, 0, 16]],
  5: [[2, 5, 0, 13], [2, 5, 0, 14], [2, 5, 0, 13]],
  6: [[1, 2, 0, 11], [1, 2, 1, 15], [3, 4, 1, 24]],
  8: [[0, 1, 0, 10], [0, 1, 0, 11], [0, 1, 0, 10]],
};
const NAKED = [10, 11, 10]; // lo que tendría sin ponerse nada: no es de la armadura
const ARMOUR_STEP = [10, 20, 5];
// HP de cada raza: lo que cuenta su nivel (nivel · num / den, sumando antes resto, + paso) y el fijo.
const HP_CURVE = [[1, 1, 0, 2, 105], [2, 1, 0, 9, 405], [3, 2, -1, 0, 105], [1, 1, 0, 0, 205], [6, 5, 4, 4, 605], [4, 5, 1, -3, 305], [1, 1, 0, -7, 105]];
const HP_TENTHS = [[82, 35], [72, 25], [62, 18], [52, 15], [37, 12], [0, 10]];

const RACES = [
  ["Planta de nivel bajo", "Animal de nivel bajo", "Monstruo de nivel bajo", "Dragón de nivel bajo", "Robot de nivel bajo"],
  ["Planta de nivel alto", "Animal de nivel alto", "Monstruo de nivel alto", "Dragón de nivel alto", "Robot de nivel alto"],
  ["Duende", "Ardilla", "Catsy"],
  ["Humano", "Elfo", "Mitad", "Demonio", "Orco", "Dragoniano", "Mullan"],
  ["Ángel", "Diablo", "Medio ángel"],
  ["Zombi de nivel bajo", "Zombi de nivel alto", "Vampiro"],
  ["Alma de nivel bajo", "Alma de nivel alto", "Espíritu de nivel bajo", "Espíritu de nivel alto"],
  ["Aparato", "Muñeca"],
];
// El lugar que ocupa su icono entre los de todas las razas, o -1 si el juego no tiene: de las almas solo está el primero.
export const raceIcon = ({ race, type }) => (RACES[race]?.[type] && (race < 6 || (race === 6 && type === 0)) ? RACES.slice(0, race).flat().length + type : -1);
export const raceName = (mob) => RACES[mob.race]?.[mob.type] || "Otro";

// Bonos que pueden dar las armas y el resto del equipo. how: «attack», % que sube el ataque (los de las conchas);
// «final», % que multiplica el daño ya calculado (los de runas y hadas). against: contra qué monstruos cuenta.
const levelled = (type) => (mob) => mob.race <= 1 && mob.type === type;
const any = () => true;
const ELEMENT_ROWS = (id, before, after = "") => ELEMENTS.slice(1).map((name, i) => [`${id}${i + 1}`, `${before} ${name.toLowerCase()}${after}`, ""]);
// Los de las conchas: de las armas, solo cuentan los de la que pega.
const SHELL = [
  ["attack", "Daños aumentados", ""], ["attackPct", "Aumenta el daño", "%", "attack", any], ["crit", "Probabilidad de crítico", "%"], ["critDmg", "Daño crítico", "%"],
  ...ELEMENT_ROWS("el", "Elemento"), ["elAll", "Todos los elementos", ""],
  ["plants", "Daño a plantas", "%", "attack", levelled(0)], ["animals", "Daño a animales", "%", "attack", levelled(1)], ["demons", "Daño a demonios", "%", "attack", levelled(2)],
  ["undead", "Daño a zombis", "%", "attack", (mob) => mob.race === 5], ["furry", "Daño a duendes, catsys y ardillas", "%", "attack", (mob) => mob.race === 2],
  ["bosses", "Daño a jefes de mapa", "%", "attack", (mob) => mob.boss],
];
// Los propios de cada pieza (en naranja en su ficha), las runas y las opciones del hada: cuentan siempre.
const OWN = [
  ["ownAttack", "Varios ataques (ataque fijo)", ""], ["allPct", "Todas las fuerzas de ataque", "%", "final", any], ["ownCrit", "Probabilidad de crítico", "%"], ["ownCritDmg", "Daño crítico", "%"],
  ...ELEMENT_ROWS("ownEl", "Elemento"), ["ownElAll", "Todos los elementos", ""], ["fairy", "Elemento del hada", ""],
  ["monsters", "Daño contra monstruos", "%", "final", any], ["dragons", "Daño a dragones de nivel alto", "%", "final", (mob) => mob.race === 1 && mob.type === 3],
  ["resist", "Resistencias que quitas al objetivo", ""], ...ELEMENT_ROWS("resist", "Resistencia a", " que quitas"),
];
// Bonos que solo dan las piezas del equipo. place: solo cuentan pegando en ese sitio.
const GEAR = [
  ["attack0", "Ataque cuerpo a cuerpo", ""], ["attack1", "Ataque a distancia", ""], ["attack2", "Ataque mágico", ""], ["attackUp", "Todos los ataques", "%", "late", any], ["familyUp", "Todos los ataques", "%", "apart", any],
  ["up0", "Ataques cuerpo a cuerpo", "%"], ["up1", "Ataques a distancia", "%"], ["up2", "Ataques mágicos", "%"],
  ["plus", "Nivel de ataque del arma", ""], ["morale", "Moral", ""],
  ...[["lowPlants", "plantas de nivel bajo", 0, 0], ["lowAnimals", "animales de nivel bajo", 0, 1], ["goblins", "duendes", 2, 0], ["catsys", "catsys", 2, 2], ["angels", "ángeles", 4, 0], ["devils", "diablos", 4, 1], ["fiends", "demonios", 3, 3]]
    .map(([id, name, race, type]) => [id, `Daño a ${name}`, "%", "final", (mob) => mob.race === race && mob.type === type]),
  ...[["lowSealed", "vasos sellados", "sealed"], ["lowDeath", "el Reino de la Muerte", "death"]].map(([id, name, place]) => [id, `Daño a monstruos de nivel bajo en ${name}`, "%", "final", (mob) => mob.race === 0, place]),
  ["lowMonsters", "Daño a monstruos de nivel bajo", "%", "final", (mob) => mob.race === 0 && mob.type === 2], ["lowSouls", "Daño a almas de nivel bajo", "%", "final", (mob) => mob.race === 6 && mob.type === 0],
  ["lowUndead", "Daño a zombis de nivel bajo", "%", "final", (mob) => mob.race === 5 && mob.type === 0],
  ...[["act8", "Daño en el acto 8"], ["act9", "Daño en el acto 9"], ["act10", "Daño en el acto 10"], ["sealed", "Daño en vasos sellados"], ["death", "Daño en el Reino de la Muerte"]].map(([id, name]) => [id, name, "%", "final", any, id]),
  ["raid", "Todos los ataques en raids", "%", "late", any, "raid"], ["sealedAttack", "Ataque en vasos sellados", "%", "late", any, "sealed"], ["glacernon", "Ataque en Glacernon", "%", "late", any, "glacernon"],
];
export const PLACES = [["", "En otro sitio"], ["raid", "Raid"], ["act8", "Acto 8"], ["act9", "Acto 9"], ["act10", "Acto 10"], ["sealed", "Vasos sellados"], ["death", "Reino de la Muerte"], ["glacernon", "Glacernon"]];
const option = (own) => ([id, name, unit, how, against, place]) => ({ id, name, unit, how, against, place, own });
export const SHELL_OPTIONS = SHELL.map(option(false));
export const OWN_OPTIONS = OWN.map(option(true));
export const OPTIONS = [...SHELL_OPTIONS, ...OWN_OPTIONS, ...GEAR.map(option(true))];
const pick = (...ids) => ids.map((id) => OWN_OPTIONS.find((o) => o.id === id));
// Las que pueden salir en una runa de arma y en un hada, de las que influyen en el daño a monstruos.
export const RUNE_OPTIONS = pick("ownAttack", "allPct", "ownCrit", "ownCritDmg", "monsters", "dragons", "fairy");
export const FAIRY_OPTIONS = pick("ownAttack", "allPct", "ownCritDmg", "fairy");

// Una fila de datos/dano.json.
export function readMonster([id, name, level, hero, race, type, element, fire, water, light, dark, armour, close, far, magic, plus, boss, hp]) {
  return { id, name, level, hero, race, type, element, resist: [0, fire, water, light, dark], armour, extra: [close, far, magic], plus, boss: !!boss, hp };
}
export function readSkill([id, name, owner, kind, second, element, attack, power, cooldown, crit, critDmg]) {
  return { id, name, owner, kind, second: !!second, element, attack, power, cooldown: cooldown / 10, crit, critDmg };
}

// data: de las armas, nivel, daño mínimo y máximo sin rareza, % de crítico y de daño crítico; de las hadas, elemento y % de base; del resto, nivel.
export function readPiece([id, name, slot, classes, hero, data, effects]) {
  const piece = { id, name, slot, classes, hero: !!hero, effects };
  if (slot === 10) return { ...piece, level: 0, element: data[0], percent: data[1] };
  return slot === 0 || slot === 5 ? { ...piece, level: data[0], min: data[1], max: data[2], crit: data[3], critDmg: data[4] } : { ...piece, level: data[0] };
}

// Qué da cada efecto del juego, «tipo.subtipo». Contrastado pieza a pieza con NosApki.
const PIECE_OPTIONS = { "3.0": "ownAttack", 3.1: "attack0", 3.2: "attack1", 3.3: "attack2", 3.4: "plus", 4.4: "monsters", "5.0": "ownCrit", 5.1: "ownCritDmg",
  "7.0": "ownEl1", 7.1: "ownEl2", 7.2: "ownEl3", 7.3: "ownEl4", 7.4: "ownElAll", 8.1: "ownEl1", 10.4: "act8", "17.0": "morale", 44.1: "allPct",
  "96.0": "fairy", 96.2: "monsters", "99.0": "lowPlants", 99.1: "lowAnimals", 99.3: "goblins", 99.4: "catsys", 100.1: "angels", 100.2: "devils", "101.0": "lowDeath", 101.1: "lowSealed", 103.1: "up0", 103.2: "up1", 103.3: "up2", 99.2: "lowMonsters", "100.0": "lowSouls", 100.3: "lowUndead", "103.0": "attackUp", 123.4: "act9", 128.2: "act10", "131.0": "raid" };
const PIECE_RESIST = { "14.0": "resist", 14.1: "resist1", 14.2: "resist2", 14.3: "resist3", 14.4: "resist4" }; // bajan la del objetivo cuando son negativos
const PIECE_PAIRS = { 90.1: ["sealed", "death"], 90.3: ["sealedAttack", "glacernon"] };
const PIECE_CHANCES = { "8.0": ["attack"], "84.0": ["defence"], 86.2: ["damage", true], 96.1: ["fairy"] }; // true: solo contra monstruos de tu nivel o más
const PIECE_SP = { "102.0": 0, 102.1: 1, 102.2: 2, 102.3: 3 };
// Los que no se cuentan, como tampoco hace NosApki: se avisa.
const PIECE_NOTES = { ...Object.fromEntries(["fuego", "agua", "luz", "tinieblas"].map((name, i) => [`93.${i}`, (v) => `+${v} % de elemento ${name}`])), 93.4: (v) => `+${v} % de todos los elementos`, "24.0": (_, v) => `+${v} de daño a una raza de monstruos` };

// Los bonos de una pieza: { options, chances, sp, notes }. sp son puntos de SP de ataque, defensa, elemento y HP/MP.
export function pieceBonus(piece) {
  const options = {}, chances = [], sp = [0, 0, 0, 0], notes = [];
  const add = (id, value) => { if (value > 0) options[id] = (options[id] || 0) + value; };
  for (const [type, sub, first, second] of piece.effects) {
    const key = `${type}.${sub}`;
    const a = first / 4, b = second / 4;
    if (PIECE_OPTIONS[key]) add(PIECE_OPTIONS[key], a);
    else if (PIECE_RESIST[key]) add(PIECE_RESIST[key], -a);
    else if (PIECE_PAIRS[key]) PIECE_PAIRS[key].forEach((id, i) => add(id, [a, b][i]));
    else if (key === "5.2") { if (a > 0 && b > 0) chances.push({ kind: "damage", chance: b, percent: a }); }
    else if (PIECE_CHANCES[key]) { const [kind, high] = PIECE_CHANCES[key]; if (a > 0 && b > 0) chances.push({ kind, chance: a, percent: b, ...(high ? { high } : {}) }); }
    else if (key in PIECE_SP) { if (a > 0) sp[PIECE_SP[key]] += a; }
    else if (key === "49.3") sp.forEach((_, i) => { sp[i] += a; }); // todos los puntos
    else if (PIECE_NOTES[key] && a > 0) notes.push(PIECE_NOTES[key](a, b));
  }
  return { options, chances, sp, notes };
}

// Conjuntos que dan daño: no están en los datos de cada pieza, solo en su descripción. slots: qué tiene que llevarse en cada hueco.
const SETS = [
  { name: "País de las maravillas", slots: { 13: /^Atuendo del país de las maravillas/, 14: /^Tocado del país de las maravillas/ }, options: { allPct: 5 } },
  { name: "Esqueleto", slots: { 13: /^Disfraz de esqueleto/, 14: /^Máscara de esqueleto/ }, options: { allPct: 5 } },
  { name: "Dinosaurio", slots: { 14: /^Cabeza de dinosaurio de peluche/, 16: /^Alas de dinosaurio/ }, options: { allPct: 5 } },
  { name: "Dimensiomante", slots: { 6: /^Collar de dimensiomante/, 7: /^Anillo de dimensiomante/, 8: /^Brazalete de dimensiomante/ }, options: { allPct: 3 } },
  { name: "Faraón", slots: { 14: /^Tocado Nemes/, 16: /^Alas de Nejbet/ }, options: { fairy: 7 } },
  { name: "Muerte lancera", slots: { 13: /^Coraza de muerte lancera/, 14: /^Yelmo cadavérico de muerte lancera/ }, options: { sealed: 5, death: 10 } },
  { name: "Verano", slots: { 13: /^(Atuendo de rafting|Atuendo de regatista|Atuendo de buzo|Traje de buceo deportivo)/, 14: /^(Visera de rafting|Gorra de capitán|Regulador de buceo|Set de esnórquel)/ }, chances: [{ kind: "damage", chance: 10, percent: 30, high: true }] },
];
// worn: las piezas puestas, por hueco.
export const setsOf = (worn) => SETS.filter(({ slots }) => Object.entries(slots).every(([slot, name]) => worn[slot] && name.test(worn[slot].name)))
  .map(({ name, options = {}, chances = [] }) => ({ set: true, name: `Conjunto: ${name}`, options, chances, sp: [0, 0, 0, 0], notes: [] }));

// Objetos que se usan y duran unos días. Lo que dan solo está en su descripción; como los conjuntos, multiplican aparte del equipo.
export const BOOSTS = [
  { id: 13306, name: "Orden heroica", options: { allPct: 3, ownCrit: 2, ownCritDmg: 10, attack2: 200, fairy: 10 } },
  { id: 13307, name: "Orden disciplinaria", options: {}, about: "+3.000 de HP y MP, +5 a tus resistencias y 10 % menos de daño crítico recibido: no cambia el daño que haces." },
  { id: 5655, name: "Medalla conmemorativa", options: { allPct: 10 } },
].map((boost) => ({ set: true, chances: [], sp: [0, 0, 0, 0], notes: [], ...boost }));

// Habilidades pasivas y efectos de familia, con los grupos y números de NosApki: de cada grupo solo se puede tener una opción.
// Valores de los textos del juego; en las cinco primeras pasivas, el total que se acumula al subirlas. Los que solo dan defensa no cambian el daño.
const all = (ownAttack) => ({ ownAttack });
const tiers = (id, kind, values) => ["Bajo", "Medio", "Alto"].map((name, i) => [id + i, name, kind ? { [kind]: values[i] } : {}]);
export const PASSIVES = [
  [0, "Ataque Intensivo", tiers(20, "attack0", [3, 12, 30])],
  [1, "Formación de Rapidez", tiers(24, "attack1", [3, 12, 30])],
  [2, "Aumento de Inteligencia", tiers(28, "attack2", [4, 15, 35])],
  [6, "Fuerza de Ataque efectivo", tiers(44, "ownAttack", [2, 6, 20])],
  [7, "Autodefensa", tiers(48)],
  [21, "Monumento al héroe olvidado D", [[96, "1", { attack0: 80 }], [106, "2", { attack0: 100 }]]],
  [22, "Monumento al héroe olvidado S", [[97, "1", { attack1: 80 }], [107, "2", { attack1: 100 }]]],
  [23, "Monumento al héroe olvidado J", [[98, "1", { attack2: 80 }], [108, "2", { attack2: 100 }]]],
  [26, "Estrategia de defensa de Lord Cuarry", [[101, "1", {}], [111, "2", {}]]],
  [27, "Estrategia de ataque de Lord Cuarry", [[102, "1", all(30)], [112, "2", all(50)]]],
  [32, "Libros de la destreza", [[114, "Libro del Loa águila", { attack1: 120 }], [123, "Agilidad dragoniana", { attack1: 150 }], [131, "Investigación cognitiva de Techron", { attack1: 200 }], [142, "Libro dimensional olvidado", { attack1: 276 }]]],
  [33, "Libros de la sabiduría", [[115, "Libro del Loa serpiente", { attack2: 120 }], [124, "Intelecto dragoniano", { attack2: 150 }], [132, "Investigación cerebral de Techron", { attack2: 220 }], [143, "Libro dimensional olvidado", { attack2: 276 }]]],
  [34, "Libros del poder", [[116, "Libro del Loa león", { attack0: 120 }], [125, "Poder dragoniano", { attack0: 150 }], [133, "Investigación ósea de Techron", { attack0: 200 }], [144, "Libro dimensional olvidado", { attack0: 276 }]]],
  [36, "Manual de pescador profesional", [[118, "", all(50)]]],
  [37, "Entrenamiento de poder para cocineros", [[119, "Básico", all(30)], [120, "Avanzado", all(50)], [121, "Experto", all(100)]]],
  [38, "Instrucción de entrenador de mascotas", [[127, "1", all(25)], [128, "2", all(50)], [129, "3", all(100)]]],
  [41, "Manual del guerrero", [[138, "", all(100)]]],
  [42, "Investigación frutal", [[139, "Avanzada", all(30)], [150, "Para expertos", all(50)]]],
  [43, "Guía de las catacumbas", [[140, "Del explorador", all(50)], [152, "De experto", all(75)]]],
  [44, "Libro dimensional del poder de las Hadas", [[146, "", { fairy: 5 }]]],
];
// Aquí el número de cada opción es su nivel contando desde 0. Los % van aparte y multiplican.
const levels = (...list) => list.map((options, i) => [i, list.length > 1 ? `Nivel ${i + 1}` : "", options]);
export const FAMILY = [
  [0, "Poderes de ataque y defensa", levels(...[1, 2, 4, 6, 8, 10, 12, 15].map((allPct) => ({ allPct }))), 2501],
  [14, "Elemento de hada", levels({ fairy: 10 }), 7261],
  [22, "Todas las defensas", levels({}), 7254],
  [28, "Daños contra demonios", levels({ fiends: 3 }), 7257],
  [29, "Daños contra ángeles", levels({ angels: 3 }), 7258],
  [30, "Probabilidad de crítico y ataque mágico", levels({ ownCrit: 2, attack2: 100 }), 7259],
  [31, "Daño crítico y ataque mágico", levels({ ownCritDmg: 10, attack2: 100 }), 7260],
  [32, "Elemento del hada equipada", levels({ fairy: 5 }), 7261],
  [33, "Resistencia elemental del enemigo", levels({ resist: 1 }), 7262],
  [35, "Daños contra dragones de nivel alto (1)", levels({ dragons: 2 }), 7264],
  [36, "Daños contra dragones de nivel alto (2)", levels({ dragons: 2 }), 7264],
  [37, "Todos los ataques", levels({ ownAttack: 100 }), 7265],
  [43, "Ataque del explorador (no en las catacumbas)", levels(...[3, 5, 7].map((familyUp) => ({ familyUp }))), 7265],
];
// Los bonos de lo elegido. chosen: { grupo: posición de la opción, empezando en 1 }; 0, ninguna.
export const extrasOf = (groups, chosen, label) => groups.filter(([group]) => chosen[group]).map(([group, name, list]) => {
  const [, level, options] = list[chosen[group] - 1];
  return { set: true, label, name: level ? `${name} (${level.toLowerCase()})` : name, options, chances: [], sp: [0, 0, 0, 0], notes: [] };
});

// Los bonos en palabras, para enseñarlos.
export const chanceText = (c) => `${{ attack: `+${c.percent} % de ataque`, damage: `+${c.percent} % de daño`, defence: `ignora ${c.percent} % de defensa`, fairy: `+${c.percent} de elemento del hada` }[c.kind]}`;
export const bonusText = ({ options, chances, sp }) => [
  ...Object.entries(options).map(([id, value]) => { const o = OPTIONS.find((x) => x.id === id); return `${o.name}: +${value}${o.unit ? ` ${o.unit}` : ""}`; }),
  ...chances.map((c) => `${c.chance} % de probabilidad: ${chanceText(c)}${c.high ? " (monstruos de tu nivel o más)" : ""}`),
  ...(sp.every((v) => v > 0 && v === sp[0]) ? [`Todos los puntos de SP: +${sp[0]}`] : ["ataque", "defensa", "elemento", "HP/MP"].flatMap((name, i) => (sp[i] ? [`Puntos de SP de ${name}: +${sp[i]}`] : []))),
];

// Defensa del monstruo contra un tipo de ataque, y la parte que es de su armadura (la que sube con la mejora).
export function defenceOf(mob, kind) {
  const [num, den, rest, fixed] = (BASE_DEFENCE[mob.race] || BASE_DEFENCE[0])[kind];
  const base = Math.floor((num * mob.level + rest) / den) + fixed;
  const a = mob.armour;
  const armour = [2 * a + Math.floor((2 * a + 10) / 25), 2 * a + Math.floor((9 * a + 20) / 25), 2 * a + Math.floor((a + 5) / 25)][kind];
  const total = base + (a ? armour : -ARMOUR_STEP[kind]) + mob.extra[kind];
  return { total, armour: Math.max(0, total - (base - NAKED[kind])) };
}

// Ataque de cada raza sin arma, de cerca, de lejos y mágico, con la misma forma que la defensa. Contrastado con las fichas de nosapki.com.
const BASE_ATTACK = {
  0: [[1, 1, 0, 11], [1, 1, 0, 6], [1, 1, 0, 1]],
  1: [[2, 1, 0, 18], [2, 1, 0, 13], [2, 1, 0, 16]],
  2: [[3, 2, 1, 8], [1, 1, 0, 9], [4, 5, 1, 9]],
  3: [[1, 1, 0, 9], [1, 1, 0, 9], [1, 1, 0, 9]],
  4: [[6, 5, 4, 13], [6, 5, 4, 13], [2, 1, 0, 13]],
  5: [[4, 5, 1, 6], [4, 5, 1, 6], [4, 5, 1, 6]],
  6: [[1, 1, 0, 2], [1, 1, 0, 9], [3, 2, 1, 28]],
  8: [[0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0]],
};

// Lo que ataca un monstruo de datos/monstruos.json: daño, acierto (o concentración) y crítico en %.
export function attackOf(mob) {
  const base = (kind) => { const [num, den, rest, fixed] = (BASE_ATTACK[mob.race] || BASE_ATTACK[0])[kind]; return Math.floor((num * mob.level + rest) / den) + fixed; };
  const kind = BASE_ATTACK[0][mob.kind] ? mob.kind : 0;
  const steps = Math.max(0, mob.weapon - 1); // del arma, que no siempre es del nivel del monstruo
  const own = base(kind);
  return {
    min: Math.max(0, 20 + Math.floor((16 * steps) / 5) + own + mob.min),
    max: Math.max(0, 28 + Math.ceil((24 * steps) / 5) + own + mob.max),
    aim: Math.max(0, (kind === 2 ? 70 : 20 + 4 * steps + (kind === 1 ? 2 : 1) * base(1)) + mob.aim),
    crit: Math.max(0, 4 + mob.crit),
    critDmg: Math.max(0, 70 + mob.critDmg),
  };
}

// Contrastados con las fichas de nosapki.com.
export function hpOf(mob) {
  const times = HP_TENTHS.find(([from]) => mob.level >= from)[1];
  let curve = 7;
  if (mob.race !== 8) {
    const [num, den, rest, step, fixed] = HP_CURVE[mob.race] || HP_CURVE[0];
    const n = Math.floor((num * mob.level + rest) / den) + step;
    curve = (n * n + 31 * n) / 2 + fixed;
  }
  return Math.max(0, Math.floor((curve * times) / 10) + mob.hp);
}

// MP y esquiva: contrastados con las mismas fichas. La curva del MP depende de la raza; las de tipo 8 tienen siempre 4.
const MP_CURVE = { 0: [1, 1, 0, 0, 0], 1: [2, 1, 0, 15, 50], 2: [4, 5, 1, 8, 0], 3: [1, 1, 0, 8, 0], 4: [2, 1, 0, 12, 300], 5: [4, 5, 1, 5, 0], 6: [3, 2, 1, 27, 400] };
export function mpOf(mob) {
  if (mob.race === 8) return Math.max(0, 4 + mob.mp);
  const [num, den, rest, step, fixed] = MP_CURVE[mob.race] || MP_CURVE[0];
  const n = Math.floor((num * mob.level + rest) / den) + step;
  return Math.max(0, Math.ceil((n * n + 15 * n) / 4) + 6 + fixed + mob.mp);
}

export function dodgeOf(mob) {
  const [num, den, rest, fixed] = (BASE_ATTACK[mob.race] || BASE_ATTACK[0])[1];
  return 20 + Math.floor((num * mob.level + rest) / den) + fixed + 4 * mob.armour + mob.dodge;
}

// Lo que da la tarjeta de especialista: puntos totales de ataque, elemento y HP/MP, y perfección de ataque y elemento.
export function spBonus(sp) {
  const bonus = (stat, points, i) => bonusesOf(stat, points)[i].value;
  return {
    attack: statValue(0, sp.attack) + bonus(0, sp.attack, 0) + bonus(3, sp.hp, 0) + sp.perfAttack * 10,
    crit: bonus(0, sp.attack, 2), critDmg: bonus(0, sp.attack, 3),
    element: statValue(2, sp.element) + bonus(2, sp.element, 0) + sp.perfElement,
  };
}

const MAX_CHANCES = 8; // cada uno dobla los resultados posibles

// Junta todo lo que lleva el personaje en los números que usa el golpe.
// me: { cls, level, morale, distance, sp, fairy: { element, percent, worn }, weapons: [principal, secundaria], options: [principal, secundaria, hada], runes, chances, place,
//   gear: los bonos de cada pieza y conjunto puestos, [{ options, chances, included }]. included solo lo lleva el título: si su hada ya está en el % escrito (true) o hay que sumarla siempre (false) }
export function fighter(me, mob, skill) {
  const hand = skill.second ? 1 : 0;
  const weapon = me.weapons[hand];
  const [attr, more, handKind] = HANDS[me.cls][hand];
  const kind = skill.kind > 2 ? handKind : skill.kind;
  const gear = me.gear || [];
  const [main, second, fairy] = me.options;
  const total = (id, sets) => sets.reduce((all, set) => all + (set?.[id] || 0), 0);
  // Las piezas, las runas y lo demás se suman entre sí; las opciones del hada y cada conjunto van aparte y multiplican.
  const groups = [[main, second, me.runes, ...gear.filter((g) => !g.set).map((g) => g.options)], [fairy], ...gear.filter((g) => g.set).map((g) => [g.options])];
  const sources = (o) => (o.own ? groups.map((sets) => total(o.id, sets)) : [total(o.id, [me.options[hand]])]);
  const sum = (id) => sources(OPTIONS.find((o) => o.id === id)).reduce((all, value) => all + value, 0);
  const percents = (how) => OPTIONS.filter((o) => o.how === how && o.against(mob) && (!o.place || o.place === me.place)).flatMap(sources);
  const titles = (included) => gear.reduce((all, g) => all + (included.includes(g.included) ? g.options.fairy || 0 : 0), 0);
  const fairyBonus = (me.fairy.worn ? 0 : sum("fairy") - titles([true, false])) + titles([false]); // fairy.worn: el % ya lleva los bonos del equipo
  const sp = spBonus(me.sp);
  const element = skill.element;
  const matches = element > 0 && me.fairy.element === element;
  return {
    kind, element, hand,
    min: Math.min(weapon.min, weapon.max), max: Math.max(weapon.min, weapon.max), plus: weapon.plus + sum("plus"),
    rest: 10 + Math.floor(GROWTH[me.cls][attr] * (me.level - 1) / 10) + more + sp.attack + sum("attack") + sum("ownAttack") + sum(`attack${kind}`),
    skillAttack: skill.attack, attackPct: percents("attack").reduce((a, b) => a + b, 0), apartPct: percents("apart").reduce((a, b) => a + b, 0), latePct: percents("late").reduce((a, b) => a + b, 0) + sum(`up${kind}`),
    critChance: kind === 2 ? 0 : Math.min(100, Math.max(0, weapon.crit + sum("crit") + sum("ownCrit") + sp.crit + skill.crit)),
    critDmg: weapon.critDmg + sum("critDmg") + sum("ownCritDmg") + sp.critDmg + skill.critDmg,
    elementPct: matches ? me.fairy.percent + fairyBonus + sp.element : 0,
    elementFlat: matches ? skill.power + sum(`el${element}`) + sum("elAll") + sum(`ownEl${element}`) + sum("ownElAll") : 0,
    matches,
    levels: me.level + me.morale + sum("morale") - mob.level,
    close: kind === 1 && me.distance <= 1,
    final: percents("final").filter(Boolean),
    resist: (mob.resist[element] || 0) - sum("resist") - (element ? sum(`resist${element}`) : 0), // por debajo de 0, el elemento hace más daño
    chances: [...me.chances, ...gear.flatMap((g) => g.chances)].filter((c) => c.chance > 0 && c.percent !== 0 && (!c.high || mob.level >= me.level)).slice(0, MAX_CHANCES),
  };
}

const protection = (level) => (level < 45 ? 0 : level * (level < 55 ? 1 : level < 60 ? 2 : level < 65 ? 3 : level < 70 ? 4 : 5));
const WEAKEST = 3; // un golpe de menos de 5 hace de 1 a 5: de media, 3
const FLAT = 15;

// Un golpe concreto: lo que sale del arma, si es crítico y qué efectos con probabilidad han saltado.
export function hit(f, mob, roll, critical, active = []) {
  const { total: full, armour } = defenceOf(mob, f.kind);
  const ignored = active.reduce((sum, c) => sum + (c.kind === "defence" ? c.percent : 0), 0);
  const lead = f.plus - mob.plus;
  const gain = LEAD[Math.min(LEAD.length - 1, Math.abs(lead))];
  const weapon = roll + (lead > 0 ? Math.trunc(roll * gain) : 0);
  const whole = full + (lead < 0 ? Math.trunc(armour * gain) : 0);
  const defence = whole - Math.trunc(whole * Math.min(100, ignored) / 100);
  const base = Math.trunc((f.rest + weapon + f.skillAttack) * (100 + f.attackPct) / 100) + FLAT;
  let attack = Math.trunc(Math.trunc(base * (100 + f.latePct) / 100) * (100 + f.apartPct) / 100); // los aspectos de arma suben lo ya sumado; lo de la familia, lo que queda
  for (const c of active) if (c.kind === "attack") attack = Math.trunc(attack * (100 + c.percent) / 100);
  let damage = attack - defence;
  const elementPct = f.elementPct + (f.matches ? active.reduce((sum, c) => sum + (c.kind === "fairy" ? c.percent : 0), 0) : 0);
  const element = elementPct || f.elementFlat
    ? Math.trunc(((attack + 100) * elementPct / 100 + f.elementFlat) * ELEMENT_RATE[f.element][mob.element] * Math.max(0, 100 - f.resist) / 100) : 0;
  if (critical) damage += Math.trunc(Math.max(0, damage) * f.critDmg / 100);
  damage = Math.max(0, damage + f.levels - protection(mob.level)) + element; // el nivel del monstruo no protege del elemento
  if (f.close) damage = Math.ceil(damage * 0.7); // a quemarropa
  const raise = (percent) => { damage = Math.trunc(damage * (100 + percent) / 100); };
  f.final.forEach(raise);
  for (const c of active) if (c.kind === "damage") raise(c.percent);
  return damage;
}

const ROLLS = 200; // tiradas del arma que se prueban como mucho; repartidas por igual entre el mínimo y el máximo

// Todos los resultados posibles de una habilidad: golpe normal o crítico, con cada combinación de efectos que pueden saltar,
// su probabilidad y su daño. average es la media de todos, cada uno con el peso de su probabilidad.
export function outcomes(f, mob) {
  const rolls = (from) => {
    const n = f.max - from + 1;
    return n <= ROLLS ? Array.from({ length: n }, (_, i) => from + i) : Array.from({ length: ROLLS }, (_, i) => Math.round(from + i * (n - 1) / (ROLLS - 1)));
  };
  const weak = (damage) => damage < 5;
  const list = [];
  for (const critical of [false, true]) {
    const chance = critical ? f.critChance / 100 : 1 - f.critChance / 100;
    const values = rolls(critical ? Math.floor((f.min + f.max + 1) / 2) : f.min);
    for (let mask = 0; mask < 1 << f.chances.length; mask++) {
      const active = f.chances.filter((_, i) => mask & (1 << i));
      const probability = f.chances.reduce((p, c, i) => p * (mask & (1 << i) ? Math.min(100, c.chance) : 100 - Math.min(100, c.chance)) / 100, chance);
      const damages = values.map((roll) => hit(f, mob, roll, critical, active));
      list.push({
        critical, active, probability,
        min: weak(damages[0]) ? 1 : damages[0],
        max: Math.max(5, damages.at(-1)),
        average: damages.reduce((sum, d) => sum + (weak(d) ? WEAKEST : d), 0) / damages.length,
      });
    }
  }
  return { list, average: list.reduce((sum, o) => sum + o.probability * o.average, 0) };
}
