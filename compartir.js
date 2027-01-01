// La configuración de «Daño PvE» en el formato de «Compartir configuración» de nosapki.com (calculators/dmg_pve): los mismos campos, en el mismo orden.
import { itemInfo } from "./bazar.js";
import { BOOSTS, FAMILY, PASSIVES, bonusText, hpOf, pieceBonus } from "./golpe.js";

// Números de las opciones en NosApki → los de la app.
const SHELL = { 1: "attack", 2: "attackPct", 9: "plants", 10: "animals", 11: "demons", 12: "undead", 13: "furry", 14: "bosses", 16: "critDmg", 18: "el1", 19: "el2", 20: "el3", 21: "el4", 22: "elAll" };
const SHELL_SL = { 26: "shell0", 27: "shell1", 28: "shell2", 29: "shell3", 30: "shellAll" };
const RUNES = { 21: "ownAttack", 39: "monsters", 41: "ownCrit", 43: "ownCritDmg", 433: "allPct", 497: "dragons", 951: "fairy" };
const RUNES_SL = { 1011: "own0", 1015: "own2" };
const ARMOUR_SL = { 1013: "own1", 1017: "own3" };
const FAIRY = { 6: null, 7: "ownCritDmg", 14: "fairy", 15: "allPct", 17: "ownAttack" }; // la 6, las defensas, no se usa aquí
const WEAPONS = [[0, 0], [1, 5]]; // mano y su hueco
const SP_SLOT = 12, FAIRY_SLOT = 10, ARMOUR_SLOT = 1, TITLE = 18, ARMOUR_SL_COLUMN = 3, FAIRY_COLUMN = 2;
const LAST_SLOT = 17;
const ANY = "any"; // en NosApki, «uno cualquiera»: abre las casillas del hueco sin decir qué objeto es
// Lo que la app no tiene: se avisa de que se ha quedado fuera.
const UNKNOWN = { monster_buffs: "efectos del monstruo", buffs: "potenciadores", skill_upgrade: "mejoras de habilidad" };

// Dónde va cada uno: [campo de NosApki, grupos, clave de la app].
const EXTRAS = [["passive_skill", PASSIVES, "passive"], ["family_effects", FAMILY, "family"]];

