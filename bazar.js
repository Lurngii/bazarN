// Bazar de NosTale.
// Busca en el bazar del juego con la API pública de NosBazar (https://nosbazar.com, código abierto:
// https://github.com/hatz2/nosbazar). Es la misma petición que hace su web:
//   POST /api/search  { server, filters: { index, category, sub_category, level, rare, upgrade, order, vnum: [] }, lang, name? }
// La API no filtra por conchas: ese filtro se aplica aquí, sobre los resultados que devuelve.

// Dirección de la API: la de NosBazar o, si se cambia en «Conexión», otra copia de su servidor.
const DEFAULT_API = "https://nosbazar.com/api";
const API_KEY = "gv.bazar.api";
let API = localStorage.getItem(API_KEY) || DEFAULT_API;
const LANG = "ES";
const DEFAULT_SERVER = /frostale/i; // por nombre: el oficial lleva prefijos que pueden cambiar
const COOLDOWN_MS = 4200; // NosBazar rechaza (429) si se mantiene un ritmo de más de una petición cada 4 s.
const MAX_SCAN_PAGES = 10;
const SHELL_SLOTS = 4; // selectores de concha fijos
const PANEL_KEY = "gv.bazar.panel"; // filtros en la página: acoplados o flotantes, posición y si está plegado
const STATE_KEY = "gv.bazar.state"; // filtros y resultados, para recuperarlos al recargar

// ---------------------------------------------------------------- textos oficiales del juego (ES)
const CATEGORIES = [
  [0, "Todas"], [1, "Arma"], [2, "Armadura"], [3, "Equipamiento"], [4, "Accesorios"],
  [5, "Especialista"], [6, "Mascota"], [7, "Compañero"], [12, "Montura"], [8, "Concha"],
  [9, "Ítem principal"], [10, "Ítem de consumo"], [11, "Otros"],
];

const CLASSES = [[0, "Todas"], [1, "Espadachín"], [2, "Arquero"], [3, "Mago"], [4, "Aventurero"], [5, "Artista marcial"]];

const SUBCATEGORIES = {
  1: CLASSES,
  2: CLASSES,
  3: [[0, "Todos"], [1, "Sombrero"], [2, "Accesorios"], [3, "Guantes"], [4, "Zapatos"], [5, "Disfraz"],
    [6, "Gorro de disfraz"], [8, "Alas de atuendo"], [9, "Atuendo (f)"], [10, "Somb. de atuendo (f)"],
    [11, "Atuendo (m)"], [12, "Somb. de atuendo (m)"]],
  4: [[0, "Todos"], [1, "Collar"], [2, "Anillo"], [3, "Brazalete"], [4, "Hada"], [5, "Amuleto"], [6, "Minimascota"]],
  5: [[0, "Todas"], [1, "Portador de tarjetas vacío"], [2, "Caballero de la cruz"], [3, "Berserker"],
    [4, "Guerrero"], [5, "Ninja"], [6, "Guardabosques"], [7, "Asesino"], [8, "Destructor"], [9, "Cazador"],
    [10, "Mago sagrado"], [11, "Mago de las tinieblas"], [12, "Mago rojo"], [13, "Mago azul"], [14, "Jajamaru"],
    [15, "Disfraz de pollo"], [16, "Pijama"], [17, "Pirata"], [18, "Gladiador"], [19, "Servidor del cañón de fuego"],
    [20, "Volcano"], [21, "Monje de lucha"], [22, "Espía"], [23, "Señor de las mareas"], [24, "Cosechador de almas"],
    [25, "Cazademonios"], [26, "Vidente"], [27, "Renegado"], [28, "Ángel vengador"], [29, "Archimago"],
    [30, "Puño del dragón"], [32, "Artes Místicas"], [33, "Atuendo de boda"], [34, "Maestro Lobo"],
    [35, "Guerrero demoníaco"], [40, "Hachero de la cascada"], [41, "Cazasoles"], [42, "Sacerdote vudú"],
    [43, "Druida flamígero"], [46, "Caballero Draconiano"], [47, "Granadero"], [48, "Grávitas"],
    [49, "Puño hidráulico"], [52, "Romperrocas"], [53, "Cazanieblas"], [54, "Tormenta de fuego"],
    [55, "Tronador"], [56, "Aquiles"], [57, "Almirante Yi"], [58, "Merlín"], [59, "Thor"]],
  6: [[0, "Todas"], [1, "Perla mascota vacía"], [2, "Perla mascota"]],
  7: [[0, "Todos"], [1, "Perla del Compañero vacía"], [2, "Perla del Compañero"], [3, "Portador de tarjetas vacío"],
    [4, "Ataque cuerpo a cuerpo"], [5, "Ataque a larga distancia"], [6, "Magia"]],
  12: [[0, "Todas"], [1, "Perla de montura vacía"], [2, "Perla de montura"]],
  8: [[0, "Todas"], [1, "Arma"], [2, "Ropa"]],
  9: [[0, "Todos"], [1, "Objetos Genéricos"], [2, "Material"], [3, "Objeto de producción"], [4, "Objetos especiales"],
    [5, "Poción de Curación"], [6, "Evento"], [7, "Título"]],
  10: [[0, "Todos"], [1, "Comida"], [2, "Aperitivo"], [3, "Objeto mágico"], [4, "Ingredientes"],
    [5, "Objeto de compañero"], [6, "Ítem en venta"], [7, "Pescado"]],
};

// Especialistas por clase, según la clase que exige cada tarjeta en los datos del juego.
const SPECIALIST_CLASSES = [
  ["Espadachín", [2, 3, 4, 5, 18, 21, 24, 27, 40, 46, 52, 56]],
  ["Arquero", [6, 7, 8, 9, 19, 22, 25, 28, 41, 47, 53, 57]],
  ["Mago", [10, 11, 12, 13, 20, 23, 26, 29, 42, 48, 54, 58]],
  ["Artista marcial", [30, 32, 34, 35, 43, 49, 55, 59]],
];

const LEVELS_BASE =[[0, "Todos"], [1, "1-10"], [2, "11-20"], [3, "21-30"], [4, "31-40"], [5, "41-50"],
  [6, "51-60"], [7, "61-70"], [8, "71-80"], [9, "81-90"], [10, "91-99"]];
const LEVELS_HERO = [...LEVELS_BASE, [11, "Equipo de héroe"], [12, "Nivel héroe 1-10"], [13, "Nivel héroe 11-20"],
  [14, "Nivel héroe 21-30"], [15, "Nivel héroe 31-40"], [16, "Nivel héroe 41-50"], [17, "Nivel héroe 51-60"],
  [18, "Nivel héroe 61-70"], [19, "Nivel héroe 71-80"], [20, "Nivel héroe 81-90"], [21, "Nivel héroe 91-99"]];
// En el desplegable van de mayor a menor nivel, con «Todos» siempre arriba.
const highFirst = ([all, ...levels]) => [all, ...levels.reverse()];
const HERO_DESC = highFirst(LEVELS_HERO);
const BASE_DESC = highFirst(LEVELS_BASE);
const LEVELS = { 1: HERO_DESC, 2: HERO_DESC, 3: HERO_DESC, 4: HERO_DESC, 5: BASE_DESC, 6: BASE_DESC, 7: BASE_DESC, 8: BASE_DESC };

const RARITY = [[0, "Todas"], [1, "[0]"], [2, "[1] Útil"], [3, "[2] Bien"], [4, "[3] Calidad superior"],
  [5, "[4] Excelente"], [6, "[5] Antiguo"], [7, "[6] Misterioso"], [8, "[7] Legendario"], [9, "[8] Fenomenal"]];
const PERFECTION = [[0, "Todas"], ...Array.from({ length: 10 }, (_, i) => [i + 1, `Perfección ${i * 10 + 1}-${i * 10 + 10}`])];
const RARE_OPTS = { 1: RARITY, 2: RARITY, 8: RARITY, 5: PERFECTION };

const plus = (n, first = 0) => [[0, "Todas"], ...Array.from({ length: n }, (_, i) => [i + 1, `+${i + first}`])];
const UPGRADE_OPTS = { 1: plus(14), 2: plus(14), 5: plus(21), 6: plus(7) };

const ORDER = [[0, "Precio, ascendente"], [1, "Precio, descendente"], [2, "Cantidad, ascendente"], [3, "Cantidad, descendente"]];

// Efectos de concha (los textos son los del juego; %s es el valor).
const WEAPON_SHELL_TEXT = ["Daños aumentados: %s", "Aumenta el daño: %s %%", "Heridas abiertas pequeñas: %s%%",
  "Hemorragia: %s%%", "Heridas abiertas grandes: %s%%", "Aturdimiento: %s%%", "Hielo: %s%%", "Aturdimiento mortal: %s%%",
  "Aumento de daños en plantas: %s%%", "Aumento daños en animales: %s%%", "Aumento de daños en demonios: %s%%",
  "Aumento de daños en zombis: %s%%", "Aumenta el daño contra Duendes, Catsys y Ardillas: %s %%",
  "Aumenta el daño a jefes de mapa: %s%%", "Aumento de la oportunidad de golpes críticos: %s%%",
  "Aumento de daños críticos: %s%%", "Evita la interrupción de magia", "Elemento fuego reforzado: %s",
  "Elemento agua reforzado: %s", "Elemento luz reforzado: %s", "Aumenta el elemento tinieblas: %s",
  "Refuerza todos los elementos: %s", "Disminución del consumo de MP: %s%%", "Regeneración de HP por triunfo: %s",
  "Regeneración de MP por triunfo: %s", "Aumento de la estadística de los daños SL: %s",
  "Aumento de la estadística de la defensa SL: %s", "Aumento de la estadística del poder SL: %s",
  "Aumento de la estadística de la energía SL: %s", "Aumento de la estadística total de SL: %s",
  "Aumento de la ganancia de oro: %s%%", "Aumento de la ganancia de EXP en combate: %s%%",
  "Ganancia de EXP de trabajo aumentada: %s%%", "Aumenta el daño en modo PvP: %s %%",
  "Disminuye el poder de defensa del oponente en el modo PvP en un: %s %%",
  "Disminuye la resistencia al fuego del oponente en el modo PvP: %s",
  "Disminuye la resistencia al agua del oponente en el modo PvP: %s",
  "Disminuye la resistencia a la luz del oponente en el modo PvP en un: %s",
  "Disminuye la resistencia a las tinieblas del oponente en el modo PvP: %s",
  "Disminuye todas las resistencias del oponente en el modo PvP: %s", "Acierta siempre en el modo PvP",
  "%% a los daños de 15%% en el modo PvP: %s%%", "Reduce el maná del oponente en PvP por cada impacto: %s",
  "25% de probabilidad de ignorar la resistencia al fuego en el modo JcJ.",
  "25% de probabilidad de ignorar la resistencia al agua en el modo JcJ.",
  "25% de probabilidad de ignorar la resistencia a la luz en el modo JcJ.",
  "25% de probabilidad de ignorar la resistencia a las tinieblas en el modo JcJ.",
  "Recuperación del nivel de SP por cada muerte en el modo PvP: %s", "Aumenta la precisión: %s",
  "Aumenta la concentración: %s"];
const WEAPON_SHELL_QUALIFIER = { 15: "(excepto varitas)", 16: "(excepto varitas)", 17: "(Sólo varitas)",
  31: "(Sólo armas principales)", 32: "(Sólo armas principales)", 33: "(Sólo armas principales)" };

const ARMOR_SHELL_TEXT = ["Aumenta la defensa en la lucha cuerpo a cuerpo: %s",
  "Aumenta la defensa en lucha a larga distancia: %s", "Aumenta la defensa de magia: %s",
  "Aumenta todas las defensas: %s %%", "Reduce la probabilidad de hemorragia leve: %s%%",
  "Disminuye la probabilidad de hemorragia y hemorragia leve: %s%%",
  "Reduce la probabilidad de todas las hemorragias: %s%%", "Disminuye la probabilidad de aturdimiento: %s%%",
  "Disminuye la probabilidad de todo aturdimiento: %s%%", "Disminuye la probabilidad de mano de la muerte: %s%%",
  "Disminuye la probabilidad de congelación: %s%%", "Disminuye la probabilidad de ceguera: %s%%",
  "Disminuye la probabilidad de Atadura: %s %%", "Disminuye la probabilidad de debilitar poder de defensa: %s%%",
  "Disminuye la probabilidad de shock: %s%%", "Disminuye la probabilidad de Rigidez (veneno): %s %%",
  "Disminuye la probabilidad de recibir un efecto maligno: %s%%",
  "Aumenta el índice de recuperación de HP al descansar: %s%%", "Aumenta el índice natural de recuperación de HP: %s %%",
  "Aumenta el índice de recuperación de MP al descansar: %s%%", "Aumenta el índice natural de recuperación de MP: %s %%",
  "Regenera HP: 20 %% del %s %% del daño recibido", "Disminuye la probabilidad de recibir un impacto crítico: %s%%",
  "Aumenta la resistencia al fuego en: %s", "Aumenta la resistencia al agua en: %s",
  "Aumenta la resistencia a la luz en: %s", "Aumenta la resistencia a las tinieblas en: %s",
  "Aumenta todas las resistencias elementales en: %s", "Disminuye la reducción de dignidad: %s%%",
  "Disminuye el consumo de puntos de producción: %s%%", "Recibe un %s %% más de recompensas en minijuegos",
  "Regeneración de objeto aumentada: %s%%", "Aumenta todas las defensas en modo PvP: %s %%",
  "Evita los ataques cuerpo a cuerpo en PvP: %s%%", "Evita ataques a distancia en el modo PvP: %s%%",
  "Evita los daños mágicos en el modo PvP: %s %%", "Evita todos los ataques en el modo PvP: %s%%",
  "Protege del daño de maná de habilidades", "Inmune contra daños de fuego en el modo PvP",
  "Inmune contra daños de agua en el modo PvP", "Inmune contra daños de luz en el modo PvP",
  "Inmune contra daños de las tinieblas en el modo PvP"];

