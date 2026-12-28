# Código abierto para obtener listados del NosBazar (estado a 24-12-2026)

Método: lectura de APIs públicas y ficheros raw. No se ha clonado, instalado ni ejecutado nada; "funciona" significa aquí "el código lo implementa", no "probado contra el servidor".

## 1. ¿Qué hay en los sitios aún no cubiertos?

### Takeaway
No ha aparecido ningún proyecto clientless nuevo que ofrezca búsqueda de bazar en servidores oficiales. La única novedad relevante es una función reciente de NosCore.ClientLab, que ejecuta el cliente real recompilado en un navegador: no es clientless, aunque sí automatizable.

### Inventario
| Proyecto | ¿Clientless? | ¿Servidores oficiales? | ¿Busca en el bazar? | ¿API? | Mantenimiento | Licencia |
|---|---|---|---|---|---|---|
| [hatz2/nosbazar](https://github.com/hatz2/nosbazar) (referencia) | Sí | Sí (login Gameforge) | Sí, con filtros y detalle | HTTP JSON | Activo, último commit 23-12-2026 | MIT |
| [QuantumPuzzle/nosbazar](https://github.com/QuantumPuzzle/nosbazar) (fork) | Igual | Igual | Igual | Igual | 0 commits propios, 9 por detrás | MIT heredada |
| [NosCore.ClientLab](https://github.com/NosCoreIO/NosCore.ClientLab) | **No**: cliente real recompilado a WebAssembly | Inicio de sesión Gameforge soportado; bazar probado solo contra NosCore | Sí, `bazaar_search` (6-12-2026) | MCP y HTTP local de pasos | Muy activo, 24-12-2026 | MIT (requiere tu propio cliente) |
| [RomainM4/Nostale-Clientless-WebController](https://github.com/RomainM4/Nostale-Clientless-WebController) | Sí | Diseñado para ello | Sí, pero devuelve el paquete en bruto | HTTP | Código sin cambios desde 05-2025; en 09-2026 solo README | Ninguna |
| [Scuym/go-noskit](https://github.com/Scuym/go-noskit) | Sí | Diseñado para ello | Sí, por ID de objeto | No, biblioteca Go | Abandonado, 07-2022 | GPL-3.0 |
| [noszanou/NosTale-ClientLess-NET](https://github.com/noszanou/NosTale-ClientLess-NET) | Sí | **No**, servidores privados | No hay ficheros de bazar | No | 09-2022 | Ninguna |
| [551emrem-collab/nosbazar](https://github.com/551emrem-collab/nosbazar) | – | – | – | – | Repositorio vacío | – |

### Cited Findings
- Sourcegraph: `rc_blist` y "NosBazaar" solo dan un proyecto de NosTale, el emulador de servidor NosCore — [Sourcegraph](https://sourcegraph.com/search?q=context:global+rc_blist), [NosCore](https://github.com/NosCoreIO/NosCore)
- La búsqueda de repositorios de GitHub por "nosbazar" da 4 resultados: hatz2, woazywaz-crypto, TaraJura y 551emrem-collab (vacío) — [GitHub API](https://api.github.com/search/repositories?q=nosbazar)
- npm: resultados de NosTale son nosbot.js, un proxy de login de 2018, un CLI de rankings y utilidades de autenticación; ninguno se describe como bazar — [npm](https://registry.npmjs.org/-/v1/search?text=nostale&size=50)
- nosbot.js no contiene rutas de fichero relacionadas con el bazar — [árbol](https://github.com/GorlikItsMe/nosbot.js)
- NuGet: definiciones de paquetes y bibliotecas (NosCore.*, NosSmooth.*, ChickenAPI.Packets, PhoenixWrapped), no un servicio de bazar — [NuGet](https://www.nuget.org/packages?q=nostale)
- crates.io: un solo resultado, no es de bazar — [crates.io](https://crates.io/search?q=nostale)
- Go: la búsqueda devuelve bibliotecas de autenticación/protocolo — [pkg.go.dev](https://pkg.go.dev/search?q=nostale). El módulo original de go-noskit sigue en el proxy de Go (versión del 18-01-2022) aunque su repositorio dé 404 — [proxy.golang.org](https://proxy.golang.org/github.com/gilgames000/go-noskit/@latest)
- Docker Hub: "nosbazar" y "nosbazaar" sin resultados; "nostale" solo da imágenes ajenas de un usuario llamado nostale3210 — [Docker Hub](https://hub.docker.com/search?q=nosbazar)
- GitLab: herramientas de datos, emuladores y packet loggers; ninguno se describe como buscador de bazar. nosforge (21-12-2026) trata datos del cliente — [GitLab](https://gitlab.com/explore/projects?name=nostale)
- SourceForge: 0 proyectos para "nostale" (la página aplicó filtro Windows) — [SourceForge](https://sourceforge.net/directory/?q=nostale)
- Gitee: sin resultados — [Gitee API](https://gitee.com/api/v5/search/repositories?q=nostale)
- NosCore.ClientLab: "recompilación estática del cliente", el usuario aporta la instalación — [README](https://github.com/NosCoreIO/NosCore.ClientLab)
- ClientLab añadió `bazaar_search {name, page}` el 6-12-2026: escribe en la ventana del bazar y el cliente envía la consulta; devuelve la respuesta si llega en 5 s. Probado contra NosCore — [PR 82](https://github.com/NosCoreIO/NosCore.ClientLab/pull/82)
- ClientLab también permite enviar pasos por HTTP local sin MCP — [BROWSER-AUTOMATION.md](https://github.com/NosCoreIO/NosCore.ClientLab/blob/main/docs/BROWSER-AUTOMATION.md)

### Inferences
- ClientLab podría buscar en el bazar oficial, porque admite cuentas Gameforge y usa el cliente oficial. No hay prueba publicada de ello. Exige un cliente completo por sesión y tener la ventana del bazar abierta: es más pesado que hatz2/nosbazar.

### Gaps
- grep.app respondió 429 y Codeberg rechazó búsquedas por carga: **no comprobados**. Bitbucket no ofreció búsqueda pública utilizable.
- La búsqueda de código de GitHub exige sesión; no se usó. Sourcegraph solo indexa una parte de GitHub (no devolvió hatz2/nosbazar para `rc_blist`), así que la ausencia de resultados no es concluyente.
- PyPI no tiene búsqueda por API: solo se probaron nombres (nostale, pynostale, nosbazar, nosbazaar, nostale-api, nostale-bot, noskit...), sin paquetes de NosTale.
- Gists: solo búsqueda web, sin resultados pertinentes.
- NosPacketTools v2 (elitepvpers, 2017): un resumen de buscador dice que tenía herramienta de bazar; la página dio 403, sin verificar.

## 2. ¿Funcionan de verdad WebController y go-noskit?

### Takeaway
Ambos contienen código real de búsqueda, pero ninguno es utilizable tal cual: WebController está incompleto y sin licencia; go-noskit es una biblioteca abandonada con GPL-3.0.

### Cited Findings
**RomainM4/Nostale-Clientless-WebController**
- Expone `POST client/nosbazar/search` con página, categoría, clase, nivel, rareza, mejora y orden — [Search.cs](https://github.com/RomainM4/Nostale-Clientless-WebController/blob/main/NosCore.ClientApi/Features/Nosbazar/Search.cs)
- El worker sí envía la búsqueda y espera la respuesta `rc_blist` — [SearchConsumer.cs](https://github.com/RomainM4/Nostale-Clientless-WebController/blob/main/NosCore.Worker/Features/NosbazarConsumers/SearchConsumer.cs)
- **No devuelve listados interpretados**: la respuesta HTTP contiene el paquete observado, y la llamada al parser está comentada en Search.cs. Existe un parser aparte — [RcBlistCustomPacket.cs](https://github.com/RomainM4/Nostale-Clientless-WebController/blob/main/NosCore.Packets/CustomPackets/Nosbazar/RcBlistCustomPacket.cs)
- La búsqueda por nombre/ID de objeto está comentada, y el método acaba con `throw new NotImplementedException()` tras responder — SearchConsumer.cs (enlace anterior)
- Usa un identificador fijo para el NPC del bazar — SearchConsumer.cs
- Su README pide actualizar a mano la versión y el hash del cliente, y obtener manualmente el token de sesión — [README](https://github.com/RomainM4/Nostale-Clientless-WebController)
- Requiere .NET 8, Aspire, Docker y RabbitMQ — README
- La API de GitHub no detecta licencia ni aparece fichero LICENSE en el árbol. Todo el código entró en un commit del 11-05-2025; los de 12-09-2026 solo tocan el README — [commits](https://github.com/RomainM4/Nostale-Clientless-WebController/commits/main)

**Scuym/go-noskit**
- Implementa abrir el bazar, buscar por lista de IDs y página, y convertir la respuesta en vendedor, cantidad, precio y minutos restantes — [gamestate/bazaar.go](https://github.com/Scuym/go-noskit/blob/master/gamestate/bazaar.go)
- El parser exige exactamente 15 campos por anuncio y falla con cualquier otro número — [rc_blist.go](https://github.com/Scuym/go-noskit/blob/master/packets/server/rc_blist.go)
- Rareza y mejora se leen en el paquete, pero no se copian al resultado final — bazaar.go
- Licencia GPL-3.0; el README dice que no está mantenido; último commit 21-07-2022 — [repositorio](https://github.com/Scuym/go-noskit)

### Inferences
- Sin licencia, el código de WebController no concede permiso de reutilización; sirve como referencia, no para copiar.
- La GPL-3.0 obligaría a publicar bajo GPL un programa derivado si se distribuye.
- Es probable que ambos necesiten adaptación al juego actual.

### Gaps
- No se ha comprobado si sus formatos siguen coincidiendo con el servidor de diciembre de 2026.

## 3. ¿Cuánto cuesta mantener el soporte del bazar?

### Takeaway
En siete meses de historial no hay ningún commit titulado como arreglo por cambio del formato de bazar. Los problemas documentados son de estabilidad de sesión: la incidencia "Servers down" estuvo abierta unas tres semanas.

### Cited Findings
- Repositorio creado el 16-05-2026, último push 23-12-2026, 10 estrellas y 3 issues abiertos — [API](https://api.github.com/repos/hatz2/nosbazar)
- Issue 19 "Servers down": abierta 01-10-2026, cerrada 23-10-2026. El autor escribió el 05-10 que algunos clientes se desconectaban al azar sin causa localizada — [issue 19](https://github.com/hatz2/nosbazar/issues/19)
- Del 15 al 23 de octubre hubo una serie de arreglos: mantenimiento de conexión, reconexión, limpieza de reintentos, plazos y límites de cola — [commits](https://github.com/hatz2/nosbazar/commits/main)
- Los cambios del parser entre junio y agosto añaden tipos de objeto; el único posterior (18-12-2026) trata de validación de respuestas — [historial de rc_blist.cpp](https://github.com/hatz2/nosbazar/commits/main/backend/src/packets/rc_blist.cpp)
- El único arreglo cuyo título apunta a compatibilidad con cambios del juego es del 18-12-2026: creación de personaje para servidores de evento — [60f31c0](https://github.com/hatz2/nosbazar/commit/60f31c0)
- Al arrancar compara y descarga los ficheros del juego desactualizados — [backend/README](https://github.com/hatz2/nosbazar/blob/main/backend/README.md)
- Si el login pide captcha, el proceso registra "not implemented yet" y termina — [main.cpp](https://github.com/hatz2/nosbazar/blob/main/backend/src/main.cpp)
- Issues abiertos: 22 (detalles de arma tardan a veces 10-15 s), 21 (rareza negativa mal mostrada), 12 (falta detalle de fairy beads) — [issues](https://github.com/hatz2/nosbazar/issues)

### Inferences
- La descarga automática de ficheros probablemente absorbe muchas actualizaciones rutinarias. El riesgo principal está en login, captcha y desconexiones, más que en leer el bazar.
- La carga recae casi en una sola persona; siete meses es poco historial para estimar la frecuencia de roturas.
- Un objeto nuevo puede requerir ampliar el parser, como muestran los cambios de verano.

### Gaps
- No hay registro público de disponibilidad. El issue no demuestra 22 días de caída total, solo cuánto estuvo abierto.
- No se correlacionaron commits con notas de parche de NosTale.

## 4. ¿Hay forma empaquetada de autoalojar hatz2/nosbazar?

### Takeaway
No: ni imagen Docker, ni releases, ni forks con mejoras. Hay que compilarlo, con documentación razonable pero un requisito clave omitido (el fichero de identidad).

### Cited Findings
- Sin releases publicadas — [releases](https://github.com/hatz2/nosbazar/releases)
- El árbol del repositorio no tiene Dockerfile ni docker-compose; `.env.example` solo menciona Docker como ejemplo para pasar variables — [.env.example](https://github.com/hatz2/nosbazar/blob/main/backend/.env.example)
- Un único fork, sin commits propios — [comparación](https://github.com/hatz2/nosbazar/compare/main...QuantumPuzzle:main)
- Compilar requiere C++23 (MSVC, GCC o Clang), CMake 3.21+, Ninja y vcpkg; presets para Windows, Linux y macOS — [backend/README](https://github.com/hatz2/nosbazar/blob/main/backend/README.md)
- Configuración: cuenta Gameforge, id de instalación, dirección del servidor de login, ruta del fichero de identidad y máximo de clientes (5 por defecto) — backend/README
- **Requisito no documentado en el README**: el fichero de identidad debe generarse fuera, con la herramienta gfless; si falta, el backend se cierra. Lo confirmó el autor, y el usuario afectado acabó haciéndolo funcionar — [issue 20](https://github.com/hatz2/nosbazar/issues/20)
- Cada cuenta de juego de la cuenta Gameforge abre una sesión, hasta el máximo — [main.cpp](https://github.com/hatz2/nosbazar/blob/main/backend/src/main.cpp)
- Las sesiones se reparten entre servidores por turno (round-robin); no hay variable para elegir servidor — [world_server_assigner.h](https://github.com/hatz2/nosbazar/blob/main/backend/src/world_server_assigner.h), [env.h](https://github.com/hatz2/nosbazar/blob/main/backend/src/env.h)
- Límites: 3,5 s entre búsquedas por sesión ([search_bazar_state.h](https://github.com/hatz2/nosbazar/blob/main/backend/src/agent/search_bazar_state.h)); 8 búsquedas en cola por servidor y 32 en total ([bazar_search_queue.h](https://github.com/hatz2/nosbazar/blob/main/backend/src/bazar_search_queue.h)); 50 objetos por búsqueda ([routes.cpp](https://github.com/hatz2/nosbazar/blob/main/backend/src/api/routes.cpp))
- Tras un fallo reintenta a los 300 s por defecto (`LOGIN_RETRY_DELAY_SECONDS`, ausente del README) — env.h
- Las rutas reales llevan prefijo `/api` (`POST /api/search`, `GET /api/servers`); la tabla del README está desactualizada — main.cpp
- El README avisa de que el login sin cliente puede infringir los términos del servicio — [README](https://github.com/hatz2/nosbazar)

### Inferences
- Máximo teórico de unas 17 búsquedas por minuto y sesión (60 / 3,5).
- Cubrir varios servidores exige aproximadamente una cuenta de juego por servidor. Para fijar uno concreto habría que modificar el código.
- El personaje debe poder llegar al bazar: el agente solo contempla ir desde NosVille (mapa 1) al mapa del bazar. Conviene usar una cuenta secundaria dedicada por el riesgo de sanción.
- Una imagen Docker propia parece viable, ya que hay preset Linux y configuración por variables de entorno.

### Gaps
- La documentación no indica requisitos de CPU, RAM ni disco, ni política ante baneos.
- No se verificó compilación ni ejecución.
