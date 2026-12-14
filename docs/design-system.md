# Design system de PaqTracker

Fuente única de la paleta: `paqtracker-web/tailwind.config.js` (export `paleta`). Los contrastes se
verifican en `paqtracker-web/src/config/paleta.test.ts` (`npm test`).

## Principios

1. Herramienta operativa: fondos neutros y de bajo estímulo; se mira durante horas.
2. El color significa algo. La saturación se reserva para estados que piden atención.
3. En el mapa llevan color las unidades (su carga), los almacenes intermedios (su stock), los pedidos y los
   bloqueos; el central, la red vial y la cuadrícula van en neutros.
4. El color nunca es la única señal: cada estado lleva además forma y texto. El semáforo usa en todas partes
   cuadrado (verde), triángulo (ámbar) y círculo o "!" (rojo).

## Logo

El cubo isométrico tiene tres caras, y cada una da origen a un rol de la paleta.

| Archivo | Uso |
|---|---|
| `src/assets/marca/logo.svg` | Fondo claro (navbar). Copia en `public/logo.svg` |
| `src/assets/marca/logo-oscuro.svg` | Fondo navy o modo oscuro (hexágono elevado con borde) |
| `src/assets/marca/logo-monocromo.svg` | Una tinta (`currentColor`): impresión, sellos |
| `public/favicon.svg` | Favicon: sin líneas punteadas, que no se leen a 16–32 px |
| `dibujarIsotipo` (`lib/informePdf.ts`) | El mismo isotipo en vectores de jsPDF para el PDF: 13 mm sobre placa blanca en la banda, 8 mm en las páginas siguientes. Sin imagen que cargar |

## Roles y paleta

| Origen en el logo | Rol | Tokens |
|---|---|---|
| Cara izquierda (azul) | Acción y marca | `primary-50/100/600/700/900` |
| Cara superior (celeste) | Información, unidad en proceso | `info-50/600/700` |
| Cara derecha (naranja) | Atención, retraso | `warn-50/500/700` |
| Hexágono (navy) | Base neutra, superficies oscuras | `neutral-50…900` |
| No está en el logo | Éxito y crítico | `ok-50/600/700`, `critical-50/600` |

| Token | Hex | | Token | Hex |
|---|---|---|---|---|
| neutral-50 | `#F8F9FA` | | primary-600 | `#1B4DD9` |
| neutral-100 | `#F1F3F5` | | primary-700 | `#153CB0` |
| neutral-200 | `#E2E5E9` | | info-600 | `#1586D7` |
| neutral-400 | `#8190AA` | | info-700 | `#0F6AAE` |
| neutral-500 | `#5F6F8C` | | warn-500 | `#FB8229` |
| neutral-700 | `#2F3C57` | | warn-700 | `#B44D08` |
| neutral-900 | `#0D152E` | | ok-600 / ok-700 | `#12805C` / `#0E6B4C` |
| | | | critical-600 | `#C81E3A` |

La escala completa (con los tonos 50, 100, 300, 600, 800, 900) está en `tailwind.config.js`.

### Reglas de uso (verificadas)

| Combinación | Contraste | Uso permitido |
|---|---|---|
| `warn-500` sobre blanco | 2.52 | Solo relleno, borde o ícono. **Nunca texto.** Con texto, `neutral-900` encima (7.15) |
| `info-600` sobre blanco | 3.87 | Íconos y barras. Para texto, `info-700` (5.69) |
| `neutral-400` sobre blanco | 3.23 | Deshabilitado o decorativo |
| `ok-600` sobre `ok-50` | 4.41 | **No cumple AA.** Sobre fondo suave usar `ok-700` |

El naranja es el color de "atención", no un acento libre: no se usa en botones ni decoración dentro
de la interfaz, para no confundirlo con una alerta.

### Mapa

| Elemento | Color y forma |
|---|---|
| Unidad | semáforo + vacío de su **carga** (rúbrica C27): gris y hueca si va vacía, verde, ámbar o rojo; la carga en número |
| Unidad averiada | color del tipo de avería, con insignia numerada (círculo, rombo, octágono; D10–D12) |
| Destino | semáforo de **tiempo restante** en color y marca (cuadrado = a tiempo, triángulo = justo, "!" = urgente); violeta mientras se entrega |
| Almacén intermedio | semáforo del stock: verde abastecido, ámbar medio, rojo bajo; vacío, rojo y hueco |
| Bloqueo | magenta `#BE185D`: cinta de obra rayada de 7 px con barreras en los extremos y aspa con pulso suave (D02, D03) |
| Rutas | recorrido gris sólido `#7B8AA1`; pendiente punteado que avanza, con el color del semáforo de su entrega más ajustada y el grosor del tipo (auto 3,5 · moto 2,75 · bici 2 px); regreso al almacén gris `#5B6B84`; destacada azul `#1E40AF` sobre banda de su holgura; rutas que comparten calle se corren en carriles de 3,5 px (`lib/rutasMapa.ts`) |
| Almacén central, red vial | neutros |
| Cuadrícula de Operación | azul muy claro `calle-mapa` `#E4EBF7`, todas las calles iguales |

