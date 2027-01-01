// Páginas de la app: el bazar y los simuladores. Cada una tiene su dirección (#/hadas), así que funcionan «atrás», «adelante» y recargar.

export class Pages {
  // home: la página de inicio, la que se ve con una dirección vacía o desconocida.
  constructor(home) {
    this.list = new Map([["", { box: home }]]);
    this.links = [];
    this.current = "";
    addEventListener("hashchange", () => this.show());
  }

  // open prepara la página y devuelve si se puede enseñar; close se llama al salir. Varias páginas pueden compartir el mismo box.
  add(id, page) { this.list.set(id, page); }

  // Un botón de la cabecera, que se marca cuando se está en una de sus páginas.
  link(button, ids) {
    this.links.push({ button, ids });
    this.mark();
  }

  mark() {
    for (const { button, ids } of this.links) {
      const on = ids.includes(this.current);
      button.classList.toggle("on", on);
      if (on) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  }

  get wanted() {
    const id = location.hash.replace(/^#\/?/, "");
    return this.list.has(id) ? id : "";
  }

  go(id) { location.hash = `#/${id}`; }

  async show() {
    const id = this.wanted;
    if (id === this.current) return;
    const page = this.list.get(id);
    const ready = page.open ? await page.open() : true;
    if (id !== this.wanted) return; // mientras se preparaba se ha pedido otra
    if (!ready) { this.go(""); return; }
    const before = this.list.get(this.current);
    this.current = id;
    if (before.box !== page.box) before.close?.();
    for (const { box } of this.list.values()) box.classList.toggle("hidden", box !== page.box);
    page.box.scrollTop = 0;
    this.mark();
  }

  // Vuelve a preparar la página abierta, por ejemplo al llegar la lista de servidores.
  refresh() { this.list.get(this.current).open?.(); }
}