const GRADE_LETTERS = ["C", "B", "A", "S"];
const GRADE_COLORS = ["#FFCC00", "#FFFF00", "#99FF66", "#CCFF99", "#CC9AFF", "#CC9AFF", "#CC9AFF", "#CC9AFF",
  "#FF7AB2", "#FF7AB2", "#FF7AB2", "#FF7AB2"];
const RARE_COLORS = { 0: "#F5C478", 1: "#C0BDFC", 2: "#72FF85", 3: "#91CDFF", 4: "#0EF902", 5: "#F8E2B3",
  6: "#FEDD02", 7: "#B2F304", 8: "#FF5E00" };

// Nombre de cada rareza, con los textos del juego (la 0 no tiene nombre propio).
const RARE_NAMES = { "-2": "Averiado", "-1": "Nivel inferior", 0: "Normal", 1: "Útil", 2: "Bien", 3: "Calidad superior",
  4: "Excelente", 5: "Antiguo", 6: "Misterioso", 7: "Legendario", 8: "Fenomenal" };

const isArmorGrade = (grade) => grade > 12;
const gradeIndex = (grade) => (grade - 1) % 12; // 0..11
const gradeLetter = (grade) => GRADE_LETTERS[gradeIndex(grade) % 4];
const gradeRank = (grade) => gradeIndex(grade) % 4; // 0=C … 3=S

function fillTemplate(text, value) {
  return text.replace(/%s/g, value == null ? "X" : String(value)).replace(/%%/g, "%");
}

// Lo que suma cada mejora de concha (hasta dos por opción), en el orden de los textos de arriba. 0: sin confirmar.
// Es lo que dicen al menos dos de tres fuentes: el código de NosBazar, nostar.fr y la wiki de Olympus.
const WEAPON_SHELL_GAIN = [80, 2, 1, 1, 1, 1, 1, 1, 2, 0, 2, 0, 0, 0, 1, 10, 1000, 80, 80, 80, 80, 100, 2, 100, 100,
  1, 2, 1, 1, 1, 2, 4, 4, 0, 4, 4, 4, 4, 4, 4];
const ARMOR_SHELL_GAIN = [100, 100, 100, 0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3, 4, 4, 4, 4, 0, 0, 4, 4, 4, 4, 4,
  0, 0, 0, 20, 4, 1, 1, 1, 1, 1000];

// upgrade son las veces que se ha mejorado la opción; en negativo si fue la última que se mejoró.
function shellBonus({ grade, vnum, upgrade }) {
  if (!upgrade) return "";
  const times = Math.abs(upgrade);
  const armor = isArmorGrade(grade);
  const gain = (armor ? ARMOR_SHELL_GAIN : WEAPON_SHELL_GAIN)[vnum - 1];
  if (!gain) return times === 1 ? " (1 mejora)" : ` (${times} mejoras)`;
  const unit = gain === 1000 ? " MP" : /%s\s*%%/.test((armor ? ARMOR_SHELL_TEXT : WEAPON_SHELL_TEXT)[vnum - 1]) ? "%" : "";
  return ` (+${times * gain}${unit})`;
}

function shellText(shell) {
  const armor = isArmorGrade(shell.grade);
  const list = armor ? ARMOR_SHELL_TEXT : WEAPON_SHELL_TEXT;
  const tpl = list[shell.vnum - 1];
  if (!tpl) return `Efecto ${shell.vnum}: ${shell.value}`;
  const q = armor ? "" : (WEAPON_SHELL_QUALIFIER[shell.vnum] ? WEAPON_SHELL_QUALIFIER[shell.vnum] + " " : "");
  return `${q}${gradeLetter(shell.grade)}-${fillTemplate(tpl, shell.value)}${shellBonus(shell)}`;
}

// Efectos que solo existen en rango S (tabla de OpenNos, contrastada con anuncios reales del bazar).
const S_ONLY_WEAPON = new Set([2, 14, 22, 30, 40]);
const S_ONLY_ARMOR = new Set([4, 17, 22, 28, 37]);
// Estadísticas de SL (solo en armas). La total de SL (30) va con los de rango S.
const SL_WEAPON = new Set([26, 27, 28, 29]);
// Los más buscados en armas: daños, plantas, demonios, probabilidad y daño crítico, y oro.
const POPULAR_WEAPON = new Set([1, 9, 11, 15, 16, 31]);

// Rellena el desplegable de efectos: exclusivos de rango S, SL, populares y después el resto.
function fillShellSelect(select, category) {
  const sOnly = category === 2 ? S_ONLY_ARMOR : S_ONLY_WEAPON;
  const sl = category === 2 ? new Set() : SL_WEAPON;
  const popular = category === 2 ? new Set() : POPULAR_WEAPON;
  const all = shellOptionsFor(category);
  const group = (label, list) => el("optgroup", { label }, list.map(([v, text]) => el("option", { value: String(v), text })));
  select.replaceChildren(
    el("option", { value: "0", text: "Sin filtro" }),
    group("Solo rango S", all.filter(([v]) => sOnly.has(v))),
    ...(sl.size ? [group("SL", all.filter(([v]) => sl.has(v)))] : []),
    ...(popular.size ? [group("Popular", all.filter(([v]) => popular.has(v)))] : []),
    group("Resto de efectos", all.filter(([v]) => !sOnly.has(v) && !sl.has(v) && !popular.has(v))));
  select.value = "0";
}

function shellOptionsFor(category) {
  const list = category === 2 ? ARMOR_SHELL_TEXT : WEAPON_SHELL_TEXT;
  const quals = category === 2 ? {} : WEAPON_SHELL_QUALIFIER;
  return list.map((t, i) => [i + 1, (quals[i + 1] ? quals[i + 1] + " " : "") + fillTemplate(t, "X")]);
}

// ---------------------------------------------------------------- utilidades
const fmt = new Intl.NumberFormat("es-ES", { useGrouping: "always" }); // si no, en español 3000 sale sin punto
const byName = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
// En este ordenador puede estar el .exe detrás (notificaciones y actualizaciones); publicada como web, no.
const LOCAL_APP = ["localhost", "127.0.0.1"].includes(location.hostname);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null) e.append(c);
  return e;
}

function fillSelect(select, options, value = 0) {
  select.replaceChildren(...options.map(([v, label]) => el("option", { value: String(v), text: label })));
  select.value = String(options.some(([v]) => v === value) ? value : options[0]?.[0] ?? 0);
}

const optionGroup = (label, list) => el("optgroup", { label }, list.map(([v, text]) => el("option", { value: String(v), text })));

// Tipos de especialista: «Todas», un grupo por clase y, al final, lo que no es de ninguna (disfraces y portador vacío).
function fillSpecialistSelect(select) {
  const all = SUBCATEGORIES[5];
  const classed = new Set(SPECIALIST_CLASSES.flatMap(([, ids]) => ids));
  select.replaceChildren(
    el("option", { value: "0", text: "Todas" }),
    ...SPECIALIST_CLASSES.map(([name, ids]) => optionGroup(name, all.filter(([v]) => ids.includes(v)))),
    optionGroup("Sin clase", all.filter(([v]) => v !== 0 && !classed.has(v))));
  select.value = "0";
}

// Desplegable con casillas. Se usa como un <select>: value es "0" (sin filtro) o los valores elegidos, "7,8,9".
function multiSelect(label) {
  let options = [];
  let chosen = new Set();
  const btn = el("button", { type: "button", class: "bz-multi-btn", "aria-label": label, "aria-expanded": "false" });
  const panel = el("div", { class: "bz-multi-panel hidden", role: "group", "aria-label": label });
  const wrap = el("div", { class: "bz-multi" }, btn, panel);

  const toggle = (open) => {
    panel.classList.toggle("hidden", !open);
    btn.setAttribute("aria-expanded", String(open));
  };
  const refresh = () => {
    const picked = options.filter(([v]) => chosen.has(v));
    btn.textContent = !picked.length ? options[0]?.[1] ?? "" : picked.length <= 2 ? picked.map(([, t]) => t).join(", ") : `${picked.length} elegidas`;
    btn.title = picked.map(([, t]) => t).join(", ");
    btn.setAttribute("aria-label", `${label}: ${btn.title || btn.textContent}`);
    for (const box of panel.querySelectorAll("input")) {
      const v = Number(box.value);
      box.checked = v === 0 ? !chosen.size : chosen.has(v);
    }
  };
  const pick = (v, on) => {
    if (v === 0) chosen.clear(); // «Todas» quita las demás
    else if (on) chosen.add(v);
    else chosen.delete(v);
    refresh();
    api.onchange?.();
  };

  btn.addEventListener("click", () => toggle(panel.classList.contains("hidden")));
  document.addEventListener("click", (e) => { if (!wrap.contains(e.target)) toggle(false); });
  wrap.addEventListener("keydown", (e) => { if (e.key === "Escape") { toggle(false); btn.focus(); } });

  const api = {
    el: wrap,
    dataset: {},
    onchange: null,
    setOptions(opts) {
      options = opts;
      chosen = new Set();
      panel.replaceChildren(...opts.map(([v, text]) => el("label", { class: "bz-multi-opt" },
        el("input", { type: "checkbox", value: String(v), onchange: (e) => pick(v, e.target.checked) }),
        el("span", { text }))));
      refresh();
    },
    get values() { return chosen.size ? [...chosen].sort((a, b) => a - b) : [0]; },
    get value() { return this.values.join(","); },
    set value(text) {
      const valid = new Set(options.map(([v]) => v));
      chosen = new Set(String(text).split(",").map(Number).filter((v) => v > 0 && valid.has(v)));
      refresh();
    },
    get disabled() { return btn.disabled; },
    set disabled(on) { btn.disabled = on; if (on) toggle(false); },
  };
  return api;
}

function timeLeft(minutes) {
  if (minutes < 0) return "Caducado"; // solo en búsquedas guardadas
  if (minutes < 60) return `${minutes} min`;
  if (minutes <= 1440) return `${Math.round(minutes / 60)} h`;
  const d = Math.round(minutes / 1440);
  return `${d} ${d === 1 ? "día" : "días"}`;
}

// ---------------------------------------------------------------- API
let lastRequest = 0;
async function waitCooldown() {
  // Cada petición reserva su turno: el buscador y los avisos comparten la espera sin pisarse.
  const now = Date.now();
  const turn = Math.max(now, lastRequest + COOLDOWN_MS);
  lastRequest = turn;
  if (turn > now) await sleep(turn - now);
}