**Tiempo restante (glosario).** La palabra «holgura» no aparece en la interfaz: el semáforo del pedido es el *tiempo
restante* de su plazo, con los niveles **A tiempo · Justo · Urgente** (`NOMBRE_HOLGURA`). El momento en que vence el
plazo se llama **«Entregar antes de»** (no «hora límite», que se leía como si el pedido ya hubiera fallado); en las
frases es el **plazo**: «Plazo vence en 40 min», «Plazo vencido hace 10 min». Un pedido con unidad mide el tiempo
contra su **llegada estimada** (plazo − llegada): es el margen con el que llega, no lo que falta desde ahora, y no se
escribe «quedan». El tooltip del destino da las dos cifras con su nombre: «Entregar antes de 02/01 10:51 · plazo vence
en 40 min» (con el reloj) y «Llega 02/01 10:35 · 16 min antes · urgente»; las listas dicen «llega … · 16 min antes»
(sin unidad, «antes de mañana 14:00»), el buscador «llega 16 min antes» y el detalle «Margen con el que llega» con
«Plazo vence en 40 min». Sin unidad se mide contra el reloj: «Quedan 40 min del plazo», «Plazo vencido hace 5 min» (`fraseHolgura`,
`textoMargen`, `faltaParaLimite` en `lib/formato.ts`; `PedidoOperacion.margenAlLlegar`). En
la planificación la medida es otra (cuánto antes llega la unidad a la parada): «Margen al llegar», «110 min antes» /
«30 min tarde». Los identificadores del código (`NivelHolgura`, `holgura`) no cambian.

**Tooltip de la unidad:** «Carga 24/24 · 100 %», sin el nombre del nivel: el punto de color ya lo codifica (el
nombre sigue en Filtros y en la Leyenda).

**Paneles de la esquina izquierda.** Capas, Leyenda y Filtros comparten forma (`panelesMapa.ts`): Leyenda y Filtros
miden 256 px y Capas, que solo lleva cinco casillas, 176 px (lo justo para «Almacenes» y para el pie «5 ocultas» +
«Mostrar todas»); todos con un encabezado fijo (`sticky`) con el título y el cierre,
que no se pierde al desplazarse. Filtros lleva «Limpiar filtros» en ese encabezado. La Leyenda se ordena en secciones
con título (Almacenes, Unidades, Averías y refrigerio, Destinos, Rutas y bloqueos, Semáforo) que arrancan abiertas y
se pueden plegar. Con uno abierto, la ciudad se
corre al espacio libre (reserva el ancho del panel + 24 px) con una animación corta si el usuario no había movido el
mapa; al cerrarlo vuelve a centrarse. El panel se limita al alto libre del mapa con desplazamiento propio, así las
píldoras de abajo siguen visibles. En celular los paneles quedan encima del mapa.

## Pantalla de Operación

**Zonas.** El mapa ubica y un solo panel a la derecha cuenta y nombra. Cada lista vive en un solo lugar.

**Reparto del ancho.** El área de la pantalla (a la derecha de la franja de 64 px del riel de navegación) es un contenedor de tamaño. El mapa llena el 100 % del área;
la ciudad queda al centro del espacio libre a la izquierda del panel derecho, a escala 70:50, y llena el alto. En
escritorio y tableta el panel flota sobre el mapa con márgenes uniformes de 12 px respecto al borde (`right-3`,
`rounded-card`, borde azulado `border-primary-600/30`, `shadow-xs`): cerrado es una barra vertical de 84 px centrada en
altura (`top-1/2 -translate-y-1/2`); abierto ocupa `inset-y-3 right-3` con hasta 360 px de ancho
(`min(360px, 100% − 72px)`). El encuadre del mapa, los controles y los avisos descuentan el ancho ocupado desde el
borde derecho (`reservaPanelDerecho`), tanto con el panel abierto como con la barra cerrada; bajo 640 px la barra va
en horizontal bajo el mapa, el panel abierto ocupa toda el área, la ciudad queda entre el buscador y los controles,
que van en fila abajo (44 px). Con menos de 560 px de alto la barra cerrada se compacta.

**Controles del mapa.** Van en los márgenes que deja la ciudad, sin taparla al 100 %, alineados a 12 px del borde
libre: buscador completo (176 px, «Buscar en el mapa») arriba a la izquierda, "Capas", "Leyenda", "Filtros" y la escala apilados abajo, y
el zoom abajo a la derecha (a 12 px a la izquierda del panel flotante). Piden 188 px a la izquierda y, a la derecha,
la barra más el carril del zoom. Con la ciudad a todo el alto, si a ambos lados hay ese espacio **queda centrada en la
pantalla** (márgenes iguales); si no, se centra en el área que deja la barra; si tampoco hay, se corre lo justo sin
achicarse. Con menos espacio quedan como íconos en
un carril de 56 px por lado. Con los controles al margen el buscador es siempre una **lupa** (44 px) que se abre a
176 px al pasar el mouse o al recibir el foco (clic, Tab o `/`), con transición de 200 ms y sin empujar nada, como
el buscador del cliente de Lliclla; con texto escrito queda abierto. Al acercar, el mapa usa toda el
área libre y los controles quedan sobre él; las ventanas y los avisos también, mientras estén abiertos. Ninguna
pantalla lleva barra inferior; la versión se ve en el login (A01).

