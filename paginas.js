// Páginas de la app: el bazar, los simuladores, los mapas… Cada una tiene su dirección (/hadas, /mapa-2), así que funcionan «atrás», «adelante» y recargar.
// Todas las sirve index.html: al recargar, servir.py y Mecapoluto.exe lo entregan ellos, y en la web vuelve aquí desde 404.html con ?p=.
// Las direcciones no llevan más barras para que los archivos de la app se sigan encontrando desde cualquiera.

export class Pages {
  // home: la página de inicio, la que se ve con una dirección vacía o desconocida.
  constructor(home) {
    this.list = new Map([["", { box: home }]]);
    this.links = [];
    this.current = "";
    this.scrolls = new Map(); // por dónde iba cada página, para «atrás» y «adelante»
    const asked = new URLSearchParams(location.search).get("p");
    if (asked !== null) this.replace(asked);
    else this.oldAddress();
    addEventListener("popstate", () => { if (!this.oldAddress()) this.show(true); });
    addEventListener("hashchange", () => { if (this.oldAddress()) this.show(); });
  }

  // La carpeta en la que está la app.
  get base() { return location.pathname.replace(/[^/]*$/, ""); }

  replace(id) { history.replaceState(null, "", this.base + encodeURIComponent(id)); }

  // Las direcciones de antes (#/hadas) siguen valiendo.
  oldAddress() {
    const old = /^#\/([\w-]*)$/.exec(location.hash);
    if (old) this.replace(old[1]);
    return !!old;
  }

  // open prepara la página y devuelve si se puede enseñar; close se llama al salir. Varias páginas pueden compartir el mismo box.
  // Si el nombre acaba en guion es una página por número (ts-12): open recibe el número, y of dice de qué lista cuelga.
  add(id, page) { this.list.set(id, page); }

  // Un botón de la barra lateral, que se marca cuando se está en una de sus páginas.
  link(button, ids) {
    this.links.push({ button, ids });
    this.mark();
  }

  mark() {
    const { name, page } = this.read(this.current);
    for (const { button, ids } of this.links) {
      const on = ids.includes(page.of ?? name);
      button.classList.toggle("on", on);
      if (on) button.setAttribute("aria-current", ids.length > 1 ? "true" : "page");
      else button.removeAttribute("aria-current");
    }
  }

  // Lo que hay en una dirección: la página y, si es de las que van por número, cuál.
  read(id) {
    const [, name, number] = /^(.*?)(\d*)$/.exec(id);
    const page = this.list.get(name);
    if (page && !!number === name.endsWith("-")) return { id, name, page, number: number ? Number(number) : undefined };
    return { id: "", name: "", page: this.list.get("") };
  }

  get wanted() {
    const last = location.pathname.slice(this.base.length);
    return this.read(last === "index.html" ? "" : last).id;
  }

  go(id) {
    if (id !== this.wanted) history.pushState(null, "", this.base + id);
    return this.show();
  }

  // back: se llega con «atrás» o «adelante», y la página se deja por donde iba.
  async show(back = false) {
    const id = this.wanted;
    dispatchEvent(new Event("pagina")); // cierra las ventanas abiertas
    if (id === this.current) return;
    const { page, number } = this.read(id);
    const ready = page.open ? await page.open(number) : true;
    if (id !== this.wanted || id === this.current) return; // mientras se preparaba se ha pedido otra
    if (!ready) { this.go(""); return; }
    const { page: before } = this.read(this.current);
    this.scrolls.set(this.current, before.box.scrollTop);
    this.current = id;
    if (before.box !== page.box) before.close?.();
    for (const { box } of this.list.values()) box.classList.toggle("hidden", box !== page.box);
    page.box.scrollTop = (back && this.scrolls.get(id)) || 0;
    this.mark();
  }

  // Vuelve a preparar la página abierta, por ejemplo al llegar la lista de servidores.
  refresh() {
    const { page, number } = this.read(this.current);
    page.open?.(number);
  }
}