async function apiSearch(body) {
  await waitCooldown();
  let res;
  try {
    res = await fetch(`${API}/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("NosBazar no ha respondido.");
  }
  const text = await res.text();
  if (!res.ok) {
    let msg = text || `La búsqueda ha fallado (${res.status}).`;
    try { msg = JSON.parse(text)?.error?.message || msg; } catch { /* texto plano */ }
    if (res.status === 429) msg = "NosBazar tiene la cola de búsquedas llena. Prueba dentro de un momento.";
    if (res.status === 503) msg = "No hay ningún buscador disponible ahora para ese servidor.";
    if (res.status === 504) msg = "El servidor del juego no ha respondido a tiempo. Vuelve a probar.";
    throw new Error(msg);
  }
  const data = JSON.parse(text);
  return { page: data.page_index, items: Array.isArray(data.items) ? data.items : [] };
}

// Admite «mi-servidor.com», «localhost:8080» o la dirección completa; sin ruta se le añade /api.
function normalizeApi(text) {
  let s = text.trim();
  if (!s) return DEFAULT_API;
  if (!/^https?:\/\//i.test(s)) s = (/^(localhost|127\.|192\.168\.|10\.)/i.test(s) ? "http://" : "https://") + s;
  const url = new URL(s);
  return url.origin + (url.pathname.replace(/\/+$/, "") || "/api");
}

async function fetchServers(api) {
  const r = await fetch(`${api}/servers`, { signal: AbortSignal.timeout(15000) });
  const list = r.ok ? await r.json() : null;
  if (!Array.isArray(list) || !list.length || list[0].id == null) throw new Error("respuesta no válida");
  return list;
}

// ---------------------------------------------------------------- últimas búsquedas (IndexedDB)
// «indice» guarda los datos de cada búsqueda y «anuncios» sus resultados, para listar sin cargarlo todo.
const MAX_SAVED = 20;
let dbPromise = null;
const openDb = () => dbPromise ||= new Promise((resolve, reject) => {
  const req = indexedDB.open("bazar-nostale", 2);
  req.onupgradeneeded = (e) => {
    if (e.oldVersion < 1) {
      req.result.createObjectStore("indice", { keyPath: "key" });
      req.result.createObjectStore("anuncios");
    }
    if (e.oldVersion < 2) req.result.createObjectStore("ajustes"); // avisos y su sonido
  };
  req.onsuccess = () => {
    req.result.onversionchange = () => req.result.close();
    resolve(req.result);
  };
  req.onerror = () => reject(req.error);
});

async function dbRun(mode, work) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(["indice", "anuncios"], mode);
    const req = work(t.objectStore("indice"), t.objectStore("anuncios"));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

// Lee un ajuste o, si se pasa un valor, lo guarda.
async function dbSetting(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction("ajustes", value === undefined ? "readonly" : "readwrite");
    const store = t.objectStore("ajustes");
    const req = value === undefined ? store.get(key) : store.put(value, key);
    t.oncomplete = () => resolve(req.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

// De la más reciente a la más antigua.
const listSaved = async () => (await dbRun("readonly", (index) => index.getAll())).sort((a, b) => b.date - a.date);
const readSaved = (key) => dbRun("readonly", (_, ads) => ads.get(key));

async function writeSaved(meta, items) {
  await dbRun("readwrite", (index, ads) => { index.put(meta); ads.put(items, meta.key); });
  const old = (await listSaved()).slice(MAX_SAVED);
  if (old.length) await dbRun("readwrite", (index, ads) => { for (const { key } of old) { index.delete(key); ads.delete(key); } });
}

// ---------------------------------------------------------------- nombres e iconos
// La app lleva los suyos (carpeta datos, creada con actualizar-datos.bat); a la API solo se le piden los que falten.
export const ICON_CELL = 36;
export const ICON_SHEET = "datos/iconos.png";
// mobs: mascotas (1), compañeros (2) y demás personajes; sps, partnerSps y mounts: objetos que van dentro de otros.
const local = { ready: false, items: {}, cols: 1, icons: new Map(), mobs: {}, sps: {}, partnerSps: [], mounts: [] };
export const localReady = fetch("datos/objetos.json")
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
  .then((d) => {
    local.items = d.items;
    local.cols = d.cols;
    for (const k of ["mobs", "sps", "partnerSps", "mounts"]) if (d[k]) local[k] = d[k];
    local.icons = new Map(d.icons.map((id, i) => [id, i]));
  })
  .catch((e) => console.warn("Sin datos locales de objetos:", e))
  .finally(() => { local.ready = true; });

// Los iconos se ven primero tal cual y, en cuanto está lista, con su versión ampliada (iconos.js). Se hace una vez cada uno.
const sharp = new Map(); // número en la lámina -> dirección de la imagen, o los elementos que la esperan
let sharpener = null;
function sharpen(span, n, x, y) {
  if (!globalThis.Worker || !globalThis.OffscreenCanvas) return;
  const show = (e, url) => { e.style.background = `#111517 url("${url}") center / contain no-repeat`; };
  const known = sharp.get(n);
  if (typeof known === "string") { show(span, known); return; }
  if (known) { known.push(span); return; }
  sharp.set(n, [span]);
  if (!sharpener) {
    sharpener = new Worker("iconos.js", { type: "module" });
    sharpener.onmessage = ({ data }) => {
      const url = URL.createObjectURL(data.blob);
      const waiting = sharp.get(data.n);
      sharp.set(data.n, url);
      for (const e of waiting) show(e, url);
    };
    sharpener.onerror = (e) => console.warn("Sin iconos mejorados:", e.message);
  }
  sharpener.postMessage({ n, x, y, cell: ICON_CELL, url: new URL(ICON_SHEET, location.href).href });
}

// Dónde está un icono en la lámina: [x, y]; null si no está.
export function iconPlace(id) {
  const n = local.icons.get(id);
  return n == null ? null : [(n % local.cols) * ICON_CELL, Math.floor(n / local.cols) * ICON_CELL];
}

// Si la imagen de una caja no se puede cargar, en su lugar va su nombre. Sin nombre, el del botón en el que está, si no lleva ya texto al lado.
const images = new Map(); // dirección -> promesa de si se ha podido cargar
function orName(box, url, name = "") {
  if (!images.has(url)) images.set(url, new Promise((done) => { const image = new Image(); image.onload = () => done(true); image.onerror = () => done(false); image.src = url; }));
  images.get(url).then((ok) => { if (!ok) nameInstead(box, name); });
  return box;
}
function nameInstead(box, name) {
  if (box.closest(".mo-face, .mo-card, .mp-row")) return; // ahí el nombre ya está al lado
  const holder = name ? null : box.closest("button, [title]");
  const text = name || (holder && !holder.textContent.trim() && !holder.matches(".bz-open-icon") ? holder.getAttribute("aria-label") || holder.title : "");
  if (text) box.replaceWith(el("span", { class: "no-image", text }));
}

function iconEl(id) {
  const n = local.icons.get(id);
  if (n != null) {
    const [x, y] = iconPlace(id);
    const span = el("span", { class: "bz-icon", style: `background: #111517 url("${ICON_SHEET}") -${x}px -${y}px no-repeat` });
    sharpen(span, n, x, y);
    return orName(span, ICON_SHEET);
  }
  if (!local.ready) return el("span", { class: "bz-icon" });
  const image = el("img", { class: "bz-icon", alt: "", loading: "lazy", src: `${API}/icon/${id}`, onerror: () => nameInstead(image, "") });
  return image;
}

// Los que no están en los datos locales se piden a la API y se guardan para no repetirlos.
const ITEM_CACHE_KEY = "gv.bazar.items";
const itemCache = new Map(Object.entries(JSON.parse(localStorage.getItem(ITEM_CACHE_KEY) || "{}")));
let saveTimer = 0;
function saveItemCache() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const entries = [...itemCache.entries()].slice(-4000);
    try { localStorage.setItem(ITEM_CACHE_KEY, JSON.stringify(Object.fromEntries(entries))); } catch { /* lleno */ }
  }, 500);
}

async function loadItems(vnums) {
  await localReady;
  const missing = [...new Set(vnums)].filter((v) => !local.items[v] && !itemCache.has(String(v)));
  const queue = [...missing];
  const worker = async () => {
    while (queue.length) {
      const v = queue.shift();
      try {
        const r = await fetch(`${API}/items/static/${v}`);
        if (!r.ok) continue;
        const j = await r.json();
        itemCache.set(String(v), { n: j.name?.[LANG] || j.name?.UK || String(v), i: j.icon_id ?? 0 });
      } catch { /* sin datos: se muestra el número */ }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker));
  if (missing.length) saveItemCache();
}

function itemInfo(vnum) {
  const own = local.items[vnum];
  return own ? { n: own[0], i: own[1], unsellable: !!own[2] } : itemCache.get(String(vnum)) || { n: `#${vnum}`, i: 0 };
}

// ---------------------------------------------------------------- portatarjetas y perlas
const BEADS = new Set(["pet_bead", "partner_bead", "mount_bead"]);
const isHolder = (d) => d?.kind === "specialist" || d?.kind === "partner_specialist" || BEADS.has(d?.kind);

// Objeto que guarda un portatarjetas o una perla de montura (0 si está vacío o es otra cosa).
function containedVnum(it) {
  const d = it.data || {};
  if (d.kind === "specialist" && d.contains_sp) return d.vnum;
  if (d.kind === "partner_specialist" && d.has_partner_sp_inside) return d.partner_sp_vnum;
  if (d.kind === "mount_bead" && d.has_mount_inside) return d.mount_vnum;
  return 0;
}

// Mascota o compañero que guarda una perla (0 si está vacía o es otra cosa). Son de otra tabla del juego, no objetos.
function containedMob(it) {
  const d = it.data || {};
  if (d.kind === "pet_bead" && d.has_pet_inside) return d.pet_vnum;
  if (d.kind === "partner_bead" && d.has_partner_inside) return d.partner_vnum;
  return 0;
}

// Nombre de lo que lleva dentro, o "" si no lleva nada.
function contentName(it) {
  const item = containedVnum(it);
  if (item) return itemInfo(item).n;
  const mob = containedMob(it);
  return mob ? local.mobs[mob]?.[0] || `#${mob}` : "";
}

// Lo que se ofrece en el filtro de cada categoría: [nombre, aclaración, icono si es un objeto].
function knownContents(category, sub = 0) {
  const items = (vnums, note) => vnums.map((v) => [local.items[v]?.[0], note, local.items[v]?.[1]]);
  const mobs = (kind, note) => Object.values(local.mobs).filter((m) => m[1] === kind).map(([n]) => [n, note]);
  if (category === 5) return items(Object.keys(local.sps), "");
  if (category === 6) return mobs(1, "");
  if (category === 12) return items(local.mounts, "");
  if (category !== 7) return [];
  return [...(sub > 2 ? [] : mobs(2, "Perla")), ...(sub === 1 || sub === 2 ? [] : items(local.partnerSps, "Tarjeta"))];
}

// Categorías en las que se busca también dentro: cómo se llama lo que lo guarda y qué objetos son (el primero da el icono).
const HOLDER_CATEGORIES = {
  5: ["portatarjetas", [4240, 287]],
  6: ["perlas de mascota", [285]],
  7: ["perlas y portatarjetas de compañero", [286, 4801]],
  12: ["perlas de montura", [4106]],
};
const MAX_SP_SUBS = 5; // con más especialistas distintas sale mejor descargarlas todas juntas
const MIN_INSIDE = 3;  // letras para mirar dentro: con menos coincidiría casi todo
const INSIDE_FRESH_MS = 5 * 60000;

// Un nombre coincide si es ese mismo (exact) o si contiene todas las palabras.
function nameMatches(name, text, exact) {
  const own = norm(name);
  const wanted = norm(text).trim();
  return !!own && (exact ? own === wanted : wanted.split(/\s+/).every((w) => own.includes(w)));
}

// Tipos del bazar («Clase / tipo») que hay que descargar para encontrar algo que se llame así dentro de esa categoría.
// chosen es el tipo elegido (0, todos). Vacío si no puede haber nada.
function insideSubs(category, text, exact, chosen) {
  const has = (sub) => knownContents(category, sub).filter(([n]) => n && nameMatches(n, text, exact)).map(([n]) => n);
  let subs = [];
  if (category === 5) {
    subs = [...new Set(has(0).map(specialistSub))];
    // Alguna no tiene tipo propio en el bazar, o son demasiadas.
    if (subs.length > MAX_SP_SUBS || subs.some((s) => !SUBCATEGORIES[5].some(([v]) => v === s))) subs = [0];
  } else if (category === 7) {
    subs = [...(has(2).length ? [2] : []), ...(has(4).length ? [4, 5, 6] : [])]; // las tarjetas van repartidas por tipo de ataque
  } else if (has(0).length) subs = [2]; // las perlas llenas
  if (!chosen) return subs;
  return subs.includes(chosen) || (subs[0] === 0 && chosen !== 1) ? [chosen] : [];
}
// Tipo del bazar («Clase / tipo») de cada tarjeta de especialista. Las antiguas no siguen el orden de las demás.
const OLD_SP_SUB = { 900: 16, 901: 4, 902: 5, 903: 9, 904: 7, 905: 12, 906: 10, 907: 15, 908: 14, 909: 2, 910: 3, 911: 8, 912: 6, 913: 13, 914: 11 };
function specialistSub(name) {
  const found = Object.entries(local.sps).find(([v]) => norm(local.items[v]?.[0]) === norm(name));
  return found ? OLD_SP_SUB[found[0]] || found[1] + 1 : 0;
}

// Todo lo que hay que tener cargado para pintar unos anuncios: el objeto y, si lo hay, lo que lleva dentro.
const vnumsOf = (items) => items.flatMap((it) => [it.item_vnum, containedVnum(it)]).filter((v) => v > 0);

const PARTNER_SKILL_GRADES = { 1: "F", 2: "E", 3: "D", 4: "C", 5: "B", 6: "A", 7: "S" };

// Filtro de contenido: qué anuncios mira y qué datos se pueden acotar en cada categoría.
const SP_SLOTS = 4;
const SP_KIND = { 5: ["specialist"], 6: ["pet_bead"], 7: ["partner_specialist", "partner_bead"], 12: ["mount_bead"] };
const SP_TITLE = { 5: "Especialistas", 6: "Mascotas", 7: "Compañeros y sus especialistas", 12: "Monturas" };
const SP_STATS = {
  5: [
    ["General", [["upgrade_level", "Mejora (+)"], ["job_level", "Nivel de la tarjeta"], ["perfection_level", "Perfección total"]]],
    ["Perfección", [["attack_perf", "Perfección: ataque"], ["defence_perf", "Perfección: defensa"], ["element_perf", "Perfección: elemento"],
      ["hp_perf", "Perfección: HP/MP"], ["fire_res_perf", "Perfección: res. fuego"], ["water_res_perf", "Perfección: res. agua"],
      ["light_res_perf", "Perfección: res. luz"], ["shadow_res_perf", "Perfección: res. tinieblas"]]],
    ["Resistencias", [["fire_res", "Res. fuego"], ["water_res", "Res. agua"], ["light_res", "Res. luz"], ["shadow_res", "Res. tinieblas"]]],
  ],
  6: [
    ["Mascota", [["level", "Nivel"], ["stars", "Estrellas"], ["attack_level", "Nivel de ataque"], ["defence_level", "Nivel de defensa"]]],
  ],
  7: [
    ["Perla de compañero", [["level", "Nivel"], ["attack_level", "Nivel de ataque"], ["defence_level", "Nivel de defensa"]]],
    ["Tarjeta de especialista", [["upgrade_level", "Mejora (+)"]]],
    ["Tarjeta: bonus", [["attack_bonus", "Bonus: ataque"], ["defence_bonus", "Bonus: defensa"], ["crit_reduction_bonus", "Bonus: red. crítico"],
      ["hp_mp_bonus", "Bonus: HP/MP"], ["fire_res_bonus", "Bonus: res. fuego"], ["water_res_bonus", "Bonus: res. agua"],
      ["light_res_bonus", "Bonus: res. luz"], ["shadow_res_bonus", "Bonus: res. tinieblas"]]],
  ],
};