**Mapa.** Muestra solo la ciudad (70 × 50 km) como una hoja blanca sin contorno oscuro ni fondo gris: filete de
1 px `borde-mapa` `#BFD0F2`, esquinas de 8 px, sin sombra, y la cuadrícula recortada a ella. La rodea un marco de
28 px (`fuera-mapa`), el mínimo para que ningún símbolo del borde se corte. Marco y margen (`margen-mapa`) son el
mismo color de página que las demás pantallas en los dos temas (`superficie`: `#FFFFFF` en claro, `#111A2C` en
oscuro): la pantalla del mapa no tiene otro color que las demás, y la ciudad se lee como una tarjeta más (borde y cuadrícula), igual que el riel, el panel y los
controles flotantes. Antes el margen era azul pálido `#E9F0FF` en claro y `fondo` `#0B1120`, más oscuro que las páginas, en oscuro. Coordenadas cada 10 km en el marco (x de 0 a 70 abajo, y de 0 a 50 a la izquierda, 11 px `#64748B`; la
unidad «km» solo en el último rótulo de cada eje) y esas calles algo más marcadas (1,75 px) cuando la cuadrícula es
más fina; si el borde de la ciudad sale de la vista, los rótulos se pegan al borde visible. Bajo el cursor sigue el
nodo exacto («x · y km»). No se aleja más que la vista completa; con zoom se arrastra 72 px más allá del borde, para
descubrir lo que quede bajo un control. Usa lienzo claro en los dos temas. La corrida de simulación usa este mismo
mapa; los ajustes oscuros (`lienzo-mapa`) quedan para los minimapas y la leyenda. Prototipo:
`docs/prototipos/mapa-malla-variantes.html`.

**Marcadores con el zoom.** En la vista completa conservan su tamaño en pantalla; al acercar crecen suave
(logarítmico, `escalaMarcador` de `lib/malla.ts`): las unidades hasta 1,6× a 4× de zoom, los demás símbolos y los
rótulos la mitad de eso (rótulo de 11 a 13 px), con el área de clic y el halo de selección a la par. Así no se ven
diminutos sobre calles anchas ni tapan lo que las rodea.

**Capas, Leyenda, Filtros y escala.** Cuatro píldoras iguales (`rounded-full`, 32 px; 44 px en celular). «Capas»
abre las casillas de lo que se dibuja y, si hay alguna oculta, se marca con el borde azul y un contador («Mostrar
todas» las devuelve); «Leyenda» abre qué es cada símbolo y cada color (y «Configurar rangos»). Solo uno de los tres
paneles se abre a la vez y Esc lo cierra. La escala usa la misma píldora, con el número y la barra en una línea.

**Barra de pestañas.** Estado, Pedidos, Flota, Almacenes y Eventos, siempre en ese orden (de lo general a lo
particular; atajos `1`–`5`, que la descripción emergente nombra). Todas tienen la misma anatomía: anillo (44 px
cerrada, 36 px abierta) con el ícono de lucide de la categoría (`TriangleAlert` o `Check`, `Package`, `Truck`,
`Warehouse`, `ScrollText`), la cifra con la marca del semáforo, una sola línea que la explica (solo cerrada) y el
nombre. Estado: el anillo reparte los asuntos urgentes por tipo (rojo; verde completo y "al día" si no hay). Pedidos:
reparto por tiempo restante y cuántos urgentes. Flota: carga a bordo con su semáforo. Almacenes: stock con su semáforo y, si
uno está peor que el conjunto, el intermedio más bajo. Eventos: hora del último, sin anillo porque no mide nada, y
separado de las otras cuatro porque es historial. La cifra siempre va en texto: el anillo no es la única señal. La
pestaña activa lleva fondo `primary-50`, borde `primary-600` y nombre azul (sobre `primary-100` el verde y el ámbar no
llegan a 4,5:1).

**Pestaña Estado.** Primero lo que requiere atención: averías activas (con registrar avería; si no hay ninguna alerta urgente se muestra una sola franja calma), stock bajo y pedidos urgentes. Después los totales en mini-tarjetas interactivas uniformes (pedidos por tiempo restante con tinte suave y por estado; unidades de flota; y aparte cumplimiento y reporte de cierre), que filtran la lista y resaltan en el mapa, con "‹ Estado" para volver. Al final, los bloqueos activos (desplegados si hay 1–2 y no hay alertas urgentes) y los avisos, plegados.

**Ocultar el panel.** Lengüeta externa de 24 × 44 px pegada al borde izquierdo del card flotante (`right-full`,
`top-12`, `-mr-px`), con la misma superficie, línea, radio y sombra que los demás controles, y una sola flecha hacia la
derecha (`ChevronRight`). Al ir arriba no compite con el ancho de las cinco pestañas ni baja hasta el bloque de zoom.
Además, volver a pulsar la pestaña activa en su vista raíz repliega el panel (en un detalle regresa a su lista). Sin
texto a la vista; se llama "Ocultar panel" para el lector y en la descripción emergente (en Operación suma la tecla
`]`). En celular el panel ocupa todo el ancho y el botón (`X`) va al final de las pestañas.

**Panel de trabajo compacto.** Los filtros de Flota y Pedidos van plegados tras "Filtrar lista" (no
"Filtros", que ya es el control del mapa); plegados, dicen cuáles están activos y permiten quitarlos. El
orden, el buscador, los rangos de km (filtro permanente, E11), la carga por tipo y la saturación quedan a la vista; las averías no se repiten en Flota. Las
segundas líneas bajan de renglón en vez de recortarse. La corrida usa el mismo panel.

**Rótulos del mapa.** La carga de cada unidad y el nombre con stock de cada almacén eligen una posición libre
(a un lado, debajo o encima); si no hay ninguna, la menos encimada. Nunca se ocultan (`lib/rotulosMapa.ts`).

**Cámara y foco.** Elegir una fila deja su objeto a la vista sin cambiar el zoom; solo "Centrar en el mapa",
el buscador y los bloqueos acercan. Al abrir un detalle el foco va a su título y al volver, a la fila de origen
(`useFocoDeDetalle`).

**Avisos sobre el mapa**, en una sola columna y por prioridad: dato atrasado, pedidos urgentes nuevos, sin pedidos
pendientes, averías, resaltado, seguimiento. En celular, "sin pedidos pendientes" va en la franja libre sobre el mapa.
Ver «Avisos: tres formas» más abajo.

