// Icono de descarga: aparece cuando hay una versión nueva publicada y, al pulsarlo, actualiza el programa.
// Quien busca, descarga y sustituye el .exe es el propio programa (exe/Actualizador.cs); aquí solo se enseña y se pide.
import { el, sleep } from "./bazar.js";

const POLL_MS = 60000;
const URL_STATUS = "actualizacion";
const NOTES_KEY = "gv.bazar.updated"; // para contar las novedades tras recargar

export class Updates {
  constructor(view, root) {
    this.view = view;
    this.label = el("span");
    this.button = el("button", { type: "button", class: "up-button hidden", onclick: () => this.update() }, el("span", { class: "up-icon", text: "⬇", "aria-hidden": "true" }), this.label);
    root.append(this.button);
    this.poll();
    this.timer = setInterval(() => this.poll(), POLL_MS);
  }

  // null si la app no se ha abierto con el .exe (o se está reiniciando).
  async status() {
    try {
      const r = await fetch(URL_STATUS, { cache: "no-store", signal: AbortSignal.timeout(5000) });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  }

  async poll() {
    if (this.working) return;
    const s = await this.status();
    if (!s || this.working) return;
    document.querySelector(".brand")?.setAttribute("title", `Versión ${s.current}`);
    this.sayUpdated(s.current);
    this.info = s;
    this.button.classList.toggle("hidden", !s.available);
    if (s.available) this.show("Actualizar", `Hay una versión nueva (${s.available}).${s.notes ? ` ${s.notes}` : ""} Pulsa para instalarla: se conservan tus avisos, filtros y búsquedas.`);
  }

  show(text, title = text) {
    this.label.textContent = text;
    this.button.title = title;
  }

  // Tras actualizarse, dice una vez qué hay de nuevo.
  sayUpdated(current) {
    let done = null;
    try { done = JSON.parse(localStorage.getItem(NOTES_KEY)); } catch { /* nada que contar */ }
    if (!done) return;
    localStorage.removeItem(NOTES_KEY);
    if (done.version === current) this.view.setStatus(`App actualizada a la versión ${current}.${done.notes ? ` ${done.notes}` : ""}`);
  }

  async update() {
    if (this.working || !this.info?.available) return;
    this.working = true;
    this.button.disabled = true;
    try {
      while (this.view.busy) {
        this.show("Al acabar la búsqueda…");
        await sleep(1000);
      }
      this.show("Descargando…");
      const r = await fetch(URL_STATUS, { method: "POST", headers: { "X-Bazar-Actualizar": "1" } });
      if (r.status !== 204) throw new Error("No he podido empezar la actualización.");
      const { current, available, notes } = this.info;
      for (let lost = 0; ;) {
        await sleep(700);
        const s = await this.status();
        // Sin respuesta: el programa se está cambiando por el nuevo.
        if (!s) {
          this.show("Reiniciando…");
          if (++lost > 60) throw new Error("La app no ha vuelto a responder. Ciérrala y ábrela de nuevo.");
          continue;
        }
        if (s.current !== current) {
          localStorage.setItem(NOTES_KEY, JSON.stringify({ version: available, notes }));
          this.view.saveState();
          location.reload();
          return;
        }
        if (s.state === "error") throw new Error(s.error);
        this.show(s.state === "restarting" ? "Reiniciando…" : `Descargando ${s.progress} %`);
      }
    } catch (e) {
      this.show("Reintentar", e.message);
      this.view.setStatus(e.message);
    }
    this.working = false;
    this.button.disabled = false;
  }
}
