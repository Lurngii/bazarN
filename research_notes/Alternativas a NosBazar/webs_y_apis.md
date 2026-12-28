# Webs, apps, APIs y hojas de cálculo con datos del NosBazar

Consultado el 24/12/2026. "Verificado" = visto en la propia página ese día. Los resúmenes de búsqueda no se han usado como prueba, salvo donde se indica. Solo lectura: sin registro, sin descargas ni llamadas directas a endpoints. En NosHelper se usó su buscador público.

## 1. ¿Qué webs existen y qué ofrece cada una?

### Takeaway
Aparte de nosbazar.com, solo hay dos webs activas verificadas: Gstar Bazar (nostar.fr), completa, y NosHelper, que solo da histórico de precios. Ninguna anuncia una API para terceros. noshydra.com es hoy una página "coming soon".

### Cited Findings

**Gstar Bazar (nostar.fr): ACTIVA, verificada 24/12/2026**
- Servidores: Undercity, Dragonveil y FrosTale (servidor de evento, abierto del 18/11/2026 al 27/01/2027) — [Guía, actualizada 22/12/2026](https://nostar.fr/en/bazar/guide)
- Frescura: al cargar Undercity había filas comprobadas hacía 0-1 min y "2415 items checked on Undercity"; la página avisa de que no todos los objetos se han comprobado — [Gstar Bazar](https://nostar.fr/en/bazar)
- Si la comprobación tiene más de 30 min, "Search" lanza una búsqueda en vivo con cola compartida entre jugadores, máximo 3 objetos a la vez. La lista se recarga cada 5 min. Las comprobaciones corren día y noche desde el 18/11 — [Guía](https://nostar.fr/en/bazar/guide)
- Según el propio sitio, una búsqueda tarda unos 2 s si el objeto ya se buscó y unos 10 s si es nuevo (18/11) — [Changelog](https://nostar.fr/en/bazar/journal)
- Los objetos más buscados pasan al frente cuando su último precio supera 6 h (29/11) — [Changelog](https://nostar.fr/en/bazar/journal)
- Filtros: nombre, categoría, nivel/campeón, rareza, mejora; búsqueda avanzada de Shell (rangos C/B/A/S), Rune, Cellon y Fairy; búsqueda por frase con IA (5 preguntas/día) — [Guía](https://nostar.fr/en/bazar/guide)
- Muestra el nombre del vendedor (comprobaciones desde el 18/11), precio de referencia de 24 h y 7 días, gráfico, comparación entre servidores y reventa — [Guía](https://nostar.fr/en/bazar/guide)
- Origen declarado: los precios "are checked in the NosBazaar of the selected server" — [Guía](https://nostar.fr/en/bazar/guide)
- Términos (16/07/2026): prohíben el uso "automatisé non autorisé"; a la vez permiten usar libremente guías, listas, simuladores y contenidos en un marco lícito. No hay cláusula sobre API ni sobre el Gstar Bazar. Contacto: formulario del sitio — [CGU](https://nostar.fr/cgu)
- Se lanzó como Gstar Bazar el 16/11/2026 — [Changelog](https://nostar.fr/en/bazar/journal)

**NosHelper (noshelper.com): ACTIVA, verificada 24/12/2026**
- Título "NosBazar Price Tracker". Tiene Price Checker y Raid Calculator — [NosHelper](https://noshelper.com/)
- Servidores vistos: EU-Dragonveil y EU-Undercity. Prueba con "Akashic Record": 1,25kk y 1,82kk, con mínimos y máximos — [NosHelper](https://noshelper.com/)
- El gráfico de 7 días llega al 24 dic. con unos 4 puntos diarios; el rango "All" de ese objeto empieza hacia el 29-31 oct. 2026 — [NosHelper](https://noshelper.com/)
- Cobertura parcial: "Akashic" dio sugerencia, "Rainbow Pearl" ninguna — [NosHelper](https://noshelper.com/)
- En la ficha vista no hay listado de ofertas, vendedores ni filtros de shell/runas. Tampoco indica origen de datos, API, términos o contacto; solo un aviso de proyecto de fans no afiliado — [NosHelper](https://noshelper.com/)

**noshydra.com: SIN SERVICIO, verificada 24/12/2026**
- En navegador, http redirige a https y muestra solo "This domain is coming soon" — [noshydra.com](http://noshydra.com/)
- El lector automático falla por un certificado cuyo emisor no puede validar; con "www" también — [www.noshydra.com](https://www.noshydra.com/)

**Proyectos relacionados que no son una fuente web independiente**
- nosbazar-tracker: guarda precios cada 3 h con GitHub Actions, pero DEPENDE de la API de nosbazar.com. Lee solo la primera página (10 ofertas), pausa 5 s entre objetos y recomienda no pasar de una vez por hora — [README](https://github.com/woazywaz-crypto/nosbazar-tracker). Último push: 24/12/2026 08:21 UTC — [GitHub API](https://api.github.com/search/repositories?q=nosbazar&sort=updated)
- TaraJura/Nostale-NB: bot de comercio que necesita el juego y una herramienta externa; sin web pública — [README](https://github.com/TaraJura/Nostale-NB). Último push 07/04/2026 — [GitHub API](https://api.github.com/search/repositories?q=nosbazar&sort=updated)
- NosTale-Market-Helper (último push 22/03/2024) y nostale-market-scanner (08/05/2020): herramientas locales, sin web asociada — [GitHub API](https://api.github.com/search/repositories?q=nostale+market&sort=updated)
- 551emrem-collab/nosbazar: repositorio vacío — [GitHub](https://github.com/551emrem-collab/nosbazar)
- NosApki: base de datos de objetos y simuladores activa (changelog 14/12/2026); su portada no menciona precios del bazar — [NosApki](https://nosapki.com/en)
- Nostar recoge aparte anuncios de compraventa de jugadores; son anuncios, no ofertas del NosBazar — [Gstar Bazar](https://nostar.fr/en/bazar)

### Inferences
- Gstar Bazar es la única alternativa funcional a nosbazar.com para un usuario final (vendedores, shells, runas, vivo bajo demanda).
- NosHelper sirve para tendencias, no para ver ofertas. Podría tomar datos de nosbazar.com o tener recolección propia: no hay prueba de ninguna de las dos cosas.
- Gstar Bazar parece tener recolección propia (cola, comprobaciones continuas), pero no explica el medio técnico. No está probado que sea clientless.

### Gaps
- Búsquedas en EN, ES, DE, FR, PL, IT, CZ, TR, RU y PT, y de hojas de Google, apps móviles y bots de Discord/Telegram: sin otra fuente NosTale. El buscador es limitado; Discord y grupos cerrados no son visibles. No prueba que no existan. No se consultaron directamente las tiendas de apps, Reddit ni YouTube.
- web.archive.org no era accesible, así que no se sabe si noshydra ofreció algo antes.
- Dos hilos de elitepvpers ([widgets](https://www.elitepvpers.com/forum/nostale/5026490-nostale-widgets-more.html), [price tracker](https://www.elitepvpers.com/forum/nostale/4235652-nosbazar-price-tracker.html)) devolvieron 403; contenido sin verificar.
- Método exacto de cálculo del precio en NosHelper y total de objetos cubiertos: no publicados.

## 2. ¿Autoriza nosbazar.com el uso de su API por terceros?

### Takeaway
No se encontró permiso ni prohibición, ni límites publicados. La licencia MIT cubre el código, no el servicio alojado.

### Cited Findings
- README: licencia MIT, proyecto no oficial y no comercial; advierte de que el login clientless "may violate the game's terms of service" — [Repositorio](https://github.com/hatz2/nosbazar)
- El README del backend documenta `POST /search`, `GET /servers`, datos estáticos e iconos; no menciona límites, autenticación, CORS ni uso por terceros — [backend/README](https://raw.githubusercontent.com/hatz2/nosbazar/main/backend/README.md)
- `MAX_CLIENTS` limita las sesiones clientless simultáneas — [backend/README](https://raw.githubusercontent.com/hatz2/nosbazar/main/backend/README.md)
- AGENTS.md tampoco especifica acceso público ni límites — [AGENTS.md](https://raw.githubusercontent.com/hatz2/nosbazar/main/AGENTS.md)
- El 18/10/2026 se acotó la cola de búsquedas y se añadieron plazos y validación; el 23/12/2026 se añadió seguimiento de donaciones Ko-fi. Proyecto activo — [Commits](https://github.com/hatz2/nosbazar/commits/main)
- 22 issues (3 abiertos). Ningún título trata del uso de la API por terceros. Hubo "Backend crash" (#20) y "Servers down" (#19), cerrados en octubre — [Issues](https://github.com/hatz2/nosbazar/issues?q=is%3Aissue)
- La URL de Discussions devuelve 404 — [Discussions](https://github.com/hatz2/nosbazar/discussions)

### Inferences
- Cada búsqueda consume una capacidad pequeña y compartida: conviene caché, baja frecuencia y pedir permiso al autor (vía issue de GitHub).
- El ritmo de nosbazar-tracker (5 s entre objetos, máximo una vez por hora) es una costumbre de otro usuario, no una norma del autor.

### Gaps
- La portada de nosbazar.com llegó vacía al lector: no se comprobó si su interfaz muestra condiciones. Solo se leyeron los títulos de los issues, no todos los comentarios.

## 3. ¿Hay API oficial y qué dicen las normas de Gameforge?

### Takeaway
No se encontró ninguna API, vista web ni feed oficial. Las normas prohíben bots, "data mining tools" y software no autorizado.

### Cited Findings
- Condiciones generales (versión marzo 2023), 6.4.a: prohíben herramientas que puedan afectar al funcionamiento previsto, incluidos bots, programas que automatizan acciones manuales y "data mining tools" — [Condiciones, PDF](https://agbserver.gameforge.com/files/pdf/en_GB/general_terms_of_use_en.pdf)
- 6.3 prohíbe la ingeniería inversa del contenido digital; 6.1 limita el uso comercial o ajeno al fin pactado sin permiso; 6.4.c prohíbe carga excesiva — [Condiciones, PDF](https://agbserver.gameforge.com/files/pdf/en_GB/general_terms_of_use_en.pdf)
- Reglas de NosTale (18/01/2024), §5: "Using bots, hacks, macros, sandboxes or any other third-party software is prohibited"; también el uso y la distribución de software para NosTale no creado o autorizado por Gameforge — [Game Rules](https://forum.nostale.gameforge.com/forum/thread/92-game-rules/)
- Recordatorio (12/07/2024): puede suponer la suspensión permanente de las cuentas implicadas y relacionadas — [Security reminder](https://forum.nostale.gameforge.com/forum/thread/1140-security-reminder-third-party-software/)
- Nostar afirma que en marzo de 2024 la respuesta oficial fue que una herramienta de precios fuera del juego "was not feasible". Fuente secundaria: el mensaje original está en Discord y no se consultó — [Changelog](https://nostar.fr/en/bazar/journal)

### Inferences
- El riesgo principal recae en quien opera la cuenta que recolecta. Una app que solo lee una web de terceros no entra al juego, pero depende de una fuente con ese riesgo. No es asesoría legal.

### Gaps
- Que no aparezca una API oficial en la búsqueda no demuestra que no exista. No se halló ningún pronunciamiento de Gameforge sobre nosbazar.com, Gstar Bazar o NosHelper.
- El texto del PDF se extrajo con un script propio; las citas son literales, pero no se comprobó si hay condiciones posteriores en otra URL.