**Atajos.** `/` buscar · `]` panel · `1`–`5` pestañas · `F` solo mapa · `L` capas ·
`?` ayuda · `Esc` cierra lo de arriba. Los de una tecla se desactivan en la ayuda (WCAG 2.1.4).

## Pantalla de la corrida (Simulación)

Usa el mismo espacio de trabajo que Operación (`AreaMapaPanel`): mapa, controles en los márgenes, barra de pestañas
con anillos, panel y botón de ocultar. Un cambio en ese componente vale para las dos pantallas. Lo que la distingue:

- **Barra de modo** (`EncabezadoCorrida`; azul, roja en el colapso): una franja arriba del mapa, en todos los anchos, que
  conserva el relleno de color porque es la señal de que no es la operación real. Una línea de 40 px; plegada es una tarjeta de 32 px con título, estado y %. Contenido: enlace de regreso "‹ Simulaciones" (es
  navegación al listado: la corrida sigue en curso para los demás), título (`h1`), estado, pausar o reanudar (para
  todos los que observan), el avance con los días y las marcas, el % completado, la **conexión** (siempre a la vista,
  también con la franja plegada: píldora con el borde de la franja, «Conectado» desde 1024 px y solo el ícono debajo;
  sin conexión, fondo crítico con el texto siempre visible — `IndicadorConexion sobreColor`), la velocidad
  (×180 a ×3600, para todos) y, al extremo, "Detener" (irreversible, con confirmación) o "Ver informe" si ya
  terminó. Ya no hay botón de detalle (ⓘ) ni leyenda de marcas aparte: cada marca de la pista dice al pasar el mouse
  si es incidencia o planificador. Bajo 768 px la
  velocidad baja a una segunda línea. Dice siempre que no es la operación real.
- **Tiempos** (C12–C16): nunca tapan la ciudad. Si caben a su izquierda (o encima, si sobra alto), flotan bajo el
  buscador; si no (paneles de los dos lados abiertos, pantallas de ~1366 px), `GridMap` avisa con `onTiemposFuera` y
  pasan a la **franja azul**, junto al %: un botón con la fecha, hora y «Día N de M» (bajo 1280 px, «00:00:00 · D5/5»),
  también con la franja plegada, que abre los cuatro relojes en un emergente (Esc o clic fuera lo cierran). El mapa
  lo decide con la vista completa, no con la del usuario (no saltan al acercar), y mide la píldora plegada. Flotando,
  es una tarjeta vertical en el borde izquierdo del mapa (`tiempos` de `GridMap`, hueco `data-hueco-relojes`), de
  208 px, con **la misma pieza que el reloj de Operación** (`Reloj` de `RelojesBarra`): ícono de reloj, etiqueta en
  mayúsculas con la fecha («SIMULACIÓN 2 dic 2028»; «COLAPSO» en rojo), la hora debajo (`title-sm`, lo más destacado) y,
  en texto de 11 px como el turno de Operación, el día («Día 2 de 5», «Día simulado 298 · sin fecha de fin», «Colapsó el
  día simulado N») y el transcurrido («1 d 10 h 19 m 05 s simulados»). Debajo, tras una línea, «REAL» con su fecha, la
  hora (`body-sm`) y «11:27 transcurrido · quedan ~28:34» (o «· terminada», «· hasta el colapso»). Sin insignias, sin
  conexión (va en la barra, siempre a la vista) y sin periodo ni duración estimada (= transcurrido + restante). Grupos
  con nombre «Fecha y hora simulada» / «Fecha y hora real». Se pliega como la de Operación (la píldora: fecha, hora y
  día). En pantalla completa siguen en la misma tarjeta; en celular, los dos relojes en línea bajo la franja.
- **Sin barra inferior.** El estado de la corrida está en la franja; el dato atrasado o sin conexión se avisa sobre
  el mapa mientras la corrida avanza (el mismo aviso que Operación). Los totales no se repiten y la versión no se
  muestra aquí: está en el login (A01).
- **Flota** abre además con su resumen en número y porcentaje.
- **Colapso:** el diagnóstico ocupa la zona del panel; cerrado, un botón sobre el mapa lo reabre.
- No tiene atajos de teclado de pantalla ni ayuda: la barra no anuncia teclas. Sí tiene «Solo mapa», como Operación.
- **Aviso de «Solo mapa»** (las dos pantallas): la píldora «Solo mapa · Mostrar paneles» lleva una ✕ que la oculta
  sin salir del modo, y se aparta sola a los 6 s; el botón «Solo mapa» del mapa queda marcado mientras dure el modo.
- **Tablero de resultados** (`Tablero.tsx`, compartido por el informe en vivo y la corrida guardada): las dos
  pantallas se leen igual. (1) `BandaVeredicto`: una frase de cómo terminó, en lenguaje de logística («Completó los 5
  días simulados: entregó 409 de 414 pedidos, ninguno fuera de plazo»; «Colapsó el 3 dic 2026 · 14:20, tras …»), con
  borde izquierdo del color del estado (verde, ámbar, rojo) y debajo escenario, periodo y cuánto corrió; en la corrida
  guardada colapsada lleva los datos del colapso. (2) `CifrasTablero` «Indicadores»: cifras grandes (`Indicador`
  con ícono; 6 en el informe, 4 en la guardada) y, en el informe, `BarraPedidos`: reparto apilado (a tiempo, fuera de
  plazo, en ruta, en espera) con la leyenda en números. (3) Dos columnas de tarjetas (`SeccionTablero`): Resultado y
  Parámetros (con los semáforos como `BarraRangos`). El `h2` de cada bloque está en el mismo contenedor que sus
  datos (la rúbrica los ubica así). Si el PDF no carga porque se desplegó una versión nueva, `AvisoErrorPdf` ofrece
  «Recargar página» en vez de «Reintentar».