// Líneas de detalle de un portatarjetas o una perla: lo que lleva dentro y sus datos.
function holderLines(it) {
  const d = it.data;
  const name = contentName(it);
  const line = (cls, text) => el("div", { class: cls, text });
  if (!name) return [line("muted", BEADS.has(d.kind) ? "Vacía" : "Vacío")];
  const join = (stats) => stats.map(([label, v]) => `${label} ${v}`).join(" · ");
  const used = (stats) => stats.filter(([, v]) => v > 0);
  const lines = [line("bz-sp-name", name)];

  if (BEADS.has(d.kind)) {
    const facts = [d.level > 0 ? `Nivel ${d.level}` : "", d.stars > 0 ? "★".repeat(d.stars) : "",
      d.attack_level > 0 ? `Ataque +${d.attack_level}` : "", d.defence_level > 0 ? `Defensa +${d.defence_level}` : ""].filter(Boolean);
    if (facts.length) lines.push(line("bz-sp-points", facts.join(" · ")));
    return lines;
  }

  if (d.kind === "specialist") {
    const res = used([["Res. fuego", d.fire_res], ["Res. agua", d.water_res], ["Res. luz", d.light_res], ["Res. tinieblas", d.shadow_res]]);
    lines.push(line("bz-sp-points", "Puntos: " + join([["Ataque", d.attack_points], ["Defensa", d.defence_points],
      ["Elemento", d.element_points], ["HP/MP", d.hp_points], ...res, ...used([["Sin usar", d.remaining_points]])])));
    const perf = used([["Ataque", d.attack_perf], ["Defensa", d.defence_perf], ["Elemento", d.element_perf], ["HP/MP", d.hp_perf],
      ["Res. fuego", d.fire_res_perf], ["Res. agua", d.water_res_perf], ["Res. luz", d.light_res_perf], ["Res. tinieblas", d.shadow_res_perf]]);
    lines.push(line("bz-sp-perf", `Perfección ${d.perfection_level}${perf.length ? ": " + join(perf) : ""}`));
    return lines;
  }

  // Las de compañero no tienen puntos ni perfección: llevan bonus de mejora y el rango de sus habilidades.
  const bonus = used([["Ataque", d.attack_bonus], ["Defensa", d.defence_bonus], ["Red. crítico", d.crit_reduction_bonus], ["HP/MP", d.hp_mp_bonus],
    ["Res. fuego", d.fire_res_bonus], ["Res. agua", d.water_res_bonus], ["Res. luz", d.light_res_bonus], ["Res. tinieblas", d.shadow_res_bonus]]);
  if (bonus.length) lines.push(line("bz-sp-points", "Bonus: " + bonus.map(([label, v]) => `${label} +${v}`).join(" · ")));
  const grades = (d.skills || []).filter((s) => s.grade > 0).map((s) => PARTNER_SKILL_GRADES[s.grade] || s.grade);
  if (grades.length) lines.push(line("bz-sp-perf", "Habilidades: " + grades.join(" · ")));
  return lines;
}

// ---------------------------------------------------------------- vista
// Orden local de los anuncios descargados.
const LOCAL_ORDER = [
  [0, "Precio, ascendente"], [1, "Precio, descendente"], [2, "Cantidad, ascendente"], [3, "Cantidad, descendente"],
  [4, "Tiempo restante, menos primero"], [5, "Tiempo restante, más primero"], [6, "Nivel, ascendente"], [7, "Nivel, descendente"],
];
const SORTERS = {
  0: (a, b) => a.bazar_price - b.bazar_price,
  1: (a, b) => b.bazar_price - a.bazar_price,
  2: (a, b) => a.amount - b.amount || a.bazar_price - b.bazar_price,
  3: (a, b) => b.amount - a.amount || a.bazar_price - b.bazar_price,
  4: (a, b) => a.minutes_left - b.minutes_left,
  5: (a, b) => b.minutes_left - a.minutes_left,
  6: (a, b) => (a.data?.required_level ?? 0) - (b.data?.required_level ?? 0) || a.bazar_price - b.bazar_price,
  7: (a, b) => (b.data?.required_level ?? 0) - (a.data?.required_level ?? 0) || a.bazar_price - b.bazar_price,
};
// Con estos órdenes manda el tiempo restante; con los demás, los anuncios van agrupados por nombre de objeto.
const TIME_ORDERS = new Set([4, 5]);
const MAX_PAGES = 100;      // tope de seguridad de páginas por búsqueda
const SERVERS_KEY = "gv.bazar.servers"; // última lista de servidores conocida
const MAX_JUMPS = 12;       // botones de «ir a» cuando hay varios objetos
const ROWS_PER_PAGE = 50;   // paginación local de la tabla
const RETRIES = 2;          // reintentos si una petición falla

// Texto normalizado para buscar por nombre sin distinguir mayúsculas ni tildes.
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// ---------------------------------------------------------------- sugerencias de nombre
const MIN_SUGGEST = 2;    // letras para empezar a sugerir
const MAX_SUGGEST = 30;
const MAX_VNUMS = 50;     // objetos por petición que admite NosBazar

// Un elemento por nombre: hay objetos distintos que se llaman igual y se buscan juntos.
let nameIndex = null;
function itemNames() {
  if (nameIndex) return nameIndex;
  const names = new Map();
  for (const [vnum, [n, i, notSellable]] of Object.entries(local.items)) {
    if (notSellable || n === "No utilizar") continue; // solo lo que se puede poner a la venta
    const entry = names.get(n);
    if (entry) entry.vnums.push(Number(vnum));
    else names.set(n, { n, i, key: norm(n), vnums: [Number(vnum)] });
  }
  // Lo que puede ir dentro de una perla o un portatarjetas. Si no es también un objeto a la venta, se queda sin números (vnums).
  for (const [category, [, [holder]]] of Object.entries(HOLDER_CATEGORIES)) {
    for (const [n, , icon] of knownContents(Number(category))) {
      if (!n) continue;
      if (!names.has(n)) names.set(n, { n, i: icon ?? local.items[holder]?.[1] ?? 0, key: norm(n), vnums: [] });
      (names.get(n).inside ||= new Set()).add(Number(category));
    }
  }
  if (local.ready) nameIndex = names;
  return names;
}

// De una lista con nombre (n) y nombre normalizado (key), los que contienen todas las palabras;
// delante, los que empiezan igual y después los que tienen una palabra que empieza así.
export function matchNames(list, text) {
  const query = norm(text).trim();
  if (query.length < MIN_SUGGEST) return [];
  const words = query.split(/\s+/);
  const rank = (key) => (key.startsWith(query) ? 0 : ` ${key}`.includes(` ${query}`) ? 1 : 2);
  return list.filter(({ key }) => words.every((w) => key.includes(w)))
    .map((e) => [rank(e.key), e])
    .sort(([a, x], [b, y]) => a - b || byName.compare(x.n, y.n))
    .slice(0, MAX_SUGGEST)
    .map(([, e]) => e);
}

// Todos los objetos del juego para matchNames: [{ v, n, key }]. De los que se llaman igual y tienen el mismo icono, solo el primero.
export function allItems() {
  const known = new Map();
  for (const [v, [n, icon]] of Object.entries(local.items)) if (n && !known.has(`${n}|${icon}`)) known.set(`${n}|${icon}`, { v: Number(v), n, key: norm(n) });
  return [...known.values()];
}

// Lista de sugerencias bajo un campo de texto, con ratón y teclado. id: el de la lista; find(texto): qué sugerir; row(e): lo que se ve; choose(e): al elegir una.
// Devuelve { box, open, close }: box es el campo con su lista.
export function suggestField(input, { id, label, listLabel, find, row, choose }) {
  const list = el("div", { class: "bz-suggest hidden", id, role: "listbox", "aria-label": listLabel });
  let found = [];
  let active = -1;
  const close = () => {
    list.classList.add("hidden");
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  };
  const mark = (i) => {
    active = i;
    [...list.children].forEach((o, n) => o.setAttribute("aria-selected", String(n === i)));
    if (i < 0) { input.removeAttribute("aria-activedescendant"); return; }
    input.setAttribute("aria-activedescendant", `${id}${i}`);
    list.children[i].scrollIntoView({ block: "nearest" });
  };
  const pick = (e) => { choose(e); close(); };
  const open = () => {
    found = input.disabled ? [] : find(input.value);
    if (!found.length) { close(); return; }
    list.replaceChildren(...found.map((e, i) => el("div", { class: "bz-suggest-item", id: `${id}${i}`, role: "option", "aria-selected": "false",
      onpointerdown: (ev) => ev.preventDefault(), onclick: () => pick(e) }, row(e))));
    list.classList.remove("hidden");
    list.scrollTop = 0;
    input.setAttribute("aria-expanded", "true");
    mark(-1);
  };
  for (const [k, v] of Object.entries({ role: "combobox", "aria-label": label, "aria-autocomplete": "list", "aria-controls": id, "aria-expanded": "false" })) input.setAttribute(k, v);
  input.addEventListener("keydown", (e) => {
    const shown = !list.classList.contains("hidden");
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!shown) { open(); return; }
      const step = e.key === "ArrowDown" ? 1 : -1;
      mark(active < 0 && step < 0 ? found.length - 1 : (active + step + found.length) % found.length);
    } else if (e.key === "Enter" && shown) {
      // Con una sugerencia marcada, Intro la elige; si no, se queda el texto tal cual.
      if (active >= 0) { e.preventDefault(); pick(found[active]); } else close();
    } else if (e.key === "Escape" && shown) {
      e.preventDefault();
      close();
    }
  });
  return { box: el("div", { class: "bz-multi-anchor" }, input, list), open, close };
}

// Lo que solo existe dentro de otro objeto se sugiere en su categoría, que es donde se busca.
function suggestNames(text, category = 0) {
  return matchNames([...itemNames().values()].filter(({ vnums, inside }) => vnums.length || inside?.has(category)), text);
}

// Palabras que no distinguen un objeto de otro.
const LINK_WORDS = new Set(["de", "del", "la", "el", "los", "las", "al", "a", "y", "en", "con", "para"]);
const wordsOf = (text) => norm(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !LINK_WORDS.has(w));

// Objetos emparentados con uno: los que tienen todas sus palabras y alguna más
// («Caja del raid de Mecacoloso» -> la simple, la legendaria y la fenomenal).
function similarVnums(name) {
  const words = wordsOf(name);
  if (words.length < 2) return []; // con una sola palabra saldría cualquier cosa
  const vnums = [...itemNames().values()]
    .filter((e) => e.n !== name && words.every((w) => wordsOf(e.n).includes(w)))
    .flatMap((e) => e.vnums);
  return vnums.length <= MAX_VNUMS ? vnums : [];
}

// NosBazar busca el texto seguido. Si las palabras aparecen sueltas («caja mecacoloso»), se piden los objetos por su número.
function looseVnums(text) {
  const query = norm(text).trim();
  const words = query.split(/\s+/);
  if (words.length < 2) return null;
  const found = [...itemNames().values()].filter(({ key, vnums }) => vnums.length && words.every((w) => key.includes(w)));
  if (!found.length || found.every(({ key }) => key.includes(query))) return null;
  const vnums = found.flatMap((e) => e.vnums);
  return vnums.length <= MAX_VNUMS ? vnums : null;
}

// ---------------------------------------------------------------- filtros locales
// Se describen con datos sencillos para poder guardarlos en los avisos:
//   { category, shells: [{ vnum, rank, min, max }], shellAll, sp: { card, name, exact, grade, count, stats: [{ stat, min, max }] } | null }
// En sp, card es 0 (da igual), -1 (con contenido) o -2 (vacío); los avisos antiguos guardan ahí el número de la tarjeta.
const inRange = (value, { min, max }) => (min == null || value >= min) && (max == null || value <= max);

function matchesShells(item, { category, shells, shellAll }) {
  if (!shells.length) return true;
  const own = item.data?.shells || [];
  // «Coincidir todos»: cada efecto elegido tiene que estar; sin marcar, basta con uno.
  const has = (flt) => own.some((s) => isArmorGrade(s.grade) === (category === 2) && s.vnum === flt.vnum
    && (flt.rank < 0 || gradeRank(s.grade) >= flt.rank) && inRange(s.value, flt));
  return shellAll ? shells.every(has) : shells.some(has);
}

function matchesSp(item, { category, sp }) {
  if (!sp) return true;
  const d = item.data || {};
  if (!SP_KIND[category]?.includes(d.kind)) return false;
  const inside = containedVnum(item) || containedMob(item);
  if (sp.card === -2 ? inside : sp.card === -1 ? !inside : sp.card && inside !== sp.card) return false;
  // El nombre completo de uno de la lista busca solo ese; un trozo, todos los que lo contengan.
  if (sp.name && !nameMatches(contentName(item), sp.name, sp.exact)) return false;
  if ((sp.grade || sp.stats.length) && !inside) return false;
  if (sp.grade && (d.skills || []).filter((s) => s.grade >= sp.grade).length < sp.count) return false;
  return sp.stats.every((s) => inRange(d[s.stat], s));
}

const matchesLocal = (item, filters) => matchesShells(item, filters) && matchesSp(item, filters);

export { GRADE_COLORS, LOCAL_APP, RARE_COLORS, RARE_NAMES, apiSearch, containedVnum, contentName, nameMatches, dbSetting, el, fillSelect, fmt, gradeIndex, iconEl, itemInfo, loadItems, matchesLocal, orName, shellText, sleep, vnumsOf };

export class BazarView {
  constructor(root, { onStatus } = {}) {
    this.root = root;
    this.onStatus = onStatus || (() => {});
    this.all = [];        // anuncios descargados
    this.insideCache = new Map(); // perlas descargadas hace poco, para no repetir la descarga al buscar otro nombre
    this.view = [];       // anuncios tras filtros y orden locales
    this.page = 0;        // página local de la tabla
    this.busy = false;
    this.cancel = false;
    this.shellRows = [];
    this.built = false;
    this.loadedKey = null; // filtros de servidor con los que se descargó
  }

