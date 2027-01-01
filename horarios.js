// Horarios: cuándo es lo próximo de cada actividad del juego y alertas para las horas que se marquen.
// Las horas son las de nosapki.com (periodic_games), en hora del juego, y son las mismas en todos los servidores. Las de Amarok, las del foro oficial (Event Times).
import { el, fillSelect } from "./bazar.js";
import { SOUNDS, playSound, soundOf } from "./avisos.js";

const SAVED = "gv.horarios";
const GAME_ZONE = "Europe/Madrid";       // la hora del juego es la peninsular, también en verano
const MINUTE = 60000;
const DAY = 1440 * MINUTE;
const AHEAD = 7;                         // días que se miran por delante: Caligor solo es en fin de semana
const LATE = 5 * MINUTE;                 // si el ordenador estaba dormido, lo más atrasada que puede llegar una alerta
const MAX_MINUTES = 1440;
const GENERAL = "general";               // el sonido general de los avisos del bazar
const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

// Cada «every» minutos desde «first» hasta acabar el día, en esos canales.
const each = (first, every, channels) => Array.from({ length: Math.ceil((1440 - first) / every) }, (_, i) => [first + i * every, channels]);
const at = (channels, ...times) => times.map(([h, m = 0]) => [h * 60 + m, channels]);
const ALL = [1, 2, 3, 4, 5, 6, 7];

// times: [minuto del día, canales]. event: las horas cuando hay evento. length: los minutos que se puede entrar. special: a los cuántos minutos de abrir es la hora especial.
// inside: hasta cuándo se puede seguir dentro tras cerrar la entrada. specialName: cómo se llama esa hora especial, si tiene nombre.
// days: qué días es (0, domingo); si falta, todos.
// Van por el orden en que se ven; row: en qué fila de la página.
export const ACTIVITIES = [
  { id: "instantanea", row: 1, name: "Batalla Instantánea", times: each(0, 120, [1, 2, 3]), event: each(0, 60, [1, 2]) },
  { id: "arcoiris", row: 1, name: "Batalla Arcoíris", times: each(60, 120, ALL) },
  { id: "asgobas", row: 1, name: "Batalla Instantánea de Asgobas", times: at([1, 2, 3], [11, 30], [17, 30], [21, 30], [23, 30]),
    event: at([4, 5, 6], [11, 30], [12, 30], [16, 30], [17, 30], [20, 30], [21, 30], [22, 30], [23, 30]) },
  { id: "ardilla", row: 2, name: "Defensa del rey ardilla", times: each(15, 180, [1, 2]) },
  { id: "meteorito", row: 2, name: "Esquivar meteorito", times: each(135, 180, [1, 2]) },
  { id: "ovejas", row: 2, name: "Granja de ovejas", times: each(75, 180, [1, 2]) },
  { id: "caligor", row: 3, name: "Caligor", times: at([51], [17], [20]), days: [6, 0] },
  { id: "amarok", row: 3, name: "Amarok Dientegélido", length: 60, times: at([51], [12, 30], [18, 30], [20, 30], [22, 30]), days: [1, 2, 3, 4, 5] },
  { id: "muerte", row: 4, name: "Reino de la Muerte", length: 60, special: 60, inside: 120, specialName: "Cierre", note: "Tras el cierre puedes seguir dentro, pero no volver a entrar si sales.",
    times: [...at([7], [0]), ...at([1], [3], [6]), ...at([2], [9]), ...at([3], [12]), ...at([2, 3, 6], [15]), ...at([4, 5, 7], [18]), ...at([4, 5, 6], [21])] },
  { id: "vivos", row: 4, name: "Reino de los Vivos", length: 120, special: 60, times: each(0, 120, ALL) },
];

// ---------------------------------------------------------------- horas
const WALL = new Intl.DateTimeFormat("en-US", { timeZone: GAME_ZONE, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });

// Lo que marca el reloj del juego en ese instante, escrito como si fuera UTC para poder hacer cuentas.
export function gameClock(time) {
  const p = Object.fromEntries(WALL.formatToParts(time).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

// El instante real en que el reloj del juego marca eso. La segunda vuelta es por los cambios de hora.
export function fromGameClock(clock) {
  let time = clock;
  for (let i = 0; i < 2; i++) time = clock - (gameClock(time) - time);
  return time;
}

const gameDay = (time) => Math.floor(gameClock(time) / DAY) * DAY;
export const hourText = (minute) => `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, "0")}`;

// Las horas que valen ahora para una actividad.
export const timesOf = (activity, event) => (event && activity.event) || activity.times;

// Lo que se puede marcar de una actividad: [{ key, part, minute, channels }]. part: «start» al empezar y «special» la hora especial.
export function slotsOf(activity, event) {
  const list = (part, plus) => timesOf(activity, event).map(([minute, channels]) => ({ key: `${part}|${minute + plus}`, part, minute: minute + plus, channels }));
  return [...list("start", 0), ...(activity.special ? list("special", activity.special) : [])];
}

// Todo lo que pasa desde ayer (puede seguir abierto) hasta dentro de una semana, por orden.
export function momentsOf(activity, event, now) {
  const today = gameDay(now);
  const out = [];
  for (let d = -1; d <= AHEAD; d++) {
    const day = today + d * DAY;
    if (activity.days && !activity.days.includes(new Date(day).getUTCDay())) continue;
    for (const slot of slotsOf(activity, event)) out.push({ ...slot, day, at: fromGameClock(day + slot.minute * MINUTE) });
  }
  return out.sort((a, b) => a.at - b.at);
}

// «canal 7», «canales 1 a 3», «canales 2, 3 y 6».
export function channelsText(list) {
  if (list.length === 1) return `canal ${list[0]}`;
  const row = list.length > 2 && list.every((c, i) => !i || c === list[i - 1] + 1);
  return `canales ${row ? `${list[0]} a ${list.at(-1)}` : `${list.slice(0, -1).join(", ")} y ${list.at(-1)}`}`;
}

// «sábado y domingo», «de lunes a viernes».
export const daysText = (days) => (days.length > 2 ? `de ${DAY_NAMES[days[0]]} a ${DAY_NAMES[days.at(-1)]}` : days.map((d) => DAY_NAMES[d]).join(" y "));

// Lo que falta: «0:04:10», o en días y horas si es mucho.
export function leftText(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s >= 86400) return `${Math.floor(s / 86400)} d ${Math.floor(s % 86400 / 3600)} h`;
  return `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- alertas
const specialName = (activity) => activity.specialName || "Hora especial";
const newAlert = () => ({ minutes: 10, sound: GENERAL, normal: [], event: [] });

// Lo guardado puede estar a medias o ser de otra versión: solo se queda lo que existe.
export function cleanState(saved) {
  const st = { event: !!saved?.event, alerts: {} };
  for (const activity of ACTIVITIES) {
    const old = saved?.alerts?.[activity.id];
    const keep = (list, event) => slotsOf(activity, event).map(({ key }) => key).filter((key) => Array.isArray(list) && list.includes(key));
    const alert = st.alerts[activity.id] = newAlert();
    if (!old) continue;
    if (Number.isInteger(old.minutes) && old.minutes >= 0 && old.minutes <= MAX_MINUTES) alert.minutes = old.minutes;
    if (SOUNDS.some(([id]) => id === old.sound)) alert.sound = old.sound;
    alert.normal = keep(old.normal, false);
    if (activity.event) alert.event = keep(old.event, true);
  }
  return st;
}

// Las horas marcadas que valen ahora: con evento, las actividades que cambian de horario tienen las suyas.
export const picksOf = (st, activity) => st.alerts[activity.id][st.event && activity.event ? "event" : "normal"];

// Las alertas que tocaba dar después de «from» y hasta «to». moments(actividad, ahora): para reutilizar las cuentas ya hechas.
export function dueAlerts(st, from, to, moments = (activity, now) => momentsOf(activity, st.event, now)) {
  return ACTIVITIES.flatMap((activity) => {
    const picks = picksOf(st, activity);
    if (!picks.length) return [];
    const before = st.alerts[activity.id].minutes * MINUTE;
    return moments(activity, to).filter((m) => picks.includes(m.key) && m.at - before > from && m.at - before <= to).map((m) => ({ activity, moment: m }));
  });
}

export class Schedule {
  // alerts: los avisos del bazar. De ellos salen el sonido general, las notificaciones y cuál de las ventanas abiertas es la que avisa.
  constructor(button, page, pages, alerts) {
    this.page = page;
    this.alerts = alerts;
    this.cache = new Map();
    this.last = Date.now();
    this.read();
    this.build();
    button.addEventListener("click", () => pages.go("horarios"));
    pages.add("horarios", { box: page, open: () => { this.render(); return true; }, close: () => this.cards.forEach((c) => c.dialog.close()) });
    pages.link(button, ["horarios"]);
    addEventListener("storage", (e) => { if (e.key === SAVED) { this.read(); this.sync(); } }); // se ha cambiado en otra ventana
    setInterval(() => this.tick(), 1000);
  }

  get shown() { return !this.page.classList.contains("hidden"); }

  read() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVED)); } catch { /* estropeado: se empieza de cero */ }
    this.st = cleanState(saved);
  }

  save() { localStorage.setItem(SAVED, JSON.stringify(this.st)); }

  tick() {
    const now = Date.now();
    const from = Math.max(this.last, now - LATE);
    this.last = now;
    if (this.alerts.leader && now > from) this.notify(dueAlerts(this.st, from, now, (activity, time) => this.moments(activity, time)), now);
    if (this.shown) this.render();
  }

  // Lo que coincide a la misma hora va en una sola notificación, con el sonido de lo primero.
  notify(due, now) {
    if (!due.length) return;
    const text = ({ activity, moment }) => {
      const left = Math.round((moment.at - now) / MINUTE);
      return `${moment.part === "special" ? specialName(activity) : "Empieza"} a las ${hourText(moment.minute)}${left > 0 ? `, en ${left} min` : ""} (${channelsText(moment.channels)})`;
    };
    this.play(due[0].activity);
    this.alerts.system(due.length === 1 ? `⏰ ${due[0].activity.name}` : `⏰ ${due.length} actividades`,
      due.length === 1 ? `${text(due[0])}.` : due.map((d) => `${d.activity.name}: ${text(d)}`).join("\n"), () => { location.hash = "#/horarios"; });
  }

  play(activity) {
    const { sound } = this.st.alerts[activity.id];
    const general = soundOf(this.alerts.settings, null);
    return playSound(sound === GENERAL ? general : { ...general, sound }).catch((e) => console.warn("No puedo reproducir el sonido:", e));
  }

  // Las cuentas de una actividad solo cambian al cambiar de día o de horario.
  moments(activity, now) {
    const key = `${gameDay(now)}|${this.st.event && !!activity.event}`;
    const saved = this.cache.get(activity.id);
    if (saved?.key === key) return saved.list;
    const list = momentsOf(activity, this.st.event, now);
    this.cache.set(activity.id, { key, list });
    return list;
  }

  // ---- interfaz
  build() {
    this.clock = el("b");
    this.eventBox = el("input", { type: "checkbox", onchange: () => { this.st.event = this.eventBox.checked; this.save(); this.sync(); } });
    this.cards = ACTIVITIES.map((activity) => this.buildCard(activity));
    const rows = [...new Set(ACTIVITIES.map((a) => a.row))].map((row) => el("div", { class: "hr-row" }, this.cards.filter((c) => c.activity.row === row).map((c) => c.box)));
    this.note = el("div", { class: "muted small" });
    this.page.append(
      el("div", { class: "av-head" }, el("b", { text: "⏰ Horarios" }), el("span", { class: "spacer" }), el("span", { class: "small muted", text: "Hora del juego" }), this.clock),
      el("label", { class: "op-check", title: "Cambia las horas de Batalla Instantánea y Batalla Instantánea de Asgobas" }, this.eventBox, el("b", { text: "Hay evento" }),
        el("span", { class: "muted small", text: "Márcalo cuando el juego tenga evento de Batalla Instantánea: esas dos cambian de horas y tienen sus propias alertas." })),
      this.note, ...rows);
    this.sync();
  }

  buildCard(activity) {
    const alert = () => this.st.alerts[activity.id];
    const card = { activity, lines: el("div", { class: "hr-lines" }), summary: el("div", { class: "small muted" }), state: el("div", { class: "small muted" }), chips: el("div", { class: "hr-chips-box" }) };
    card.minutes = el("input", { type: "number", min: "0", max: String(MAX_MINUTES), step: "1", "aria-label": `${activity.name}: minutos de antelación`, oninput: () => {
      alert().minutes = Math.min(MAX_MINUTES, Math.max(0, Math.trunc(Number(card.minutes.value)) || 0));
      this.save();
      this.render();
    } });
    card.minutes.addEventListener("change", () => { card.minutes.value = String(alert().minutes); });
    card.sound = el("select", { "aria-label": `${activity.name}: sonido`, onchange: () => { alert().sound = card.sound.value; this.save(); this.play(activity); } });
    card.dialog = el("dialog", { class: "bz-dialog hr-dialog card", "aria-label": `Alertas de ${activity.name}` },
      el("div", { class: "av-head" }, el("b", { text: `🔔 ${activity.name}` }), el("span", { class: "spacer" }), el("button", { type: "button", text: "Cerrar", onclick: () => card.dialog.close() })),
      el("div", { class: "muted small", text: "Marca las horas a las que quieres que te avise. Se guarda solo." }),
      card.chips,
      el("div", { class: "row small" }, el("label", { class: "row" }, "Avisar", card.minutes, "minutos antes")),
      el("div", { class: "row small" }, el("label", { class: "row" }, "Sonido", card.sound), el("button", { type: "button", text: "Probar", onclick: () => this.play(activity) })),
      card.state);
    card.toggle = el("button", { type: "button", "aria-haspopup": "dialog", text: "🔔 Alertas", onclick: () => card.dialog.showModal() });
    card.box = el("section", { class: "op-pane" }, el("div", { class: "op-title", text: activity.name }),
      el("div", { class: "op-body" }, activity.days ? el("div", { class: "small muted", text: `Solo ${daysText(activity.days)}` }) : null, activity.note ? el("div", { class: "small muted", text: activity.note }) : null, card.lines, el("div", { class: "row" }, card.toggle, card.summary)), card.dialog);
    return card;
  }

  // Pone los controles como está guardado; las horas que se pueden marcar dependen del evento.
  sync() {
    this.eventBox.checked = this.st.event;
    for (const card of this.cards) {
      const { activity } = card;
      const alert = this.st.alerts[activity.id];
      card.minutes.value = String(alert.minutes);
      fillSelect(card.sound, [[GENERAL, "El general de los avisos"], ...SOUNDS.map(([id, text]) => [id, text.replace(" (por defecto)", "")])], alert.sound);
      const slots = slotsOf(activity, this.st.event);
      card.chips.replaceChildren(...[["start", activity.length ? "Al abrir" : "Horas"], ["special", specialName(activity)]].flatMap(([part, title]) => {
        const own = slots.filter((s) => s.part === part);
        return own.length ? [this.chipGroup(card, own, `${title}${activity.days ? ` (${daysText(activity.days)})` : ""}`)] : [];
      }));
    }
    this.render();
  }

  chipGroup(card, slots, title) {
    const { activity } = card;
    const buttons = slots.map(({ key, minute, channels }) => [key, el("button", { type: "button", class: "hr-chip", title: `Avisar a esta hora, ${channelsText(channels)}`, onclick: () => pick([key], !picksOf(this.st, activity).includes(key)) },
      el("b", { text: hourText(minute) }), el("span", { class: "muted small", text: channelsText(channels) }))]);
    const mark = () => {
      const picks = picksOf(this.st, activity);
      for (const [key, button] of buttons) {
        button.classList.toggle("on", picks.includes(key));
        button.setAttribute("aria-pressed", String(picks.includes(key)));
      }
    };
    const pick = (keys, on) => {
      const picks = new Set(picksOf(this.st, activity));
      for (const key of keys) if (on) picks.add(key); else picks.delete(key);
      this.st.alerts[activity.id][this.st.event && activity.event ? "event" : "normal"] = [...picks];
      this.save();
      mark();
      this.render();
      if (on && !this.alerts.desktop && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
    };
    mark();
    const all = slots.map(({ key }) => key);
    return el("div", { class: "hr-group" },
      el("div", { class: "row small" }, el("b", { text: title }), el("span", { class: "spacer" }),
        el("button", { type: "button", text: "Todas", onclick: () => pick(all, true) }), el("button", { type: "button", text: "Ninguna", onclick: () => pick(all, false) })),
      el("div", { class: "hr-chips", role: "group", "aria-label": `${activity.name}: ${title}` }, buttons.map(([, button]) => button)));
  }

  render() {
    const now = Date.now();
    const clock = gameClock(now);
    const today = Math.floor(clock / DAY) * DAY;
    this.clock.textContent = new Date(clock).toISOString().slice(11, 19);
    const when = ({ day, minute, at: time }) => {
      const days = Math.round((day - today) / DAY);
      const local = new Date(time);
      const own = local.getHours() * 60 + local.getMinutes();
      return `${days === 0 ? "" : days === 1 ? "mañana " : `${DAY_NAMES[new Date(day).getUTCDay()]} `}${hourText(minute)}${own === minute ? "" : ` (${hourText(own)} en tu hora)`}`;
    };
    const line = (label, text, left, channels, cls = "") => el("div", { class: `hr-line ${cls}` },
      el("span", { class: "muted small", text: label }), el("b", { text }), el("span", { class: "hr-left", text: left }), el("span", { class: "muted small", text: channelsText(channels) }));
    for (const card of this.cards) {
      const { activity } = card;
      const list = this.moments(activity, now);
      const open = activity.length && list.find((m) => m.part === "start" && m.at <= now && now < m.at + activity.length * MINUTE);
      const inside = activity.inside && !open && list.find((m) => m.part === "start" && m.at <= now && now < m.at + activity.inside * MINUTE);
      const next = (part) => list.find((m) => m.part === part && m.at > now);
      const [start, special] = [next("start"), activity.special ? next("special") : null];
      card.lines.replaceChildren(
        ...(open ? [line("Abierto", `hasta las ${hourText((open.minute + activity.length) % 1440)}`, `quedan ${leftText(open.at + activity.length * MINUTE - now)}`, open.channels, "on")] : []),
        ...(activity.length && !open ? [line("Cerrado", `abre ${when(start)}`, `en ${leftText(start.at - now)}`, start.channels, "off")] : [line(activity.length ? "Abre" : "Próxima", when(start), `en ${leftText(start.at - now)}`, start.channels)]),
        ...(inside ? [line("Dentro", `hasta las ${hourText((inside.minute + activity.inside) % 1440)}`, `quedan ${leftText(inside.at + activity.inside * MINUTE - now)}`, inside.channels)] : []),
        ...(special && !(open && activity.specialName) ? [line(specialName(activity), when(special), `en ${leftText(special.at - now)}`, special.channels)] : []));
      const picks = picksOf(this.st, activity);
      const { minutes } = this.st.alerts[activity.id];
      const ring = picks.length ? list.find((m) => picks.includes(m.key) && m.at - minutes * MINUTE > now) : null;
      card.toggle.classList.toggle("on", !!picks.length);
      card.summary.textContent = card.state.textContent = !picks.length ? "Sin alertas" : `${picks.length} ${picks.length === 1 ? "hora" : "horas"} · próxima alerta en ${leftText(ring.at - minutes * MINUTE - now)}`;
    }
    this.note.textContent = !this.alerts.leader ? "Las alertas suenan en la otra ventana de la app que tienes abierta."
      : "Pulsa «Alertas» en una actividad y marca las horas. Suenan mientras la app esté abierta, aunque la minimices.";
  }
}