- **Informe de la corrida** (`InformeCorrida`, dos pestañas en la URL: `#resumen` y `#planificacion`, así «atrás»
  las recorre). **Resumen:** veredicto; «Indicadores» con detalle bajo cada cifra y el **reparto de los pedidos en dona** (`DonaPedidos`, tonos
  ok/critical/primary/neutral, la leyenda con cifras y qué significa cada estado); dos gráficos con datos reales de
  `GET /api/ejecuciones/{id}/planificaciones` (`Graficos.tsx`, SVG propio): «¿Cómo se comportó la operación?»
  (pedidos en espera en warn, unidades en ruta en primary) y «¿Cuánto tardó el planificador cada vez?» (una barra por
  planificación, promedio punteado y la más lenta en warn), con cursor y resumen para el lector; si la corrida ya no
  está en memoria, `EstadoVacio`. Luego Resultado y Parámetros, y nada más: sin ayudas, llamadas ni glosario que
  repitan lo que ya dicen los títulos. «Nueva corrida» pide confirmación. Sin el algoritmo (detalle interno). El factor k se explica («×180 · 1 s
  real = 3 min simulados (3 h por minuto)») y los valores largos bajan de línea en vez de cortarse.
- **Última planificación estable** (`ReportePlanificacion`, también en el reporte de cierre del día a día): veredicto
  del plan («Las 5 entregas llegan a tiempo; la más ajustada es …» o «2 de 6 llegarían tarde»), cuatro cifras, una
  **línea de tiempo** por unidad, igual en pantalla y en el PDF (`ejeTiempoPlan` en `lecturaPlan.ts`): eje arriba con
  marcas de 1, 2, 4, 6 o 12 h según el rango y la fecha en la primera y en cada medianoche; rótulo «Plan HH:MM» sobre
  la línea del momento del plan; cada barra va de la salida al regreso **partida en ese momento** (gris `neutral-300`
  lo recorrido, azul `primary-600/35` lo que falta, como las rutas del mapa); las entregas son círculos con su número
  de la tabla de paradas, del color de su margen; filas cebradas y una leyenda de seis símbolos en una línea, un **minimapa** con los símbolos del mapa (almacenes con su stock y destinos con
  el color del margen; al elegir uno se traza la ruta de su unidad) y una tarjeta por unidad con la carga en el
  semáforo de carga, una **frase** que cuenta la ruta («Sale de Central el 20/12 21:30, entrega 3 paquetes en (38, 34)
  a las 01:18, 4 h 10 min antes del plazo…») y la tabla de paradas. Búsqueda por unidad o pedido (atajo `/`, Esc
  limpia), orden (salida, margen más ajustado, carga, km), «Abrir todas» y estado vacío con «Limpiar búsqueda». Margen:
  verde con holgura, ámbar con menos de 2 h, rojo tarde (`lecturaPlan.ts`, compartido con el CSV y el PDF).
- **PDF del informe** («Exportar informe (PDF)», jsPDF + autotable cargados al exportar): A4 en el mismo orden que la
  pantalla: franja del veredicto con su color, tarjetas KPI, reparto en barra apilada, gráfico de tiempo de cómputo,
  Resultado e Indicadores, Parámetros y la última planificación (veredicto del plan, línea de tiempo con el eje repetido
  si sigue en otra página, rutas, una frase
  por unidad y paradas con «Entregar antes de» y el margen, las tardías en rojo), con pie paginado.
- En pantallas bajas el mapa conserva un alto mínimo y la pantalla se desplaza.
- **Corrida guardada** (`ResultadoHistorico`, una corrida que ya no está en memoria): se lee como tablero. Encabezado
  con la insignia de estado (Finalizada verde, Colapsada roja con contorno, Interrumpida ámbar), «Exportar informe
  (PDF)» y «Nueva corrida»; debajo, escenario, periodo simulado («17 nov 2026 → 22 nov 2026») y «Duró 2 min». Si
  colapsó, el aviso crítico del colapso va antes que todo. Luego cuatro cifras (`Indicador`): cumplimiento en plazo,
  entregas (con paquetes), distancia (con el pico de unidades) y tiempo de cómputo (promedio y máximo); y en dos
  columnas: Entregas y costo, Planificador y flota (con las **rutas por tipo como barras**), Semáforos y Parámetros.
  Sin semilla ni algoritmo. Las filas salen de `seccionesResultadoGuardado.ts`, que comparten la pantalla y el PDF
  (sin plan: la base no guarda los planes, y el PDF lo dice).
- **`BarraRangos`** (`components/semaforo`): un semáforo como barra de 0 a 100 % con un tramo por nivel en sus
  colores (nombres del glosario en el `title`) y, debajo, el texto completo de los rangos; la barra es decorativa.

**Mapa · coordenadas del marco.** El rótulo de arriba del eje y («50 km», el único con la unidad) cae en la franja de
los controles: con los controles al margen y solo la lupa del buscador arriba a la izquierda (56 px), va afuera, a la
izquierda del borde como los demás; solo si chocaría con la lupa se dibuja dentro del borde, a su derecha. Con
indicadores en la franja no se dibuja.

## Navegación (riel lateral)

Ya no hay barra superior: el mapa conserva todo el alto y el riel usa el sitio que sobra a sus lados (el mapa
es 70:50 y llena el alto). `layout/BarraNavegacion.tsx`; los cuatro módulos se alcanzan en cualquier ancho.