  show() {
    if (!this.built) this.build();
    this.root.classList.remove("hidden");
  }

  build() {
    this.built = true;
    const f = (this.f = {});
    const field = (label, control, id) => el("label", { class: "bz-field", id }, el("span", { text: label }), control);

    f.server = el("select", { "aria-label": "Servidor" });
    f.category = el("select");
    f.sub = el("select");
    f.level = el("select");
    f.rare = multiSelect("Rareza"); // admite varias a la vez
    f.upgrade = el("select");
    f.name = el("input", { type: "search", placeholder: "Ej.: estigia", autocomplete: "off" });
    f.order = el("select");
    fillSelect(f.category, CATEGORIES);
    fillSelect(f.order, LOCAL_ORDER);

    f.subField = field("Clase", f.sub, "bzSubField");
    f.levelField = field("Nivel", f.level);
    f.rareField = el("div", { class: "bz-field" }, el("span", { text: "Rareza" }), f.rare.el);
    f.upgradeField = field("Mejora", f.upgrade);

    f.shellList = el("div", { class: "bz-shell-list" });
    this.shellRows = Array.from({ length: SHELL_SLOTS }, (_, i) => this.makeShellRow(i));
    f.shellList.append(...this.shellRows.map((r) => r.wrap));
    f.shellHint = el("span", { class: "muted small" });
    f.shellAll = el("input", { type: "checkbox", checked: true, onchange: () => this.applyLocal() });
    f.shellBox = el("div", { class: "bz-shells" },
      el("div", { class: "bz-shells-head" }, el("b", { text: "Conchas" }), f.shellHint),
      el("label", { class: "bz-check", title: "Marcado: el objeto debe tener todos los efectos elegidos. Sin marcar: basta con uno." },
        f.shellAll, el("span", { text: "Coincidir todos" })),
      f.shellList);

    this.makeSpBox();

    f.search = el("button", { class: "primary", type: "submit", text: "Buscar" });
    f.stop = el("button", { type: "button", class: "hidden", text: "Detener", onclick: () => { this.cancel = true; } });
    f.clear = el("button", { type: "button", text: "Limpiar filtros", onclick: () => this.clearLocal() });
    f.stale = el("div", { class: "bz-stale hidden", text: "Has cambiado la búsqueda: pulsa «Buscar» para descargar de nuevo." });

    const form = el("form", { class: "bz-filters card", onsubmit: (e) => { e.preventDefault(); this.search(); } },
      this.makePanel("search", "Búsquedas","Al pulsar «Buscar» descargo todos los anuncios que cumplan esto.",
        field("Servidor", f.server), this.makeNameField(),
        field("Categoría", f.category),
        f.subField, f.levelField, f.rareField, f.upgradeField,
        el("div", { class: "row bz-buttons" }, f.search, f.stop,
          el("button", { type: "button", text: "🔔 Crear aviso", title: "Buscar esto cada cierto tiempo, con los filtros puestos ahora, y avisar", onclick: () => this.onCreateAlert?.() })), f.stale),
      this.makePanel("local", "Filtros","Se aplican al momento sobre lo descargado.",
        field("Ordenar según", f.order), f.shellBox, f.spBox,
        el("div", { class: "row" }, f.clear)));
    f.form = form;

    // resultados
    f.statusLine = el("div", { class: "muted small bz-status", text: "Elige la búsqueda y pulsa «Buscar»." });
    f.count = el("div", { class: "bz-count" });
    f.jumps = el("div", { class: "bz-jumps hidden", role: "group", "aria-label": "Objetos encontrados" });
    f.table = el("div", { class: "bz-table" });
    f.prev = el("button", { class: "ghost", type: "button", text: "◀", title: "Página anterior", onclick: () => this.goPage(this.page - 1) });
    f.next = el("button", { class: "ghost", type: "button", text: "▶", title: "Página siguiente", onclick: () => this.goPage(this.page + 1) });
    f.pageLabel = el("span", { class: "muted" });
    f.pager = el("div", { class: "row bz-pager hidden" }, f.prev, f.pageLabel, f.next);

    f.saved = el("select", { class: "bz-saved", "aria-label": "Últimas búsquedas", title: "Ver los resultados guardados de una búsqueda anterior",
      onchange: () => { const { value } = f.saved; f.saved.value = ""; if (value) this.openSaved(value); } });

    const results = el("section", { class: "bz-results card" },
      el("div", { class: "bz-results-head" },
        el("div", {}, el("div", { class: "kicker", text: "BAZAR DE NOSTALE" }), el("div", { class: "path", text: "Resultados" })),
        el("div", { class: "row bz-results-tools" }, f.saved, this.makeConnection(),
          el("a", { class: "muted small", href: "https://nosbazar.com", target: "_blank", rel: "noopener", text: "Datos de NosBazar ↗" }))),
      f.statusLine, f.count, f.jumps, f.table, f.pager);

    this.root.replaceChildren(form, results);
    const panels = Object.values(this.panels);
    panels.forEach((p) => this.applyPanel(p));
    window.addEventListener("resize", () => panels.forEach((p) => this.placePanel(p)));

    // Filtros de servidor: no buscan solos, solo avisan de que hay que pulsar «Buscar».
    f.category.onchange = () => { this.categoryChanged(); this.markStale(); this.applyLocal(); };
    for (const s of [f.sub, f.level, f.rare, f.upgrade]) s.onchange = () => this.markStale();
    f.sub.addEventListener("change", () => this.refreshSpCards());
    f.server.onchange = () => { localStorage.setItem("gv.bazar.server", f.server.value); this.markStale(); };
    // Filtros locales: al instante.
    f.order.onchange = () => this.applyLocal();

    this.restoreState();
    this.loadServers();
    this.refreshSaved();
  }

  // ---- nombre con sugerencias. Al elegir una se busca solo ese objeto; si se escribe y no se elige, todo lo que contenga el texto.
  makeNameField() {
    const f = this.f;
    f.nameNote = el("span", { class: "bz-exact small hidden", });
    const { box, open, close } = suggestField(f.name, {
      id: "bzNames", label: "Nombre", listLabel: "Objetos que coinciden",
      find: (text) => suggestNames(text, this.category),
      row: (e) => [iconEl(e.i), el("span", { text: e.n }),
        e.inside?.has(this.category) ? el("span", { class: "muted small bz-suggest-note", text: `${e.vnums.length ? "y " : ""}en ${HOLDER_CATEGORIES[this.category][0]}` }) : null],
      choose: (e) => {
        f.name.value = e.n;
        this.setExact(true);
        this.markStale();
      },
    });
    f.name.addEventListener("input", () => { this.setExact(false); this.markStale(); open(); });
    f.name.addEventListener("blur", close);
    return el("div", { class: "bz-field" }, el("span", { text: "Nombre" }), box, f.nameNote);
  }

  setExact(on) {
    this.exact = !!on;
    this.f.nameNote.textContent = "Solo este objeto. Cambia el texto para buscar parecidos.";
    this.f.nameNote.classList.toggle("hidden", !this.exact);
  }

  // Números de los objetos que se llaman exactamente así, si se eligió una sugerencia.
  exactVnums() {
    const vnums = this.exact ? itemNames().get(this.f.name.value.trim())?.vnums : null;
    return vnums?.length ? vnums.slice(0, MAX_VNUMS) : null;
  }

  // ---- conexión: de dónde salen los anuncios
  makeConnection() {
    const f = this.f;
    const source = el("a", { target: "_blank", rel: "noopener" });
    const input = el("input", { type: "text", "aria-label": "Dirección de la API", placeholder: DEFAULT_API, spellcheck: "false" });
    const note = el("div", { class: "muted small", role: "status" });
    const save = el("button", { type: "submit", class: "primary", text: "Probar y guardar" });
    const dialog = el("dialog", { class: "bz-dialog card" },
      el("form", { onsubmit: (e) => { e.preventDefault(); apply(input.value); } },
        el("b", { text: "Conexión" }),
        el("span", { class: "muted small", text: "Los anuncios vienen de NosBazar. Si algún día deja de funcionar, escribe aquí la dirección de otra copia de su servidor." }),
        input, note, source,
        el("div", { class: "row" }, save,
          el("button", { type: "button", text: "Usar NosBazar", onclick: () => apply(DEFAULT_API, true) }),
          el("button", { type: "button", text: "Cerrar", onclick: () => dialog.close() }))));
    const show = () => {
      input.value = API;
      source.href = new URL(API).origin;
      source.textContent = `${new URL(API).host} ↗`;
    };
    // Solo se guarda si responde como NosBazar (volver a la original se permite siempre).
    const apply = async (text, force = false) => {
      let api;
      try { api = normalizeApi(text); } catch { note.textContent = "Esa dirección no es válida."; return; }
      save.disabled = true;
      note.textContent = "Probando…";
      let works = true;
      try { await fetchServers(api); } catch { works = false; }
      save.disabled = false;
      if (this.busy) { note.textContent = "Espera a que termine la búsqueda en curso."; return; }
      if (!works && !force) { note.textContent = "No responde como un servidor de NosBazar. No he cambiado nada."; return; }
      API = api;
      if (api === DEFAULT_API) localStorage.removeItem(API_KEY);
      else localStorage.setItem(API_KEY, api);
      show();
      note.textContent = works ? "Conectado. Se usará en las próximas búsquedas." : "Dirección original restaurada, pero ahora mismo no responde.";
      this.loadServers();
    };
    f.dialog = dialog;
    return [el("button", { type: "button", class: "ghost small", text: "⚙ Conexión", onclick: () => { show(); note.textContent = ""; dialog.showModal(); } }), dialog];
  }

  // ---- últimas búsquedas
  async refreshSaved() {
    const f = this.f;
    let list = [];
    try { list = await listSaved(); } catch { /* el navegador no deja guardar */ }
    const when = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    this.saved = new Map(list.map((s) => [s.key, s]));
    f.saved.replaceChildren(
      el("option", { value: "", text: list.length ? "Últimas búsquedas" : "Sin búsquedas guardadas" }),
      ...list.map((s) => el("option", { value: s.key, text: `${when.format(s.date)} · ${s.label} (${fmt.format(s.count)})` })));
    f.saved.value = "";
    f.saved.disabled = this.busy || !list.length;
  }

  // Resumen de la búsqueda actual: «estigia · Arma · R7, R8 · FrosTale».
  searchLabel() {
    const f = this.f;
    const text = (s) => s.selectedOptions[0]?.textContent || "";
    const parts = [f.name.value.trim(), text(f.category)];
    for (const s of [f.sub, f.level, f.upgrade]) if (!s.disabled && s.value !== "0") parts.push(text(s));
    if (!f.rare.disabled && f.rare.value !== "0") parts.push(f.rare.el.querySelector("button").textContent);
    parts.push(text(f.server));
    return parts.filter(Boolean).join(" · ");
  }

  async openSaved(key, reason = "") {
    const meta = this.saved?.get(key);
    let items = null;
    try { items = meta && await readSaved(key); } catch { /* se avisa debajo */ }
    if (this.busy) return;
    if (!items) { this.setStatus("No he podido abrir esa búsqueda guardada."); return; }
    const date = new Date(meta.date).toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short" });
    this.showItems(meta, items, `${reason}Búsqueda guardada el ${date}: puede haber anuncios vendidos o con otro precio. Pulsa «Buscar» para actualizarla.`);
  }

  // Enseña unos anuncios ya descargados y deja puesta la búsqueda de la que salieron.
  showItems(meta, items, status, clearFilters = false) {
    const f = this.f;
    const { form } = meta;
    this.restoring = true;
    try {
      if (![...f.server.options].some((o) => o.value === form.server)) f.server.append(el("option", { value: form.server, text: meta.serverName }));
      f.server.value = form.server;
      f.category.value = form.category;
      f.name.value = form.name;
      this.setExact(form.exact);
      this.loaded = meta.loaded;
      this.categoryChanged();
      for (const k of ["sub", "level", "rare", "upgrade"]) if (!f[k].disabled) f[k].value = form[k];
    } finally {
      this.restoring = false;
    }
    this.loadedKey = this.serverKey();
    // El tiempo restante se descuenta desde que se guardó.
    const elapsed = Math.floor((Date.now() - meta.date) / 60000);
    this.all = items.map((it) => ({ ...it, minutes_left: it.minutes_left - elapsed }));
    this.markStale();
    if (clearFilters) this.clearLocal();
    this.applyLocal();
    this.setStatus(status);
    loadItems(vnumsOf(this.all)).then(() => this.applyLocal(true));
  }