const sameName = (id) => itemInfo(id).n.replace(/ \((?:\d+ días?|permanente)\)$/i, "").trim();
const number = (value) => Math.max(0, Math.trunc(Number(value)) || 0);
const each = (from, use) => { for (const [key, value] of Object.entries(from && typeof from === "object" ? from : {})) use(key, value); };
const list = (words) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} y ${words.at(-1)}` : words[0]);

// Lee el texto. Devuelve { st, notes }: lo que hay que poner (le falta pasar por cleanDamage) y lo que no se ha podido traer.
// data: los datos de la página (pieces, cards, monsters); blank: un estado vacío; wear: pone una pieza en su hueco.
export function readConfig(text, { data, blank, wear }) {
  let config;
  try { config = JSON.parse(text); } catch { throw new Error("El texto no es un JSON válido. Cópialo entero, de la primera llave a la última."); }
  if (!config || typeof config !== "object" || !["class", "equipments", "monster_id"].some((key) => key in config)) throw new Error("Eso no es una configuración de la calculadora de daño de NosApki.");
  const st = blank, notes = [], lost = [];
  st.cls = number(config.class);
  if (config.level) st.level = number(config.level);
  if (config.distance !== undefined) st.distance = number(config.distance);
  const mob = data.monsters.find((m) => m.id === number(config.monster_id));
  if (mob) Object.assign(st, { mob: mob.id, hp: hpOf(mob) });
  else if (config.monster_id) notes.push(`No tengo el monstruo ${config.monster_id}.`);

  for (const [field, groups, key] of EXTRAS) each(config[field], (group, id) => {
    const list = groups.find((g) => g[0] === Number(group))?.[2], at = list ? list.findIndex((option) => option[0] === Number(id)) : -1;
    if (at < 0) notes.push(`No tengo la opción ${id} del grupo ${group} de ${key === "passive" ? "pasivas" : "efectos de familia"}.`);
    else st[key][group] = at + 1;
  });

  each(config.equipments, (key, value) => {
    const slot = Number(key), id = Number(value);
    if (value === ANY || !id) return;
    if (slot === SP_SLOT) {
      const card = data.cards.find((c) => c.id === id);
      const shown = card && data.cards.find((c) => c.owner === card.owner && c.classes & (1 << st.cls)); // de las repetidas se usa la primera
      if (shown) st.card = shown.id; else lost.push(itemInfo(id).n);
      return;
    }
    const pieces = data.pieces.filter((p) => p.slot === slot);
    const piece = pieces.find((p) => p.id === id) || pieces.find((p) => p.name === sameName(id)); // el mismo objeto con otra duración
    if (piece) wear(st, piece); else lost.push(itemInfo(id).n);
  });
  const title = data.pieces.find((p) => p.slot === TITLE && p.id === number(config.titles));
  if (title) st.worn[TITLE] = title.id;

  for (const [hand, slot] of WEAPONS) {
    const weapon = st.weapons[hand], attack = config.weapon_attack?.[slot];
    weapon.plus = number(config.weapon_plus?.[slot]);
    if (number(attack?.min)) weapon.min = number(attack.min);
    if (number(attack?.max)) weapon.max = number(attack.max);
    each(config.weapon_shell_option?.[slot], (id, value) => {
      if (SHELL[id]) st.options[hand][SHELL[id]] = number(value);
      else if (SHELL_SL[id]) st.sl[hand][SHELL_SL[id]] = number(value);
    });
  }
  each(config.rune_option?.[0], (id, value) => {
    if (RUNES[id]) st.runes[RUNES[id]] = number(value);
    else if (RUNES_SL[id]) st.sl[0][RUNES_SL[id]] = number(value);
  });
  each(config.rune_option?.[1], (id, value) => { if (ARMOUR_SL[id]) st.sl[ARMOUR_SL_COLUMN][ARMOUR_SL[id]] = number(value); });
  each(config.fairy_option, (id, value) => { if (FAIRY[id]) st.options[FAIRY_COLUMN][FAIRY[id]] = number(value); });

  // NosApki pide lo repartido y el hada sin equipo; lo demás se suma solo.
  st.fairy.percent = number(config.fairy_percent);
  st.fairy.worn = st.sp.worn = st.title.worn = false;
  const points = [1, 2, 3, 4].map((i) => number(config.specialist_points?.[i]));
  const perfect = [1, 2, 3].map((i) => number(config.specialist_perfect_points?.[i]));
  Object.assign(st.sp, { attack: points[0], element: points[2], hp: points[3], perfAttack: perfect[0], perfElement: perfect[2] });
  Object.assign(st.sheet, { points, perfDefence: perfect[1], pointsCard: st.card });
  for (const { id } of BOOSTS) st.boosts[id].worn = !!config.nosmall_consumable_item?.[id];
  st.skill = number(config.skill);

  if (lost.length) notes.push(`No tengo ${list(lost.map((name) => `«${name}»`))}.`);
  const unknown = Object.keys(UNKNOWN).filter((key) => config[key] && Object.keys(config[key]).length).map((key) => UNKNOWN[key]);
  if (unknown.length) notes.push(`La app no calcula ${list(unknown)}: se han quedado fuera.`);
  return { st, notes };
}

// Lo que se suma al % del hada por lo que se lleva puesto, según digan las casillas.
function fairyExtra(st, gear) {
  const title = gear.find((g) => g.slot === TITLE);
  const own = title?.options.fairy || 0;
  const all = [...st.options, st.runes, ...gear.map((g) => g.options)].reduce((sum, o) => sum + (o.fairy || 0), 0);
  return (st.fairy.worn ? 0 : all - own) + (title?.included === false ? own : 0);
}

// Escribe el texto. Devuelve { text, notes }: notes, lo que NosApki no tiene y no va.
// known: los objetos de NosApki, por hueco; gearOf y spTotals, los de dano.js; read(texto): la misma lectura de arriba.
export function writeConfig(st, { data, known, gearOf, spTotals, read }) {
  const notes = [], missing = [];
  const numberOrEmpty = (value) => (value ? String(value) : "");
  // El número con el que NosApki conoce un objeto; «any» si no está.
  const idOf = (slot, id, same) => {
    const ids = known?.[slot];
    if (!ids || ids.includes(id)) return String(id);
    const other = ids.find(same);
    return other ? String(other) : ids.includes(ANY) ? ANY : null;
  };
  const build = (points, fairy) => {
    const config = {};
    const put = (name, value) => {
      const keys = name.match(/[^[\]]+/g);
      let at = config;
      for (const key of keys.slice(0, -1)) at = at[key] ||= {};
      at[keys.at(-1)] = value;
    };
    put("monster_id", String(st.mob));
    put("gender", "0");
    put("class", String(st.cls));
    put("level", String(st.level));
    put("distance", String(st.distance));
    for (const [field, groups, key] of EXTRAS) for (const [group, , list] of groups) if (st[key][group]) put(`${field}[${group}]`, String(list[st[key][group] - 1][0]));
    for (let slot = 0; slot <= LAST_SLOT; slot++) {
      let id = null;
      if (slot === SP_SLOT) {
        const card = data.cards.find((c) => c.id === st.card);
        if (card) id = idOf(slot, card.id, (other) => data.cards.some((c) => c.id === other && c.owner === card.owner));
      } else {
        const piece = data.pieces.find((p) => p.slot === slot && p.id === st.worn[slot]);
        if (piece) id = idOf(slot, piece.id, (other) => other !== ANY && sameName(other) === piece.name);
        else if (slot === ARMOUR_SLOT && Object.values(ARMOUR_SL).some((key) => st.sl[ARMOUR_SL_COLUMN][key])) id = ANY;
      }
      if (id === null) continue;
      put(`equipments[${slot}]`, id);
      const weapon = WEAPONS.find(([, at]) => at === slot);
      if (weapon) {
        const [hand] = weapon;
        put(`weapon_plus[${slot}]`, numberOrEmpty(st.weapons[hand].plus));
        put(`weapon_attack[${slot}][min]`, numberOrEmpty(st.weapons[hand].min));
        put(`weapon_attack[${slot}][max]`, numberOrEmpty(st.weapons[hand].max));
        if (hand === 0) {
          for (const key in RUNES) put(`rune_option[0][${key}]`, numberOrEmpty(st.runes[RUNES[key]]));
          for (const key in RUNES_SL) put(`rune_option[0][${key}]`, numberOrEmpty(st.sl[0][RUNES_SL[key]]));
        }
        for (const key in SHELL) put(`weapon_shell_option[${slot}][${key}]`, numberOrEmpty(st.options[hand][SHELL[key]]));
        for (const key in SHELL_SL) put(`weapon_shell_option[${slot}][${key}]`, numberOrEmpty(st.sl[hand][SHELL_SL[key]]));
      }
      if (slot === ARMOUR_SLOT) {
        put("armor_defense[2]", "0");
        for (const key in ARMOUR_SL) put(`rune_option[1][${key}]`, numberOrEmpty(st.sl[ARMOUR_SL_COLUMN][ARMOUR_SL[key]]));
      }
      if (slot === FAIRY_SLOT) {
        put("fairy_percent", String(fairy));
        for (const key in FAIRY) put(`fairy_option[${key}]`, String(st.options[FAIRY_COLUMN][FAIRY[key]] || 0));
      }
      if (slot === SP_SLOT) {
        points.forEach((value, i) => put(`specialist_points[${i + 1}]`, numberOrEmpty(value)));
        [st.sp.perfAttack, st.sheet.pointsCard === st.card ? st.sheet.perfDefence : 0, st.sp.perfElement].forEach((value, i) => put(`specialist_perfect_points[${i + 1}]`, numberOrEmpty(value)));
      }
    }
    if (st.worn[TITLE] && known?.[TITLE]?.includes(st.worn[TITLE]) !== false) put("titles", String(st.worn[TITLE]));
    for (const { id } of BOOSTS) if (st.boosts[id].worn && known?.boosts?.includes(id) !== false) put(`nosmall_consumable_item[${id}]`, String(id));
    put("skill", String(st.skill));
    return config;
  };

  // Lo repartido y el hada de base son los totales de la app menos lo que NosApki va a sumar por su cuenta con esto mismo.
  const gear = gearOf(st, data.pieces), total = spTotals(st, gear);
  const bare = read(JSON.stringify(build([0, 0, 0, 0], 0))).st, bareGear = gearOf(bare, data.pieces), added = spTotals(bare, bareGear);
  const left = ["attack", "element", "hp"].map((key) => total[key] - added[key]);
  const fairy = st.fairy.percent + fairyExtra(st, gear) - fairyExtra(bare, bareGear);
  if (st.card && left.some((value) => value < 0)) notes.push("Los puntos de la SP no cuadran: el equipo suma más que los totales escritos.");
  if (fairy < 0) notes.push("El % del hada no cuadra: el equipo suma más que lo escrito.");
  const [attack, element, hp] = left.map((value) => Math.max(0, value));
  const config = build([attack, st.sheet.pointsCard === st.card ? st.sheet.points[1] : 0, element, hp], Math.max(0, fairy));

  // Lo que se queda fuera.
  each(config.equipments, (slot, id) => {
    const piece = id === ANY && data.pieces.find((p) => p.slot === Number(slot) && p.id === st.worn[slot]);
    if (piece && bonusText(pieceBonus(piece)).length) missing.push(`«${piece.name}»`);
  });
  for (const piece of data.pieces) if (st.worn[piece.slot] === piece.id && piece.slot <= LAST_SLOT && !config.equipments?.[piece.slot]) missing.push(`«${piece.name}»`);
  const title = data.pieces.find((p) => p.slot === TITLE && p.id === st.worn[TITLE]);
  if (title && !config.titles && bonusText(pieceBonus(title)).length) missing.push(`el título «${title.name}»`);
  if (st.card && !config.equipments?.[SP_SLOT]) missing.push("la especialista");
  for (const [hand, slot] of WEAPONS) if (!config.equipments?.[slot] && st.weapons[hand].max) missing.push(hand ? "el arma secundaria (elige cuál es)" : "el arma principal (elige cuál es)");
  if (!config.equipments?.[FAIRY_SLOT] && st.fairy.percent) missing.push("el hada (elige cuál es)");
  if (st.options[0].crit || st.options[1].crit) missing.push("la probabilidad de crítico de las conchas");
  if (st.chances.length) missing.push("los efectos con probabilidad añadidos a mano");
  if (st.morale) missing.push("la moral");
  if (st.place) missing.push("el sitio donde pegas");
  if (missing.length) notes.push(`NosApki no tiene ${list(missing)}: no va en el texto.`);
  return { text: JSON.stringify(config, null, 2), notes };
}