- **Desde 640 px: riel flotante** (`fixed left-3 top-3 z-40`, `rounded-card`, borde azulado `border-primary-600/30` y `shadow-xs`: así se distingue de la página sin una sombra grande; lo mismo en la barra inferior de celular, la barra del tema y la barra lateral derecha), de 48 px con solo
  íconos; el contenido deja una franja de 64 px (`sm:pl-16`: 12 de margen, 48 del riel y 4 de aire). Sin botón para abrirlo ni cerrarlo: si el ratón se
  queda quieto 500 ms encima, se despliega (192 px) sobre el contenido con los nombres; al salir (200 ms de margen),
  al elegir con el ratón o con Esc, se pliega. El foco de teclado (`:focus-visible`) lo despliega al instante; un
  toque muestra los nombres 2,5 s. Plegado, el nombre sigue disponible para el lector (`sr-only`). Todos los destinos comparten el mismo fondo (también en tema oscuro); el módulo activo se marca con un solo azul
  (`primary-700`: ícono, nombre y una línea de 3 px al borde) y `aria-current="page"`, sin relleno. Al pie, bajo una línea, «Salir» (si hay sesión), en tono rojizo (`text-critical-700`, fondo `critical-50` al pasar el ratón): no es un destino sino una acción que cierra la sesión. La transición de ancho se anula con `prefers-reduced-motion`.
- **Bajo 640 px: barra inferior** de 56 px (zona del pulgar) con ícono y nombre siempre visibles; el contenido
  reserva ese alto (`max-sm:pb-14`). Solo se monta una de las dos formas, así hay una única navegación principal.
- **Interruptor de tema en su propia barra** (`layout/InterruptorTema.tsx`): una tarjeta flotante aparte, abajo a la izquierda (`fixed bottom-3 left-3`), fuera de la navegación porque el tema es una preferencia, no un destino. Va en la franja de 64 px, sin tocar los controles del mapa. Es un interruptor vertical (`role="switch"`, `aria-checked`) de la misma anchura que el riel: muestra el sol arriba y la luna abajo a la vez, y un deslizador marca el modo activo (baja a la luna en oscuro; sin animación si se pidió reducir el movimiento). Alterna siempre claro ↔ oscuro, incluso desde «automático». En celular no se monta (queda Configuración).
- **Sin nombre de usuario ni avatar.** Configuración (`configuracion/SeccionApariencia.tsx`) ofrece además los tres
  temas (incluido «automático») y «Cerrar sesión»; en celular, donde la barra inferior no tiene sitio, es el único
  lugar de ambos. El tema es una sola preferencia global (`hooks/useTema.ts`, fuera de los componentes): el
  interruptor y Configuración se actualizan juntos.
- **Tiempos y conexión** ya no van en una barra: `layout/TiemposOperacion.tsx` (reloj de la operación, reloj real,
  turno e indicador de conexión, desde `ContextoTiempos`). Sobre el mapa de Operación es una tarjeta vertical bajo el
  buscador (`top-14`, `z-[9]` para que la lista de resultados la cubra) con dos bloques: el reloj de la operación y,
  debajo, el real. Cada dato va con lo que lo explica: el **turno** se deriva del reloj de la operación, así que es
  su tercera línea (no acompaña al real); la **conexión** dice si ese reloj llega en vivo, así que va como una línea de texto con su ícono, sin fondo («Conectado» / «Sin conexión» en crítico; `IndicadorConexion texto`), justo bajo el turno, para que el estado real se lea siempre. Así cubre solo una esquina de 176 px en vez de una franja de ~600 px: en 1920 px cabe entera en
  la banda libre a la izquierda del mapa y en 1366 px solo roza su esquina vacía. Un botón en su esquina inferior
  derecha la pliega a una **píldora** de 36 px de alto con la fecha y hora **siempre visibles** (requisito del curso: el
tiempo se ve durante toda la simulación, sin pasar el mouse), el ícono de la conexión (punto rojo si falla) y una
flecha que se aviva al pasar el mouse; en la corrida suma «Día N de M». Con clic vuelve la tarjeta. Se recuerda (`paqtracker.tiemposPlegados`;
`TarjetaTiempos`). Empieza desplegada (la fecha simulada a la vista); `plegadaPorDefecto` permite arrancarla plegada. En celular va en la
  fila del buscador, que queda como lupa, con la misma tarjeta (arranca plegada). En escritorio, si la tarjeta no cabe
  a la izquierda de la ciudad sin taparla, `GridMap` le hace sitio donde la ciudad pierda menos: la corre a la derecha
  (lo normal en pantallas anchas, donde la ciudad está limitada por el alto: no se achica) o, si así se achicaría más,
  la baja 84 px y la tarjeta va en la fila del buscador. Siempre es la misma tarjeta o píldora, con la conexión; correr
  la ciudad por los tiempos no anima la vista (solo abrir o cerrar un panel lo hace). En las páginas
  (`EncabezadoPagina`) van en una fila a la derecha del encabezado, con el turno como insignia. `IndicadorConexion`: en la tarjeta y en las páginas lleva texto; plegada la tarjeta, y en celular, queda
  el ícono (con nombre para el lector), visible también conectado: es el estado del sistema (Nielsen 1). En la corrida, la conexión va al final del bloque simulado y en la franja. Cuando falla repite lo que dice el aviso de dato atrasado del mapa, a propósito.

## Validación de daltonismo (simulación Machado, ΔE76)

Un ΔE menor a 20 indica colores que se confunden.

| Par | Normal | Protanopía | Deuteranopía | Tritanopía |
|---|---|---|---|---|
| verde / rojo | 104 | **16** | 28 | 114 |
| verde / celeste | 72 | 63 | 63 | **16** |
| celeste / azul | 48 | 30 | 31 | **19** |
| naranja / rojo | 48 | 53 | 37 | 28 |