  // ---- apartados de filtros: cada uno va acoplado a la izquierda o flotante, sin depender del otro
  // (se arrastran por la cabecera y se pliegan)
  makePanel(key, title, hint, ...children) {
    this.panels ||= {};
    const p = (this.panels[key] = { state: this.readPanels()[key] || {} });
    const st = p.state;
    p.fold = el("button", { type: "button", class: "ghost bz-panel-btn", onclick: () => {
      st.collapsed = !st.collapsed;
      this.applyPanel(p);
    } });
    p.float = el("button", { type: "button", class: "ghost bz-panel-btn", onclick: () => {
      if (!st.floating && st.x == null) {
        const r = p.box.getBoundingClientRect(); // la primera vez se suelta donde está
        st.x = r.left;
        st.y = r.top;
        // Si el otro ya está suelto justo ahí, se separa un poco para que no lo tape.
        const other = Object.values(this.panels).find((o) => o !== p && o.state.floating);
        if (other && Math.abs(other.state.x - st.x) < 30 && Math.abs(other.state.y - st.y) < 30) {
          st.x += 40;
          st.y += 40;
        }
      }
      st.floating = !st.floating;
      st.collapsed = false;
      this.applyPanel(p);
      if (st.floating) this.raisePanel(p);
    } });
    p.head = el("div", { class: "bz-panel-head" },
      el("span", { class: "bz-grip muted small", text: "⠿" }), el("span", { class: "kicker", text: title }), el("span", { class: "spacer" }), p.fold, p.float);
    p.box = el("div", { class: "bz-group bz-panel" }, p.head,
      el("div", { class: "bz-panel-body" }, el("span", { class: "muted small", text: hint }), ...children));
    p.box.addEventListener("pointerdown", () => this.raisePanel(p));

    let grab = null; // distancia del puntero a la esquina del panel mientras se arrastra
    p.head.addEventListener("pointerdown", (e) => {
      if (!st.floating || e.button !== 0 || e.target.closest("button")) return;
      const r = p.box.getBoundingClientRect();
      grab = { x: e.clientX - r.left, y: e.clientY - r.top };
      p.head.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    p.head.addEventListener("pointermove", (e) => {
      if (!grab) return;
      st.x = e.clientX - grab.x;
      st.y = e.clientY - grab.y;
      this.placePanel(p);
    });
    const drop = () => {
      if (!grab) return;
      grab = null;
      this.savePanels();
    };
    p.head.addEventListener("pointerup", drop);
    p.head.addEventListener("pointercancel", drop);
    return p.box;
  }

  applyPanel(p) {
    const floating = !!p.state.floating;
    const folded = floating && !!p.state.collapsed;
    p.box.classList.toggle("floating", floating);
    p.box.classList.toggle("collapsed", folded);
    p.fold.classList.toggle("hidden", !floating);
    p.fold.textContent = folded ? "▼" : "▲";
    p.fold.title = folded ? "Desplegar" : "Plegar";
    p.fold.setAttribute("aria-label", p.fold.title);
    p.fold.setAttribute("aria-expanded", String(!folded));
    p.float.textContent = floating ? "Acoplar" : "⧉ Soltar";
    p.float.title = floating ? "Volver a fijar estos filtros a la izquierda" : "Soltar estos filtros para moverlos por la pantalla";
    p.head.title = floating ? "Arrastra para mover" : "";
    // Con los dos sueltos la columna izquierda desaparece y los resultados ocupan todo el ancho.
    this.f.form.classList.toggle("undocked", Object.values(this.panels).every((o) => o.state.floating));
    this.placePanel(p);
    this.savePanels();
  }

  // Coloca un panel flotante sin dejar que se salga de la ventana.
  placePanel({ state, box, head }) {
    if (!state.floating) {
      box.style.left = box.style.top = box.style.maxHeight = "";
      return;
    }
    const clamp = (v, max) => Math.min(Math.max(Number(v) || 0, 0), Math.max(max, 0));
    // Por abajo basta con que quepa la cabecera: el resto del panel se encoge y tiene su propio scroll.
    const x = clamp(state.x, window.innerWidth - box.offsetWidth);
    const y = clamp(state.y, window.innerHeight - head.offsetHeight - 24);
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    box.style.maxHeight = `${window.innerHeight - y}px`;
  }

  // El último panel tocado queda por encima del otro.
  raisePanel(p) {
    for (const o of Object.values(this.panels)) o.box.classList.toggle("on-top", o === p);
  }

  readPanels() {
    try {
      const saved = JSON.parse(localStorage.getItem(PANEL_KEY) || "{}") || {};
      return "floating" in saved ? { local: saved } : saved; // formato anterior: solo el apartado 2
    } catch {
      return {};
    }
  }

  savePanels() {
    const states = Object.fromEntries(Object.entries(this.panels).map(([key, p]) => [key, p.state]));
    try { localStorage.setItem(PANEL_KEY, JSON.stringify(states)); } catch { /* sin espacio */ }
  }

  // Al recargar la página se recuperan los filtros y los anuncios ya descargados (guardados en sessionStorage).
  saveState() {
    if (this.restoring || !this.f) return;
    const f = this.f;
    const st = {
      category: f.category.value, sub: f.sub.value, level: f.level.value, rare: f.rare.value, upgrade: f.upgrade.value,
      name: f.name.value, exact: this.exact, order: f.order.value, page: this.page,
      shells: this.shellRows.map((r) => [r.effect.value, r.rank.value, r.min.value, r.max.value]),
      shellAll: f.shellAll.checked,
      sp: { card: f.spCard.value, name: f.spName.value, grade: f.spGrade.value, count: f.spCount.value, rows: this.spRows.map((r) => [r.stat.value, r.min.value, r.max.value]) },
      loaded: this.loaded || null, loadedKey: this.loadedKey,
    };
    try {
      sessionStorage.setItem(STATE_KEY, JSON.stringify({ ...st, all: this.busy ? [] : this.all }));
    } catch {
      // Demasiados anuncios para guardarlos: se guardan solo los filtros.
      try { sessionStorage.setItem(STATE_KEY, JSON.stringify({ ...st, loaded: null, loadedKey: null, all: [] })); } catch { /* sin espacio */ }
    }
  }

  restoreState() {
    const f = this.f;
    let st = null;
    try { st = JSON.parse(sessionStorage.getItem(STATE_KEY) || "null"); } catch { st = null; }
    this.restoring = true;
    try {
      if (st?.loaded && Array.isArray(st.all) && st.all.length) {
        this.loaded = st.loaded;
        this.loadedKey = st.loadedKey;
        this.all = st.all;
      }
      if (st) f.category.value = st.category ?? "0";
      this.categoryChanged();
      if (st) {
        for (const k of ["sub", "level", "rare", "upgrade"]) if (!f[k].disabled && st[k] != null) f[k].value = st[k];
        (st.shells || []).forEach(([e, r, mn, mx], i) => {
          const row = this.shellRows[i];
          if (!row || row.effect.disabled) return;
          row.effect.value = e; row.rank.value = r; row.min.value = mn; row.max.value = mx;
          this.shellRowChanged(row, false);
        });
        f.name.value = st.name || "";
        this.setExact(st.exact);
        f.order.value = st.order ?? "0";
        f.shellAll.checked = st.shellAll ?? true;
        if (st.sp && SP_KIND[this.category]) {
          f.spCard.value = Number(st.sp.card) > 0 ? "0" : st.sp.card;
          f.spName.value = st.sp.name || "";
          this.refreshSpCards();
          f.spGrade.value = st.sp.grade;
          f.spCount.value = st.sp.count;
          st.sp.rows.forEach(([stat, mn, mx], i) => {
            const r = this.spRows[i];
            if (!r) return;
            r.stat.value = stat; r.min.value = mn; r.max.value = mx;
            this.spRowChanged(r, false);
          });
        }
        this.page = st.page || 0;
      }
    } finally {
      this.restoring = false;
    }
    this.applyLocal(true);
    // Por si falta algún nombre o icono de lo recuperado.
    if (this.all.length) loadItems(vnumsOf(this.all)).then(() => this.applyLocal(true));
    if (this.all.length) this.setStatus(`${fmt.format(this.all.length)} anuncios recuperados de la búsqueda anterior. Pulsa «Buscar» para actualizarlos.`);
  }

  async loadServers() {
    const f = this.f;
    let known = [];
    try { known = JSON.parse(localStorage.getItem(SERVERS_KEY) || "[]"); } catch { /* se vuelve a pedir */ }
    const fill = (list) => {
      // El que ya esté elegido, el último usado o, si no hay ninguno, el predeterminado.
      const wanted = [Number(f.server.value), Number(localStorage.getItem("gv.bazar.server"))];
      const preferred = wanted.map((id) => id && list.find((s) => s.id === id)).find(Boolean)
        || list.find((s) => DEFAULT_SERVER.test(s.name)) || list[0];
      fillSelect(f.server, list.map((s) => [s.id, s.name]), preferred?.id);
      this.markStale();
    };
    // Mientras llega la lista se usa la de la última vez.
    if (known.length) fill(known);
    else fillSelect(f.server, [[0, "Cargando…"]]);
    try {
      const list = (await fetchServers(API)).map(({ id, name }) => ({ id, name }));
      localStorage.setItem(SERVERS_KEY, JSON.stringify(list));
      fill(list);
    } catch {
      if (!known.length) fill([{ id: 15, name: "FrosTale" }]);
      this.setStatus("No he podido cargar la lista de servidores de NosBazar.");
    }
  }

  get category() { return Number(this.f.category.value); }
  // Categoría de los anuncios descargados (puede no ser la del selector).
  get loadedCategory() { return this.loaded?.filters.category ?? this.category; }

  categoryChanged() {
    const f = this.f;
    const c = this.category;
    // Todos los filtros se ven siempre; los que no se aplican a la categoría quedan desactivados.
    const set = (fieldEl, select, opts) => {
      const usable = !!(opts && opts.length);
      const list = usable ? opts : [[0, "Todos"]];
      if (select.setOptions) select.setOptions(list);
      else fillSelect(select, list);
      select.disabled = !usable;
      fieldEl.classList.toggle("disabled", !usable);
    };
    set(f.subField, f.sub, SUBCATEGORIES[c]);
    if (c === 5) fillSpecialistSelect(f.sub);
    f.subField.querySelector("span").textContent = c === 1 || c === 2 ? "Clase" : c === 0 ? "Clase / tipo" : "Tipo";
    set(f.levelField, f.level, LEVELS[c]);
    set(f.rareField, f.rare, RARE_OPTS[c]);
    f.rareField.querySelector("span").textContent = c === 5 ? "Perfección" : "Rareza";
    set(f.upgradeField, f.upgrade, UPGRADE_OPTS[c]);
    this.refreshShellBox();
    this.refreshSpBox();
  }

  // ---- filtro de lo que llevan dentro los portatarjetas y las perlas (Especialista, Mascota, Compañero y Montura)
  makeSpBox() {
    const f = this.f;
    const changed = () => this.applyLocal();
    f.spTitle = el("b", { text: "Especialistas" });
    f.spHint = el("span", { class: "muted small" });
    f.spCard = el("select", { "aria-label": "Contenido", onchange: changed });
    fillSelect(f.spCard, [[0, "Todos"], [-1, "Con contenido"], [-2, "Vacíos"]]);
    f.spNames = el("datalist", { id: "bzContents" });
    f.spName = el("input", { type: "text", list: "bzContents", autocomplete: "off", placeholder: "Escribe para elegir", oninput: changed });
    f.spNameField = el("label", { class: "bz-field" }, el("span", { text: "¿Cuál?" }), f.spName, f.spNames);
    f.spNameNote = el("div", { class: "muted small" });
    localReady.then(() => this.refreshSpCards());
    f.spGrade = el("select", { "aria-label": "Rango de las habilidades", onchange: () => { f.spCount.disabled = f.spGrade.value === "0"; changed(); } });
    fillSelect(f.spGrade, [[0, "Cualquier rango"], [7, "Rango S"], ...[6, 5, 4, 3, 2].map((g) => [g, `Rango ${PARTNER_SKILL_GRADES[g]} o más`])]);
    f.spCount = el("select", { "aria-label": "Cuántas habilidades", onchange: changed });
    fillSelect(f.spCount, [[1, "Al menos 1"], [2, "Al menos 2"], [3, "Las 3"]], 3);
    f.spSkills = el("div", { class: "bz-field" }, el("span", { text: "Habilidades" }), el("div", { class: "bz-sp-skills" }, f.spGrade, f.spCount));
    this.spRows = Array.from({ length: SP_SLOTS }, (_, i) => {
      const stat = el("select", { "aria-label": `Dato ${i + 1}` });
      const min = el("input", { type: "number", min: "0", step: "1", placeholder: "Mín.", "aria-label": "Valor mínimo", oninput: changed });
      const max = el("input", { type: "number", min: "0", step: "1", placeholder: "Máx.", "aria-label": "Valor máximo", oninput: changed });
      const row = { stat, min, max };
      row.wrap = el("div", { class: "bz-shell-row" },
        el("div", { class: "bz-shell-top" }, el("span", { class: "bz-shell-num", text: String(i + 1) }), stat),
        el("div", { class: "bz-minmax" }, min, el("span", { class: "muted", text: "–" }), max));
      stat.onchange = () => this.spRowChanged(row);
      return row;
    });
    f.spBox = el("div", { class: "bz-shells" },
      el("div", { class: "bz-shells-head" }, f.spTitle, f.spHint),
      el("label", { class: "bz-field" }, el("span", { text: "Contenido" }), f.spCard),
      f.spNameField, f.spNameNote,
      f.spSkills,
      f.spStats = el("div", { class: "bz-shell-list" }, this.spRows.map((r) => r.wrap)));
  }

  // El mínimo y el máximo se activan al elegir un dato.
  spRowChanged(row, apply = true) {
    const on = row.stat.value !== "0";
    row.min.disabled = row.max.disabled = !on;
    row.wrap.classList.toggle("disabled", !on);
    if (apply) this.applyLocal();
  }

  // Se vacía al cambiar de categoría: los datos de unas y otras son distintos.
  refreshSpBox() {
    const c = this.category;
    if (this.spCat === c) return;
    this.spCat = c;
    const f = this.f;
    const usable = !!SP_KIND[c];
    f.spBox.classList.toggle("disabled", !usable);
    f.spTitle.textContent = SP_TITLE[c] || "Especialistas, mascotas, compañeros y monturas";
    f.spCard.disabled = !usable;
    f.spHint.textContent = usable ? "El anuncio debe cumplir todo lo que indiques." : "Elige la categoría Especialista, Mascota, Compañero o Montura para usarlo.";
    f.spSkills.classList.toggle("hidden", c !== 7);
    f.spStats.classList.toggle("hidden", usable && !SP_STATS[c]);
    for (const r of this.spRows) r.stat.replaceChildren(el("option", { value: "0", text: "Sin filtro" }), ...(SP_STATS[c] || []).map(([label, list]) => optionGroup(label, list)));
    this.clearSp();
  }

  clearSp() {
    const f = this.f;
    f.spCard.value = "0";
    f.spName.value = "";
    this.refreshSpCards();
    f.spGrade.value = "0";
    f.spCount.value = "3";
    f.spCount.disabled = true;
    for (const r of this.spRows) {
      r.stat.value = "0";
      r.min.value = r.max.value = "";
      this.spRowChanged(r, false);
    }
  }

  // Lo que se puede elegir: delante, lo que hay en los anuncios descargados (con cuántos) y después el resto de lo que existe.
  refreshSpCards() {
    const f = this.f;
    const c = this.category;
    const usable = !!SP_KIND[c];
    f.spName.disabled = !usable || f.spCard.value === "-2";
    f.spNameField.classList.toggle("disabled", f.spName.disabled);
    const found = new Map();
    if (usable && c === this.loadedCategory) {
      for (const it of this.all) {
        const n = contentName(it);
        if (n) found.set(n, (found.get(n) || 0) + 1);
      }
    }
    const byText = ([a], [b]) => byName.compare(a, b);
    const rest = new Map(knownContents(c, f.sub.disabled ? 0 : Number(f.sub.value)).filter(([n]) => n && !found.has(n)));
    const options = [...[...found].sort(byText).map(([n, count]) => [n, `${fmt.format(count)} en los resultados`]), ...[...rest].sort(byText)];
    const key = JSON.stringify(options);
    if (key !== this.spCardsKey) {
      this.spCardsKey = key;
      this.contentKeys = new Set(options.map(([n]) => norm(n)));
      f.spNames.replaceChildren(...options.map(([n, note]) => el("option", { value: n, label: note || null })));
    }
    const name = f.spName.disabled ? "" : f.spName.value.trim();
    f.spNameNote.textContent = !name ? "" : this.contentKeys.has(norm(name)) ? "Solo este." : "Todos los que contengan ese texto. Elige uno de la lista para ver solo ese.";
  }

  // Tipo del bazar que basta descargar para lo elegido en el filtro de contenido (0 si hacen falta todos).
  contentSub() {
    const f = this.f;
    const c = this.category;
    const sp = this.spConfig();
    if (!sp || f.sub.disabled || f.sub.value !== "0") return 0;
    let sub = 0;
    if (c === 5) sub = sp.card === -2 ? 1 : sp.exact ? specialistSub(sp.name) : 0;
    else if (c === 6 || c === 12) sub = sp.card === -2 ? 1 : 2;
    else if (c === 7 && sp.exact) {
      const has = (type) => knownContents(7, type).some(([n]) => norm(n) === norm(sp.name));
      sub = has(2) && !has(3) ? 2 : 0; // las tarjetas van repartidas en varios tipos
    }
    return [...f.sub.options].some((o) => o.value === String(sub)) ? sub : 0;
  }

  // La petición para un aviso, reducida a lo que hace falta: solo mira unas cuantas páginas.
  narrowed() {
    const body = this.body(0);
    const sub = this.contentSub();
    if (sub) body.filters.sub_category = sub;
    return body;
  }

  // Lo elegido en el filtro de contenido, o null si no filtra nada.
  spConfig() {
    const f = this.f;
    const c = this.category;
    if (!SP_KIND[c]) return null;
    const num = (inp) => (inp.value === "" ? null : Number(inp.value));
    const card = Number(f.spCard.value);
    const name = card === -2 ? "" : f.spName.value.trim();
    const exact = !!name && !!this.contentKeys?.has(norm(name));
    const grade = c === 7 ? Number(f.spGrade.value) : 0;
    const stats = this.spRows.map((r) => ({ stat: r.stat.value, min: num(r.min), max: num(r.max) }))
      .filter((s) => s.stat !== "0" && (s.min != null || s.max != null));
    return card || name || grade || stats.length ? { card, name, exact, grade, count: Number(f.spCount.value), stats } : null;
  }

  // Las conchas solo están disponibles con la categoría Arma o Armadura elegida.
  refreshShellBox() {
    const f = this.f;
    const c = this.category;
    const shells = c === 1 || c === 2;
    if (this.shellCat === c) return;
    this.shellCat = c;
    f.shellBox.classList.toggle("disabled", !shells);
    f.shellHint.textContent = shells
      ? `Efectos de ${c === 1 ? "arma" : "armadura"}: hasta 4. Mín. y máx. son opcionales.`
      : "Elige la categoría Arma o Armadura para usarlas.";
    f.shellAll.disabled = !shells;
    for (const r of this.shellRows) {
      if (shells) fillShellSelect(r.effect, c);
      else fillSelect(r.effect, [[0, "Busca en Arma o Armadura"]]);
      r.effect.disabled = !shells;
      r.rank.value = "-1";
      r.min.value = "";
      r.max.value = "";
      this.shellRowChanged(r, false);
    }
  }

  makeShellRow(i) {
    const effect = el("select", { "aria-label": `Efecto de concha ${i + 1}` });
    const rank = el("select", { "aria-label": "Rango mínimo" });
    fillSelect(rank, [[-1, "Cualquier rango"], [0, "Rango C o más"], [1, "Rango B o más"], [2, "Rango A o más"], [3, "Solo rango S"]], -1);
    const min = el("input", { type: "number", min: "0", step: "1", placeholder: "Mín. (opcional)", "aria-label": "Valor mínimo" });
    const max = el("input", { type: "number", min: "0", step: "1", placeholder: "Máx. (opcional)", "aria-label": "Valor máximo" });
    const row = { effect, rank, min, max };
    row.wrap = el("div", { class: "bz-shell-row" },
      el("div", { class: "bz-shell-top" }, el("span", { class: "bz-shell-num", text: String(i + 1) }), effect),
      rank,
      el("div", { class: "bz-minmax" }, min, el("span", { class: "muted", text: "–" }), max));
    effect.onchange = () => this.shellRowChanged(row);
    rank.onchange = () => this.applyLocal();
    min.oninput = () => this.applyLocal();
    max.oninput = () => this.applyLocal();
    return row;
  }

  // Rango, mínimo y máximo solo se activan cuando la fila tiene un efecto elegido.
  shellRowChanged(row, apply = true) {
    const on = !row.effect.disabled && Number(row.effect.value) > 0;
    row.rank.disabled = !on;
    row.min.disabled = !on;
    row.max.disabled = !on;
    row.wrap.classList.toggle("disabled", !on);
    if (apply) this.applyLocal();
  }

  shellConfig() {
    const c = this.category;
    if (!(c === 1 || c === 2)) return [];
    const num = (inp) => (inp.value === "" ? null : Number(inp.value));
    return this.shellRows
      .map((r) => ({ vnum: Number(r.effect.value), rank: Number(r.rank.value), min: num(r.min), max: num(r.max) }))
      .filter((s) => s.vnum > 0);
  }

  localFilters() {
    return { category: this.category, shells: this.shellConfig(), shellAll: this.f.shellAll.checked, sp: this.spConfig() };
  }

  // Los filtros de concha y especialista, en palabras.
  localSummary() {
    const f = this.f;
    const text = (s) => s.selectedOptions[0]?.textContent || "";
    const range = ({ min, max }) => (min.value && max.value ? ` ${min.value}–${max.value}` : min.value ? ` desde ${min.value}` : max.value ? ` hasta ${max.value}` : "");
    const shells = this.shellConfig().length
      ? this.shellRows.filter((r) => r.effect.value !== "0").map((r) => text(r.effect) + (r.rank.value === "-1" ? "" : ` (${text(r.rank)})`) + range(r))
      : [];
    const parts = shells.length ? [`Conchas: ${shells.join(f.shellAll.checked ? " y " : " o ")}`] : [];
    const sp = this.spConfig();
    if (sp?.name) parts.push(`${sp.exact ? "Contenido" : "Contenido parecido a"}: ${sp.name}`);
    else if (sp?.card) parts.push(text(f.spCard));
    if (sp?.grade) parts.push(`Habilidades: ${text(f.spGrade)}, ${text(f.spCount).toLowerCase()}`);
    if (sp) parts.push(...this.spRows.filter((r) => r.stat.value !== "0" && (r.min.value || r.max.value)).map((r) => text(r.stat) + range(r)));
    return parts.join(" · ");
  }

  // Todo lo elegido ahora en «Búsquedas» y «Filtros», para guardarlo en un aviso.
  currentSearch() {
    return {
      label: this.searchLabel(),
      summary: this.localSummary(),
      serverName: this.f.server.selectedOptions[0]?.textContent || "",
      form: this.formValues(),
      loaded: this.narrowed(),
      inside: this.insidePasses(),
      rares: this.f.rare.disabled ? [0] : this.f.rare.values,
      filters: this.localFilters(),
    };
  }

  formValues() {
    const values = ["server", "category", "sub", "level", "rare", "upgrade", "name"].map((k) => [k, this.f[k].value]);
    return { ...Object.fromEntries(values), exact: !!this.exact };
  }

  clearLocal() {
    const f = this.f;
    f.order.value = "0";
    f.shellAll.checked = true;
    this.clearSp();
    for (const r of this.shellRows) {
      r.effect.value = "0";
      r.rank.value = "-1";
      r.min.value = "";
      r.max.value = "";
      this.shellRowChanged(r, false);
    }
    this.applyLocal();
  }

  serverKey() {
    const f = this.f;
    return [f.server.value, f.category.value, f.sub.value, f.level.value, f.rare.value, f.upgrade.value, f.name.value.trim(), ...(this.exact ? ["exacto"] : [])].join("|");
  }

  markStale() {
    const stale = this.loadedKey != null && this.loadedKey !== this.serverKey();
    this.f.stale.classList.toggle("hidden", !stale);
    this.saveState();
  }

  // Petición al bazar: los filtros que entiende el juego, incluido el nombre (el orden se hace en la página).
  body(index) {
    const f = this.f;
    const text = f.name.value.trim();
    const vnums = this.exactVnums() || looseVnums(text);
    const name = vnums ? "" : text;
    return {
      ...(name ? { name } : {}),
      server: Number(f.server.value),
      filters: {
        index,
        category: this.category,
        sub_category: f.sub.disabled ? 0 : Number(f.sub.value) || 0,
        level: f.level.disabled ? 0 : Number(f.level.value) || 0,
        rare: 0, // la API solo admite una: search() repite la petición con cada rareza elegida
        upgrade: f.upgrade.disabled ? 0 : Number(f.upgrade.value) || 0,
        order: 0,
        vnum: vnums || [],
      },
      lang: LANG,
    };
  }

  // Peticiones de más para encontrar lo buscado también dentro de perlas y portatarjetas: el bazar solo busca por el nombre
  // de estos. Solo en sus categorías, porque hay que descargarlos y mirarlos uno a uno.
  insidePasses() {
    const holders = HOLDER_CATEGORIES[this.category]?.[1];
    const text = this.f.name.value.trim();
    if (!holders || !text || (!this.exact && norm(text).length < MIN_INSIDE)) return [];
    // «Perla» o «portatarjetas» ya los encuentra todos por su nombre.
    if (holders.some((v) => nameMatches(itemInfo(v).n, text, this.exact))) return [];
    const { filters } = this.body(0);
    const rares = this.f.rare.disabled ? [0] : this.f.rare.values;
    return insideSubs(this.category, text, this.exact, filters.sub_category)
      .flatMap((sub) => rares.map((rare) => ({ text, exact: !!this.exact, filters: { ...filters, sub_category: sub, rare, vnum: [] } })));
  }

  setStatus(text) {
    if (this.f) this.f.statusLine.textContent = text;
    this.onStatus(text);
  }

  setBusy(on) {
    this.busy = on;
    const f = this.f;
    f.search.disabled = on;
    f.stop.classList.toggle("hidden", !on);
    for (const s of [f.server, f.category, f.name]) s.disabled = on;
    f.saved.disabled = on || !this.saved?.size;
    if (on) for (const s of [f.sub, f.level, f.rare, f.upgrade]) s.dataset.wasDisabled = s.disabled ? "1" : "";
    for (const s of [f.sub, f.level, f.rare, f.upgrade]) s.disabled = on ? true : s.dataset.wasDisabled === "1";
  }

  async fetchPage(index, rare, body = this.loaded) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await apiSearch({ ...body, filters: { ...body.filters, index, rare } });
      } catch (e) {
        if (attempt >= RETRIES || this.cancel) throw e;
        const wait = 10 * (attempt + 1); // 10 s y luego 20 s
        this.setStatus(`NosBazar no ha respondido a la página ${index + 1} (suele ser por muchas peticiones seguidas). Reintento en ${wait} s…`);
        await sleep(wait * 1000);
      }
    }
  }

  // Qué más probar si de un objeto elegido en la lista no hay anuncios: sin la categoría (puede no ser la suya)
  // y, si tampoco, los objetos emparentados.
  fallbacks() {
    if (!this.exactVnums()) return [];
    const f = this.f;
    const { shells, sp } = this.localFilters();
    // Con otros filtros puestos se respeta la categoría: el vacío puede ser justo lo que se ha pedido.
    const free = [f.sub, f.level, f.rare, f.upgrade].every((s) => s.disabled || !s.value || s.value === "0") && !shells.length && !sp;
    const dropCategory = free && this.category !== 0;
    const base = dropCategory ? { ...this.loaded.filters, category: 0, sub_category: 0 } : this.loaded.filters;
    const similar = similarVnums(f.name.value.trim());
    return [
      ...(dropCategory ? [{ filters: base, dropCategory }] : []),
      ...(similar.length ? [{ filters: { ...base, vnum: similar }, dropCategory, similar: true }] : []),
    ];
  }

  // Descarga todas las páginas posibles con los filtros del bazar.
  async search() {
    if (this.busy) return;
    this.cancel = false;
    const sub = this.contentSub(); // con el contenido elegido no hace falta bajarse los demás tipos
    if (sub) this.f.sub.value = String(sub);
    this.loaded = this.body(0);
    const repeated = this.loadedKey === this.serverKey(); // la misma búsqueda otra vez: se quiere actualizada
    this.loadedKey = this.serverKey();
    const inside = this.insidePasses();
    const rares = this.f.rare.disabled ? [0] : this.f.rare.values;
    this.f.stale.classList.add("hidden");
    this.all = [];
    this.page = 0;
    this.refreshShellBox();
    const label = this.searchLabel();
    const fallbacks = this.fallbacks(); // antes de bloquear los filtros, que es como se sabe cuáles están puestos
    this.setBusy(true);
    this.applyLocal();
    const started = Date.now();
    let pages = 0;
    let pageSize = 0;
    let end = "Ya no hay más anuncios.";
    let failed = "";
    const meta = {
      key: this.loadedKey, date: started, label, loaded: this.loaded,
      serverName: this.f.server.selectedOptions[0]?.textContent || "",
      form: this.formValues(),
    };
    const download = async () => {
      // Una pasada completa por cada rareza elegida (o una sola si son todas).
      for (const [n, rare] of rares.entries()) {
        const step = rares.length > 1 ? ` de la selección ${n + 1} de ${rares.length}` : "";
        for (let index = 0; index < MAX_PAGES && !this.cancel; index++) {
          this.setStatus(`Descargando la página ${index + 1}${step}… (${pages} páginas · ${fmt.format(this.all.length)} anuncios)`);
          const { items } = await this.fetchPage(index, rare);
          pages++;
          if (items.length) {
            await loadItems(vnumsOf(items));
            this.all.push(...items);
            this.applyLocal(true);
          }
          pageSize = Math.max(pageSize, items.length);
          if (!items.length || items.length < pageSize) break;
          if (index === MAX_PAGES - 1) end = `He parado en el tope de ${MAX_PAGES} páginas; afina la búsqueda para verlo todo.`;
        }
        if (this.cancel) { end = "Descarga detenida."; break; }
      }
    };
    // Perlas y portatarjetas con lo buscado dentro. Los que ya han salido por su nombre no se repiten.
    const lookInside = async () => {
      const already = new Set(this.all.map((it) => it.item_vnum));
      for (const pass of inside) {
        const label = HOLDER_CATEGORIES[pass.filters.category][0];
        const keep = (items) => this.all.push(...items.filter((it) => !already.has(it.item_vnum) && nameMatches(contentName(it), pass.text, pass.exact)));
        const cacheKey = JSON.stringify([API, this.loaded.server, pass.filters]);
        const cached = this.insideCache.get(cacheKey);
        if (cached && !repeated && Date.now() - cached.time < INSIDE_FRESH_MS) {
          keep(cached.items);
          this.applyLocal(true);
          continue;
        }
        const seen = [];
        let size = 0;
        for (let index = 0; index < MAX_PAGES && !this.cancel; index++) {
          this.setStatus(`Mirando dentro de ${label}, página ${index + 1}… (${fmt.format(this.all.length)} anuncios encontrados)`);
          const { items } = await this.fetchPage(index, pass.filters.rare, { server: original.server, lang: original.lang, filters: pass.filters });
          pages++;
          await loadItems(vnumsOf(items));
          seen.push(...items);
          keep(items);
          if (items.length) this.applyLocal(true);
          size = Math.max(size, items.length);
          if (!items.length || items.length < size) break;
          if (index === MAX_PAGES - 1) end = `He mirado las ${MAX_PAGES} primeras páginas de ${label}; puede haber más.`;
        }
        if (this.cancel) return;
        this.insideCache.set(cacheKey, { time: Date.now(), items: seen });
      }
    };
    const wanted = this.f.name.value.trim();
    const original = this.loaded;
    let used = null;
    try {
      await download();
      if (!this.cancel) await lookInside();
      for (const next of fallbacks) {
        if (this.all.length || this.cancel) break;
        this.loaded = { ...original, filters: next.filters };
        used = next;
        await download();
      }
      if (this.cancel) end = "Descarga detenida.";
      else if (!this.all.length && this.exact) end = `No hay ningún «${wanted}» a la venta con esta búsqueda.`;
      else if (used?.similar) end = `De «${wanted}» no hay ninguno a la venta: te enseño los parecidos.`;
      else if (used) end = "No es de la categoría elegida, así que la he cambiado a «Todas».";
    } catch (e) {
      failed = String(e.message || e);
      end = `${failed} Me quedo con lo descargado hasta ahora.`;
    } finally {
      const secs = Math.round((Date.now() - started) / 1000);
      this.setBusy(false);
      if (!this.all.length) used = null;
      if (!used) this.loaded = original;
      else {
        if (used.dropCategory) {
          this.f.category.value = "0";
          this.categoryChanged();
        }
        if (used.similar) this.f.nameNote.textContent = "De este objeto no hay anuncios: se muestran los parecidos.";
        this.loadedKey = this.serverKey();
        Object.assign(meta, { key: this.loadedKey, label: this.searchLabel(), loaded: this.loaded, form: this.formValues() });
      }
      this.setStatus(`${fmt.format(this.all.length)} anuncios descargados en ${pages} ${pages === 1 ? "página" : "páginas"} (${secs} s). ${end}`);
      this.applyLocal(true);
    }
    if (this.cancel) return;
    if (failed) {
      // Sin nada que enseñar, se recurre a la última copia de esta misma búsqueda.
      if (!this.all.length && this.saved?.has(meta.key)) await this.openSaved(meta.key, `${failed} `);
    } else if (this.all.length) {
      try { await writeSaved({ ...meta, count: this.all.length }, this.all); } catch (e) { console.warn("No he podido guardar la búsqueda:", e); }
      this.refreshSaved();
    }
  }

  // Nombre, conchas y orden sobre lo descargado, sin nuevas peticiones.
  applyLocal(keepPage = false) {
    const f = this.f;
    this.refreshSpCards();
    // Con otra categoría recién elegida no se tocan los resultados que hay: los filtros son para la próxima búsqueda.
    const filters = this.category === this.loadedCategory ? this.localFilters() : null;
    const order = Number(f.order.value);
    const sorter = SORTERS[order] || SORTERS[0];
    const byItem = (a, b) => byName.compare(itemInfo(a.item_vnum).n, itemInfo(b.item_vnum).n);
    this.view = this.all
      .filter((it) => !filters || matchesLocal(it, filters))
      // Primero por nombre de objeto y, dentro de cada nombre, por el orden elegido. Por tiempo es al revés.
      .sort(TIME_ORDERS.has(order) ? (a, b) => sorter(a, b) || byItem(a, b) : (a, b) => byItem(a, b) || sorter(a, b));
    // Dónde empieza cada objeto y cuántos anuncios tiene (por tiempo van mezclados y no hay grupos).
    this.groups = new Map();
    if (!TIME_ORDERS.has(order)) {
      this.view.forEach((it, start) => {
        const { n, i } = itemInfo(it.item_vnum);
        const group = this.groups.get(n);
        if (group) group.count++;
        else this.groups.set(n, { n, i, start, count: 1 });
      });
    }
    const pages = Math.max(1, Math.ceil(this.view.length / ROWS_PER_PAGE));
    if (!keepPage) this.page = 0;
    this.page = Math.min(this.page, pages - 1);
    f.count.textContent = this.all.length
      ? `${fmt.format(this.view.length)} de ${fmt.format(this.all.length)} anuncios cumplen los filtros`
      : "";
    this.renderTable();
    this.saveState();
  }

  goPage(p) {
    const pages = Math.ceil(this.view.length / ROWS_PER_PAGE);
    if (p < 0 || p >= pages) return;
    this.page = p;
    this.renderTable();
    this.saveState();
    this.f.table.scrollTop = 0;
  }

  // Va al primer anuncio de un objeto, esté en la página que esté.
  goGroup({ n, start }) {
    this.goPage(Math.floor(start / ROWS_PER_PAGE));
    const { table } = this.f;
    const title = [...table.querySelectorAll(".bz-section")].find((s) => s.dataset.name === n);
    if (!title) return;
    const head = table.querySelector(".bz-head")?.offsetHeight || 0; // la cabecera se queda fija arriba
    table.scrollTop += title.getBoundingClientRect().top - table.getBoundingClientRect().top - head;
    if (table.scrollHeight <= table.clientHeight) title.scrollIntoView({ block: "start" }); // en pantallas estrechas se desplaza toda la página
  }

  renderTable() {
    const f = this.f;
    const several = this.groups.size > 1;
    const jumps = several && this.groups.size <= MAX_JUMPS ? [...this.groups.values()] : [];
    f.jumps.classList.toggle("hidden", !jumps.length);
    f.jumps.replaceChildren(...jumps.map((g) => el("button", { type: "button", class: "ghost bz-jump", title: "Ir a sus anuncios", onclick: () => this.goGroup(g) },
      iconEl(g.i), el("span", { text: `${g.n} (${fmt.format(g.count)})` }))));
    const pages = Math.ceil(this.view.length / ROWS_PER_PAGE);
    f.pager.classList.toggle("hidden", pages <= 1);
    f.pageLabel.textContent = `Página ${this.page + 1} de ${Math.max(1, pages)}`;
    f.prev.disabled = this.page <= 0;
    f.next.disabled = this.page >= pages - 1;
    if (!this.view.length) {
      const text = this.busy ? "Descargando…" : this.all.length ? "Ningún anuncio cumple los filtros." : "Sin resultados.";
      f.table.replaceChildren(el("div", { class: "bz-empty muted", text }));
      return;
    }
    const head = el("div", { class: "bz-row bz-head" },
      el("span", { text: "Objeto" }), el("span", { text: "Cantidad" }), el("span", { text: "Precio/u" }),
      el("span", { text: "Tiempo" }), el("span", { text: "Vendedor" }));
    const slice = this.view.slice(this.page * ROWS_PER_PAGE, (this.page + 1) * ROWS_PER_PAGE);
    let last = null;
    f.table.replaceChildren(head, ...slice.flatMap((it) => {
      const row = this.renderRow(it);
      const group = several ? this.groups.get(itemInfo(it.item_vnum).n) : null;
      if (!group || group === last) return [row];
      last = group;
      return [el("div", { class: "bz-section", "data-name": group.n, text: `${group.n} · ${fmt.format(group.count)} ${group.count === 1 ? "anuncio" : "anuncios"}` }), row];
    }));
  }

  renderRow(it) {
    const info = itemInfo(it.item_vnum);
    const d = it.data || {};
    const tags = [];
    if (typeof d.rare === "number" && (d.rare !== 0 || "shells" in d)) {
      tags.push(el("span", { class: "bz-tag", style: `color:${RARE_COLORS[d.rare] || "#ddd"}`, text: [`R${d.rare}`, RARE_NAMES[d.rare]].filter(Boolean).join(" ") }));
    }
    if (typeof d.upgrade === "number" && d.upgrade > 0) tags.push(el("span", { class: "bz-tag", text: `+${d.upgrade}` }));
    if (typeof d.required_level === "number" && d.required_level > 0) tags.push(el("span", { class: "bz-tag muted", text: `Nv ${d.required_level}` }));
    if (isHolder(d) && d.upgrade_level > 0) tags.push(el("span", { class: "bz-tag", text: `+${d.upgrade_level}` }));
    if (it.is_package) tags.push(el("span", { class: "bz-tag muted", text: "Lote" }));

    const shells = Array.isArray(d.shells) && d.shells.length
      ? el("div", { class: "bz-shell-lines" }, d.shells.map((s) =>
        el("div", { style: `color:${GRADE_COLORS[gradeIndex(s.grade)] || "#fff"}`, text: shellText(s) })))
      : null;

    const holder = isHolder(d) ? el("div", { class: "bz-shell-lines" }, holderLines(it)) : null;

    // Un portatarjetas lleno enseña la imagen de la especialista que guarda.
    const inside = itemInfo(containedVnum(it)).i;
    // Al pulsar el icono o el nombre se abre su ficha: la de lo que lleva dentro, si es un portatarjetas o una perla de montura.
    const open = (children, cls) => (this.onOpenItem ? el("button", { type: "button", class: `ghost bz-open ${cls}`, title: "Ver su ficha", onclick: () => this.onOpenItem(containedVnum(it) || it.item_vnum) }, children) : el("div", { class: cls }, children));
    return el("div", { class: "bz-row" },
      el("div", { class: "bz-item" }, open([iconEl(inside || info.i)], "bz-open-icon"),
        el("div", { class: "bz-item-text" },
          open([info.n], "bz-name"),
          tags.length ? el("div", { class: "bz-tags" }, tags) : null,
          shells, holder)),
      el("span", { "data-label": "Cantidad", text: fmt.format(it.amount) }),
      el("span", { "data-label": "Precio/u", class: "bz-price", text: fmt.format(it.bazar_price) }),
      el("span", { "data-label": "Tiempo", text: timeLeft(it.minutes_left) }),
      el("span", { "data-label": "Vendedor", text: it.owner_name }));
  }
}