Consecuencias: verde y rojo nunca deben diferenciarse solo por color; celeste y azul no se usan
juntos como único diferenciador (por ejemplo dos tipos de ruta). Es una validación preliminar:
falta revisarla en pantalla (Chrome DevTools → Rendering → Emulate vision deficiencies) y con
personas con daltonismo.

## Tipografía

Fira Sans, tres pesos (400, 500, 600; sin `font-bold`). Cifras, horas y códigos con `tabular-nums`.
Escala única definida en `tailwind.config.js` (`theme.extend.fontSize`); no se escribe `text-[Npx]`.

| Clase | Tamaño / interlínea | Uso |
|---|---|---|
| `text-caption` | 11 / 16 | Ayudas de campo, sufijos, marcas de eje. **No en Operación ni en el mapa** |
| `text-overline` + `uppercase` | 11 / 16, 600, tracking 0.06em | Título de grupo (único uso de mayúsculas sostenidas) |
| `text-body-sm` | 12 / 16 | Tablas, listas densas, filas etiqueta/valor |
| `text-body` | 13 / 20 | Texto corriente, botones, inputs |
| `text-title-sm` | 14 / 20, 600 | Título de tarjeta o sección |
| `text-title` | 18 / 24, 600 | Título de página (uno por pantalla) |
| `text-kpi` | 22 / 28, 600 | Cifra destacada |

## Forma, tamaño y elevación

| Token | Valor | Uso |
|---|---|---|
| `rounded-control` | 6 px | Botón, input, select, pestaña |
| `rounded-card` | 10 px | Tarjeta, panel, diálogo, cajón |
| `rounded` / `rounded-full` | 4 px / píldora | Chips pequeños / insignias, puntos |
| `h-7` · `h-8` · `h-10` | 28 · 32 · 40 px | Control `sm` (barras densas) · `md` (por defecto) · `lg` (acción final de un flujo) |
| `shadow-xs` | sombra mínima | Tarjeta |
| `shadow-overlay` | sombra de capa | Cajón, popover, diálogo |
| `motion-safe:animate-entrar-derecha` | 200 ms | Entrada de cajones laterales |
| `motion-safe:animate-subir` · `animate-bajar` | 180 · 150 ms | Entrada de avisos y snackbars · salida del snackbar |

Espaciado en la escala de Tailwind: múltiplos de 4 px entre bloques; los medios pasos (2, 6, 10 y 14 px) se
admiten dentro de filas y controles de los paneles densos.

En Operación y en el mapa el texto no baja de 12 px (`text-body-sm`); la única excepción es el número de la
insignia de avería (11 px) (`src/config/tipografiaOperacion.test.ts`).

## Componentes base

Las pantallas componen con `src/components/ui` en lugar de repetir clases: `Boton` (primario,
secundario, fantasma, peligro, peligro-secundario × sm/md/lg), `Campo` + `Entrada`/`Selector`,
`Insignia`, `Tarjeta`, `EncabezadoPagina`, `TituloGrupo`, `FilaDato`, `Indicador`, `Aviso` (en línea o
`flotante`), `BotonCerrar`, `EstadoVacio` y `Pestanas`. Para combinar clases se usa `cn` (`src/lib/clases.ts`), que conoce los
tokens propios. Reglas: un `Boton primario` por vista; lo destructivo usa `peligro` y pasa por
`DialogoConfirmacion`; insignias y estados con mayúscula inicial.

## Avisos: tres formas

La forma dice qué clase de mensaje es. Una cosa nueva usa la forma de su clase; no se inventa una cuarta.

| Clase | Qué comunica | Forma | Dónde |
|---|---|---|---|
| **Evento** | Algo acaba de pasar y se va solo | Snackbar: caja `bg-inverso` abajo al centro, `rounded-control`, ícono en círculo de tono | `layout/Avisos.tsx` (`useAvisos`) |
| **Estado** | Hay una condición activa y dura mientras exista | Tarjeta `Aviso flotante`: `rounded-card`, borde, `shadow-overlay`; solo cambia el tono (`warn`, `critical`, `neutral`) | Columna de avisos del mapa |
| **Modo** | Cómo se está mirando la vista; no es una alerta | `Pildora` neutra, `rounded-full`, `shadow-xs` | Resaltado, seguimiento, solo mapa |

Reglas comunes:

- **Cerrar** es siempre `BotonCerrar`: ícono `X` (nunca el carácter `✕`), `rounded-control`, 24 px (40 px en
  pantallas táctiles estrechas) y etiqueta que dice qué cierra: «Cerrar aviso de conexión», «Cerrar aviso de B-03».
  Quitar un modo usa su verbo («Quitar resaltado», «Dejar de seguir»).
- **Tono**: `warn` es atención o retraso (dato atrasado, averías), `critical` es lo que exige actuar, `neutral` es
  información. El tono nunca va solo: lleva ícono y texto.
- **Duración del snackbar**: 7 s; 12 s si trae una acción («Deshacer»); un error no se cierra solo. Con el puntero
  o el foco encima el plazo se detiene (WCAG 2.2.1) y al soltarlo corre completo (`useCierreAutomatico`). Una
  confirmación no desplaza a un aviso con acción: espera su turno; un error sí lo desplaza. Si la acción lo pide
  (`conAtajo`, hoy «Deshacer» de una avería), **Ctrl+Z (⌘Z)** la ejecuta mientras el aviso se ve, salvo sobre un
  campo de texto; está en la ayuda de Operación y, al llevar modificador, no entra en el interruptor de atajos
  de una tecla (WCAG 2.1.4).
- **Lectores de pantalla**: el snackbar usa dos regiones fijas, `role="status"` para confirmaciones y
  `role="alert"` para errores. Los avisos del mapa no llevan su propio `role="status"` (una región que se monta con
  su contenido suele no leerse): piden decir una frase corta a la región `aria-live` fija de su mapa
  (`useAnuncio`, `ProveedorAnuncios`). Lo anunciado no repite el texto visible ni incluye el contador.
- **Contraste del ícono del snackbar**: va dentro de un círculo `ok-50`/`critical-50` con `ok-700`/`critical-700`
  (5,8:1 a 7,9:1 en los dos temas), porque el fondo `inverso` cambia con el tema.
- **Movimiento**: entran con `motion-safe:animate-subir` (180 ms) y el snackbar sale con `animate-bajar` (150 ms);
  con «reducir movimiento» aparecen y se quitan sin animar ni esperar.
- **Textos del snackbar**: frases cortas en participio, sin punto final (`Valores por defecto restablecidos`,
  `Bloqueo registrado · 2 unidades lo rodean`). Un error es una oración completa con punto que dice qué pasó y qué
  hacer (`mensajeDeError` cambia los mensajes técnicos, como «Error 500», por uno de respaldo).

## Íconos

`lucide-react` con trazo por defecto. La referencia son los íconos de Operación (tabla en
`propuesta-unificacion-ui.md` §2.4): mismo concepto, mismo ícono en todas las pestañas. Tamaños:
12 px (`size-3`, en chips), 14 px (`size-3.5`, por defecto), 16 px (`size-4`, botones `lg`, barra
superior, controles del mapa). Los símbolos del mapa
(`map/simbolos.tsx`, `map/iconosVehiculo.ts`) se usan en todo mapa o minimapa. Las unidades se ven desde arriba (28 × 20 px, el mismo
tamaño en mapa, leyenda y listas) y giran con la calle. En el mapa, pedidos y almacenes se dibujan al 75 %
(`ESCALA_ICONO`); todo objeto tiene un área de clic de 24 px; el bloqueo lleva cinta rayada de 7 px y aspa de 9 px de radio.

## Candado

`src/config/estilos.test.ts` falla si en `src/components` o `App.tsx` aparece un color hex en una
clase (`bg-[#…]`), un `text-[Npx]`, una clase de color por defecto de Tailwind (`slate-500`,
`blue-600`…), `font-bold`, `bg-white` (va `bg-superficie`), o un color hex como texto fuera del
dibujo del dominio (`components/map/` y la ilustración del login, que declaran colores de SVG como
dato). Las pocas excepciones están listadas en la propia prueba, cada una con la prueba de rúbrica que
verifica ese valor literal.

## Tema oscuro

Se activa con la clase `oscuro` en `<html>`. El usuario elige en Configuración, «Apariencia y sesión»
(`configuracion/SeccionApariencia.tsx`): claro, oscuro o automático (el del sistema operativo, por defecto, que se
sigue también con la aplicación abierta). La elección se guarda en el navegador (`paqtracker.tema`) y un
script en `index.html` la aplica antes de dibujar la página, para que no destelle en blanco.

**Cómo funciona.** `tailwind.config.js` tiene los dos temas en hexadecimal (`paleta` y
`paletaOscura`, más los colores por función de `semanticos`) y un plugin genera con ellos las variables
CSS (`--color-neutral-50: 248 249 250`). Las clases leen la variable del tema activo, así que los
componentes no cambian: `text-neutral-900` es casi negro en claro y casi blanco en oscuro. Al imprimir
rige siempre el claro.

**Escala neutra invertida.** En oscuro, `neutral-50…200` son superficies y bordes oscuros y
`neutral-600…900`, textos claros. Los colores de estado suben de brillo (`primary-600` #5B85F7,
`critical-600` #F2627A, `ok-600` #2DB07F…) y sus fondos `-50` son tonos oscuros del mismo color.

**Colores por función** (no son un tono de la escala):

| Token | Uso | Claro | Oscuro |
| --- | --- | --- | --- |
| `fondo` | Lienzo de la aplicación | `#FFFFFF` | `#0B1120` |
| `superficie` | Tarjetas, paneles, diálogos | `#FFFFFF` | `#111A2C` |
| `inverso` / `sobre-inverso` | Avisos y descripciones emergentes, y su texto | `#0D152E` / blanco | `#E8ECF3` / `#0D152E` |
| `sobre-color` | Texto sobre un relleno de color (botón primario, contador) | blanco | `#0B1120` |
| `velo` | Capa detrás de un diálogo (`bg-velo/40`) | `#0D152E` | negro |
| `marca` | Panel de marca del login, igual en los dos temas | `#0D152E` | `#0D152E` |

**Valores fijados por la rúbrica.** Algunas clases y atributos llevan el color escrito porque las
pruebas de la rúbrica los buscan tal cual (`text-[#15803D]` del semáforo, `path[stroke="#1E40AF"]` de la
ruta destacada). Esos se quedan; en oscuro, `src/index.css` los reemplaza con CSS (una regla CSS manda
sobre un atributo SVG). En el mapa y los minimapas (clase `lienzo-mapa`) se reemplazan el lienzo, la
cuadrícula, los rótulos con su halo y las rutas; los símbolos con significado (semáforo, averías,
almacenes, bloqueos, vehículos) conservan su color y su contorno blanco.

**Contraste.** `paleta.test.ts` verifica en oscuro los mismos pares que en claro (texto ≥ 4,5:1,
gráficos ≥ 3:1), los reemplazos de `index.css` y que los dos temas tengan las mismas claves.
