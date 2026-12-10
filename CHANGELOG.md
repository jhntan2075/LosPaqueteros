# Registro de Cambios

Formato basado en Keep a Changelog; versionado semántico (MAJOR.MINOR.PATCH).

## [Sin publicar]

### Relojes que no tapan el mapa, línea de tiempo del plan legible e informe sin ayudas de más

- **Relojes:** ya no tapan la ciudad. Si no caben a su izquierda (paneles de los dos lados abiertos, pantallas
  medianas), en la simulación pasan a la franja azul junto al % (fecha, hora y «Día N de M», también plegada; con
  clic, los cuatro relojes) y en Operación a la fila de arriba, con la ciudad unos píxeles más abajo.
- **Línea de tiempo del plan** (pantalla y PDF): eje con horas y fechas, rótulo «Plan HH:MM», barras partidas en el
  momento del plan (gris lo recorrido, azul lo que falta), entregas numeradas como en la tabla de paradas y una
  leyenda de símbolos en una línea en vez de la frase. Se quita la barra rayada.
- **Informe de la corrida:** sin la ayuda «¿Qué estás viendo?», la llamada «¿Qué tenía cada unidad al cierre?» ni
  el glosario.

### Reloj siempre visible, «Entregar antes de», login sin solapes e informe de la corrida rediseñado

- **Relojes:** plegados ya no esconden la hora hasta pasar el mouse: la píldora muestra siempre la fecha y hora (en la
  corrida, también «Día N de M») y la conexión. En anchos medianos el transcurrido simulado ya no se oculta; cae antes
  la fecha real.
- **Plazo del pedido:** «Hora límite» pasa a **«Entregar antes de»** en el panel, el detalle, la cola, los filtros, el
  registro, el CSV y el PDF; las frases dicen «Plazo vence en 40 min» / «Plazo vencido hace 10 min» y «Quedan 40 min
  del plazo».
- **Login:** la ilustración se ancla a la derecha y sus almacenes y rutas se movieron fuera de la columna de texto; un
  velo a la izquierda deja legible el titular. Ya no tapa al almacén Central ni choca con el logo.
- **Ingreso rápido** en el login: entra con la cuenta del equipo sin escribir la contraseña (para revisar el sistema).
- **API:** `GET /api/ejecuciones/{id}/planificaciones` devuelve un punto por planificación (pedidos en espera,
  unidades en ruta, Ta); `PLAN_ACTUALIZADO` suma esos dos conteos.
- **Informe de la corrida:** reparto de pedidos en dona, gráficos reales de la operación y del tiempo de cómputo,
  pestañas en la URL y confirmación antes de «Nueva corrida». La última planificación suma
  veredicto, línea de tiempo, minimapa con los símbolos del mapa, una frase por unidad, búsqueda y orden.
- **PDF:** mismo orden y palabras que la pantalla: veredicto, reparto, gráfico de cómputo, línea de tiempo del plan y
  frase por unidad.

### Logo en el PDF, «llega 16 min antes» en vez de «quedan 16 min», buscador y relojes que se abren al pasar el mouse

- **PDF:** el encabezado lleva el isotipo de PaqTracker (cubo con reloj) dibujado en vectores, sobre una placa
  blanca; las páginas siguientes lo llevan pequeño junto al nombre.
- **Tiempo del pedido:** con unidad asignada, la holgura es el margen con el que llega la unidad (hora límite −
  llegada estimada), no lo que falta desde ahora; el tooltip decía «Quedan 16 min para la hora límite» a un pedido
  al que le quedaban 40. Ahora el tooltip dice «Hora límite … · en 40 min» y «Llega … · 16 min antes · urgente»; las
  listas de riesgo y Atención, «llega … · 16 min antes»; el buscador, «llega 16 min antes»; el detalle, «Margen con el
  que llega» con «Hora límite en 40 min» debajo. La leyenda lo explica. Sin unidad sigue siendo «Quedan …».
- **Buscador del mapa:** con los controles al margen es una lupa que crece al pasar el mouse o al enfocarla (como el
  del cliente de Lliclla) y queda abierta mientras tenga texto: ya no tapa la esquina del mapa.
- **Relojes:** plegados son solo un ícono de reloj (punto rojo si falla la conexión); al pasar el mouse muestran la
  hora y la conexión, y con clic se despliega la tarjeta. Al entrar se ven desplegados.
- **Mapa:** el «50 km» vuelve afuera, a la izquierda del borde, como los demás rótulos.

### La barra de la simulación vuelve arriba del mapa

- **Web · Corrida de simulación:** los controles (volver, título, estado, pausa, avance con días, velocidad y detener)
  vuelven a la barra azul de arriba del mapa en todos los anchos; se quita la columna de la izquierda. Los relojes
  flotan otra vez bajo el buscador. La pista de avance queda alineada con el centro de los botones y la barra tiene
  10 px de relleno a la izquierda, arriba y abajo del primer botón.
  El botón ⓘ de detalle ya no avisa «fuera de 30–60 min»: sin ícono ▲, sin globo al pasar el mouse y sin esa frase
  en la duración estimada.
- **Web · Mapa:** el buscador dice «Buscar en el mapa» (la lista pedido, unidad o almacén queda en su globo) y mide
  176 px en vez de 208; el margen que le reserva el mapa baja de 220 a 188 px.
- **Web · Interruptor de tema:** deja de ser un botón con un solo ícono (sol o luna según el modo) y pasa a un interruptor
  vertical con el sol y la luna a la vez y un deslizador sobre el modo activo; mide lo mismo de ancho que el riel.
- **Web · Corrida en pantalla completa:** los relojes y la conexión siguen en la tarjeta flotante sobre el mapa, igual que en
  pantalla normal; antes pasaban a una fila bajo la barra.
- **Web · Mapa:** con la barra de la derecha cerrada y espacio a ambos lados, la ciudad queda centrada en la pantalla
  (antes se centraba en el área que deja la barra y se veía corrida a la izquierda).
- **Web · Mapa, paneles de la esquina:** Leyenda y Filtros miden 256 px (antes 280 y 300) y Capas 176 (antes 220); el pie
  de Capas dice «2 ocultas» en vez de «2 capas ocultas». Los tres tienen el encabezado fijo. «Limpiar filtros» pasa al encabezado
  de Filtros. La Leyenda se ordena en secciones plegables (abiertas al inicio).
- **Web · Pedidos:** la descripción del encabezado es «Tiempo restante, unidad y estado de cada pedido.»

### El PDF vuelve a cargar tras un despliegue, e informe de la corrida como tablero

- **Causa del «No se pudo generar el PDF» (404 de `assets/jspdf…js`):** jsPDF se carga aparte al exportar y su
  archivo cambia de nombre en cada build; el despliegue borraba todos los assets y `index.html` se servía sin
  `Cache-Control`, así que una página abierta antes (o un `index.html` en caché) pedía un archivo que ya no existía.
  Ahora nginx sirve `index.html` con `no-cache`, `desplegar.sh` conserva los assets anteriores (los poda a los 7
  días) y, si aun así falla, la web dice «Hay una versión nueva de PaqTracker: recarga la página» con «Recargar página».
- **Informe de la corrida (Resumen)** con la estructura de tablero de la corrida guardada (piezas compartidas en
  `Tablero.tsx`): una frase de cómo terminó con el color del estado, los indicadores en cifras grandes con el reparto
  de los pedidos en una barra, y Resultado y Parámetros en dos columnas con los semáforos como barras. La corrida
  guardada usa las mismas piezas y suma su frase (con los datos del colapso dentro).

### Crear la corrida en segundos, «50 km» en el mapa, columna por bloques y corrida guardada en tablero con PDF

- **API · crear una simulación con todos los archivos ya no da 504.** Vincular el lote de pedidos a la corrida era un
  `UPDATE` de todo el lote (~500 000 filas con 2026–2030) en una sola transacción, que pasaba los 120 s del proxy; el
  reintento "funcionaba" porque la primera petición terminaba igual y dejaba una simulación fantasma (contaba para el
  máximo de 3). Ahora el vínculo es una fila en `lote_pedidos_ejecucion` (migración V13, que copia los vínculos
  existentes); `tieneEjecucion`, el reemplazo de un mes y el borrado de lotes sin usar leen esa tabla.
- **Web · servidor lento:** un 502/503/504 del proxy dice «El servidor tardó demasiado en responder» en vez de «Error
  504»; al crear una simulación, avisa que pudo crearse igual y ofrece «Ver simulaciones» antes de reintentar.
- **Mapa:** el «50 km» del eje y (el que lleva la unidad) ya no desaparece arriba a la izquierda: se dibuja dentro del
  borde de la ciudad, a la derecha del buscador.
- **Columna de la corrida:** bloques con título (Avance, Velocidad, Tiempo, Detalle) separados por líneas; la pausa
  dice «Pausar» / «Reanudar»; el detalle arranca abierto si hay alto; «Hasta el colapso» muestra «Día N» y una franja
  indeterminada en vez de una barra que parecía un avance.
- **Corrida guardada:** tablero con insignia de estado, periodo y duración, el colapso arriba, cuatro cifras grandes,
  rutas por tipo en barras y los semáforos como barras de color con su texto (ya no se parte el «50 %»).
  **«Exportar informe (PDF)»** también aquí, con el mismo formato que el informe en vivo.

### «Tiempo restante» en vez de «holgura», tooltips más limpios y el mapa se corre al abrir un panel (web)

- **Glosario:** «holgura» deja de verse en toda la app. El semáforo del pedido es el **tiempo restante**, con los
  niveles «A tiempo · Justo · Urgente» (antes «Holgado · Ajustado · Crítico»): filtros, totales, Estado, avisos
  («Pedido urgente nuevo», «Ver urgentes»), leyenda, buscador («quedan 2 h»), detalle del pedido («Tiempo restante
  para entregar»), cola de pedidos y su CSV, rangos del semáforo y la configuración. El tooltip del destino lo dice en
  palabras: «Quedan 2 h 25 min para la hora límite · a tiempo» / «Venció hace 36 min · urgente». En la planificación
  (pantalla, CSV y PDF) la columna pasa a «Margen al llegar», con «N min antes» / «N min tarde».
- **Tooltip de la unidad:** «Carga 24/24 · 100 %», sin «con espacio / casi lleno / ocupación alta», que ya dice el
  color.
- **Resultado guardado de una corrida:** sin semilla ni algoritmo; los semáforos largos bajan de línea.
- **Mapa (también en pantalla completa):** con Leyenda, Filtros o Capas abiertos la ciudad se corre animada al
  espacio libre en vez de quedar tapada, y vuelve a centrarse al cerrarlos; los paneles se limitan al alto del mapa
  con su propio desplazamiento. En celular siguen encima del mapa.

### Informe en PDF, controles de la corrida en una columna y un mapa más legible (web)

- **Informe de la corrida:** ya no muestra el algoritmo (tampoco el reporte de la última planificación). El factor de
  aceleración se explica: «×180 · 1 s real = 3 min simulados (3 h por minuto)» (`describirFactor`). Los semáforos
  largos bajan de línea en vez de cortarse con «…». Las filas salen de un solo lugar (`seccionesInforme.ts`) para la
  pantalla y la exportación.
- **«Exportar informe (PDF)»** reemplaza al CSV: un A4 armado en el navegador con jsPDF + jspdf-autotable (cargados
  solo al exportar), con la estructura de los reportes de Lliclla: banda de encabezado con la marca, tarjetas KPI,
  Resultado e Indicadores lado a lado, Parámetros, la última planificación estable (rutas y paradas, las tardías en
  rojo, pedidos sin asignar) y pie con fecha y «Página n de N»; las tablas repiten su encabezado al cambiar de página.
  Mientras se genera el botón queda ocupado; si falla, un aviso ofrece «Reintentar».
- **Corrida de Simulación:** desde 640 px la barra de modo pasa a una columna a la izquierda del mapa, a todo el alto
  (240 px): estado, pausa, % y pista de días, velocidad en grilla 2 × 2 con su ritmo, los relojes y, al pie,
  «Detener» o «Ver informe». El mapa gana el alto de la franja y ya no lleva la tarjeta de relojes encima. Se pliega a
  un riel de 56 px (con avance vertical, pausa y detener) y entonces los relojes vuelven a flotar sobre el mapa; en
  tableta arranca plegada. En celular sigue la franja de arriba.
- **«Solo mapa»:** el aviso «Solo mapa · Mostrar paneles» tiene una ✕ para ocultarlo sin salir del modo y se aparta
  solo a los 6 s (Operación y corrida).
- **Mapa:** coordenadas cada 10 km en el marco de la ciudad (x 0–70 abajo, y 0–50 a la izquierda) y esas calles algo
  más marcadas. Las unidades crecen al acercar (hasta 1,6× a 4× de zoom; símbolos y rótulos, la mitad), con el área de
  clic a la par. «Capas y leyenda» se separa en dos píldoras, «Capas» (con contador de capas ocultas y «Mostrar
  todas») y «Leyenda»; la escala usa la misma píldora que «Filtros». Nuevos `PanelCapas`, `PildoraSoloMapa`,
  `escalaMarcador` e `informePdf`.

### Navegación en un riel lateral flotante: el mapa gana todo el alto de la barra superior (web)

- La barra superior desaparece. Los cuatro módulos van en un riel flotante a la izquierda de 48 px, solo íconos; si el
  ratón se queda 500 ms encima se despliega con los nombres, sin botón para abrirlo ni cerrarlo (foco de teclado: al
  instante; toque: 2,5 s; Esc o salir: se pliega). En celular es una barra inferior con ícono y nombre siempre visibles.
  Todos los destinos comparten el mismo fondo; el módulo actual se marca con un solo azul (ícono, nombre y una línea al borde,
  sin relleno), en tema claro y oscuro. El contenido deja una franja de 64 px para el riel.
  Sin nombre de usuario ni avatar. Al pie del riel, «Salir». El interruptor claro/oscuro va en su propia barra, abajo a la izquierda (alterna siempre entre
  ambos; «automático» sigue en Configuración). El tema pasa a ser una sola preferencia global, así que el
  interruptor y Configuración se actualizan juntos.
- Mismo mapa 70:50 con ~52 px más de alto útil (en 1366 × 768, +7 % de lado; en 1920 × 1080, +5 %): el riel ocupa las
  bandas libres a los lados del mapa.
- La conexión ya no va en la navegación: junto a los relojes, con texto bajo el turno.
- El margen y el marco del mapa (Operación y corrida) dejan de ser azul pálido: usan el color de página de las demás
  pantallas: blanco en claro y `superficie` (`#111A2C`) en oscuro, donde eran más oscuros que la página. La pantalla del mapa deja de ser la única con otro color y desaparece la costura junto al
  riel; la ciudad se marca con su filete y su cuadrícula.
- Los relojes no se reparten en fila por encima del mapa: son una tarjeta vertical bajo el buscador, en el borde izquierdo
  (176 px en Operación, 208 px en la corrida). Cada dato va con lo que lo explica: en Operación, el reloj de la operación
  con su turno debajo (se deriva de él) y la conexión bajo el turno (dice si ese reloj llega en vivo), y debajo el reloj real; en la corrida de Simulación, los cuatro bloques (simulado, su transcurrido, real, su transcurrido /
  restante) uno bajo otro y la conexión al final del bloque simulado (como en Operación, también con la corrida terminada), sin esconder ninguno por el ancho. En 1920 px caben en la banda libre del mapa; en 1366 px
  solo rozan una esquina vacía, en lugar de cubrir ~600 px del borde superior. En celular, el buscador queda como lupa y el
  reloj de la operación comparte su fila; en las páginas, una fila a la derecha del encabezado. La tarjeta se pliega a una
  píldora (hora + conexión) con un botón en su esquina, y se recuerda.
- En la corrida de Simulación, la barra de modo (estado, avance, velocidad, pausa y «Detener») pasa de franja de borde a borde a un header flotante: tarjeta con margen, bordes redondeados y sombra que ocupa casi todo el ancho, encima del mapa (no lo tapa), con su color de modo; plegada, una tarjeta delgada.
- Configuración suma una sección «Apariencia y sesión» (tema claro/oscuro/automático y «Cerrar sesión»); en celular es el único sitio de ambos.
- Se eliminan `TopNavbar`, `MenuModulos` y `SelectorTema`; nuevos `BarraNavegacion`, `InterruptorTema`, `TiemposOperacion`, `IndicadorConexion`,
  `SeccionApariencia` y `GridMap.tiempos`. Diseño: `docs/superpowers/specs/2026-12-08-navegacion-lateral-design.md`;
  prototipo: `docs/prototipos/barra-lateral-izquierda.html`.

### Íconos de vehículo legibles en tema claro y oscuro, y ruta pendiente más delgada (web)

- Un solo contorno de 1,5 px en auto, moto y bicicleta (antes 1 px, 1,8 px y 1,1 px; el ciclista no tenía). El contorno es
  del color del lienzo del tema: blanco en claro y un recorte oscuro en oscuro, ya no un anillo brillante que competía con
  el color, que es el dato.
- En tema oscuro el semáforo y las averías del ícono usan variantes más claras del mismo matiz, todas con más de 3:1
  sobre el lienzo (el rojo y las averías 2 y 3 estaban en 2,8:1 y 1,8:1), y las ruedas pasan de 1,2:1 a 5,9:1. La unidad
  vacía se rellena con el color del lienzo, no con blanco.
- `iconoVehiculo` recibe el tema (por omisión, la clase `oscuro` de `<html>`) y su caché lo distingue. Quien muestra un
  ícono llama a `useTemaOscuro()` para redibujarlo al cambiar de tema. Los colores del semáforo y las averías en el resto
  de la interfaz no cambian.
- El tramo pendiente de la ruta pasa de 2,5 a 2 px (2,5 la destacada, antes 3); 2 px es el mínimo de la rúbrica (C31).
- Las insignias de avería y de refrigerio siguen el tema: en oscuro el cuerpo usa la misma variante clara que el ícono de
  su unidad (antes avería 2 y 3 estaban en 1,8:1), el número y el tazón pasan al color del lienzo (≥ 4,5:1 sobre el cuerpo) y
  el disco del anillo de reincorporación deja de ser blanco.
- Prototipo: `docs/prototipos/iconos-vehiculos-temas.html`.

### Pestaña Almacenes: jerarquía más clara y contadores que despliegan sus unidades (web)

- La tarjeta se lee en tres niveles: nombre con su semáforo (14 px), stock sobre capacidad en 13 px («640/1000 paq.») con
  el porcentaje a la derecha, y los tres contadores. Desaparece el 18 px de las cifras de stock. El verde se calla: el
  color de la cifra y el texto de estado solo aparecen en ámbar y rojo; la marca y la barra ya lo dicen. En la Central,
  «Sin tope» deja de ser lo más grande de la tarjeta.
- Los contadores (en camino, por salir en 4 h, entregados en 4 h) son botones con las mismas celdas que los totales de
  Resumen (reposo, hover y «elegido» con borde azul y anillo de 1 px, esquinas completas); los que valen 0 se apagan y
  no se pulsan. Pulsar uno despliega bajo la tarjeta las unidades que lo explican, ordenadas por hora, con la silueta de
  su tipo (auto, moto o bicicleta), paquetes, envíos, destino y «en 15 min», y las resalta en el mapa con el mismo foco
  y la misma píldora «Resaltado: …» de los totales (`FocoOperacion` con `tipo: 'envios'`; Esc lo quita). Una lista
  desplegada a la vez; muestra hasta 4 unidades y «Ver las N unidades y M envíos» abre el detalle del almacén ya en esa
  lista (`SeleccionPanel` de almacén con `vista`).
- Línea «Próxima salida 14:35 · A-07 · en 15 min» en las tarjetas con una unidad por salir; es un atajo a esa lista.
- La flecha `›` sigue siendo la columna de 28 px de Pedidos y Flota. `SiluetaUnidad` se comparte con el detalle del pedido.
- No se muestra ninguna proyección de stock («quedarían N») porque la API no dice si el stock baja al salir la unidad.

### Mapa a pantalla completa en Operación y en la corrida de Simulación (web)

- Botón «Pantalla completa» junto a «Solo mapa», el mismo en los dos módulos (`BotonPantallaCompleta`); en Operación
  también la tecla **P** (se desactiva con el resto de atajos de una tecla y figura en la ayuda). Esc o el mismo botón
  salen. Se amplía el módulo con su panel y sus avisos; en Simulación, también la franja con pausa, velocidad y Detener,
  y los relojes pasan de la barra superior (que no se ve) a una línea bajo la franja.
- `usePantallaCompleta`: pantalla completa real del navegador sobre el contenedor del módulo, sincronizada con
  `fullscreenchange`. Sin la API (iPhone) o si el navegador la rechaza, el módulo se amplía por CSS (`fixed inset-0`,
  sobre la barra superior y bajo los diálogos); Esc lo cierra como a cualquier capa.
- `useRaizDeVentanas`: lo que flota fuera del módulo no se ve en pantalla completa, así que los rangos del semáforo, el
  registro de avería y de bloqueo, el reporte de cierre y el aviso con «Deshacer» se montan en el elemento ampliado
  (o en `body` si no hay). Una prueba falla si aparece un `createPortal` nuevo hacia `document.body`.
  El botón cambia de nombre al activarse («Salir de pantalla completa») y no lleva `aria-pressed`.

### Barra lateral de Operación: nombres, un solo filtro, clic coherente y líneas delgadas (web)

- Nombres: la pestaña «Estado» pasa a **Resumen** (con `LayoutDashboard`) y «Bitácora» a **Eventos** (`Activity`); el
  botón de la barra superior que registra pedidos usa `PackagePlus` para no repetir el ícono de la lista. Los ids
  internos no cambian.
- Un solo componente de filtros (`ui/Filtros.tsx`): chips con ✓ y cantidad (se oculta con 0), segmentados, orden y
  buscador a la misma altura (24 px; 36 px en celular) y un solo estilo de «seleccionado». Se quitan los accesos
  rápidos duplicados de Pedidos y Flota: los chips ya traen la cantidad. Los radios de la búsqueda por tiempo dicen
  «Hacia el destino» / «Desde el origen» y la frase se arma con la magnitud elegida.
- Clic: en todas las listas, tocar la fila la resalta y la centra en el mapa; la flecha `›` abre el detalle. Un solo
  pie de lista lo dice: «Clic: ver en el mapa · › abre el detalle».
- Líneas de avance de 4 px (`BarraAvance`) en Flota, Almacenes y los detalles; antes había barras de 8 a 12 px.
- Microcopy: «Volver a Resumen»; «Pausar» / «Reanudar · N nuevos» en Eventos; salida con acción cuando un filtro no
  deja resultados; títulos con cifra («Stock de los almacenes · N/M paq.»).

### Avisos y snackbars: una forma por clase, cerrar unificado y mejor lectura (web)

- Tres formas, una por clase de mensaje: el snackbar (evento), la tarjeta `Aviso flotante` (estado que pide
  atención) y la píldora neutra (modo de la vista). Las averías pasan de píldora a tarjeta ámbar con el mismo
  tono que el aviso de conexión, y el motivo se ve en una segunda línea (antes solo en el tooltip). «Ver
  diagnóstico del colapso» deja de tener forma de píldora: es un botón.
- `BotonCerrar` único: ícono `X` en vez del carácter `✕`, misma forma y tamaño (40 px en celular), con la etiqueta
  de lo que cierra. `Aviso` admite `flotante`, `marca`, `onCerrar` y `etiquetaCerrar`; los cuatro avisos del mapa
  dejaron de repetir clases a mano.
- Snackbar: se detiene con el puntero o el foco encima; dura 12 s si trae acción («Deshacer»); un error no se
  cierra solo y va a una región `role="alert"`; una confirmación no desplaza a un aviso con acción (hace cola) y un
  error sí. El ícono va en un círculo de tono, que cumple el contraste de 3:1 en los dos temas (antes ✓ y ⚠
  quedaban en 2,3:1 y 2,6:1 en el oscuro). Entra con una subida corta que respeta «reducir movimiento». Los errores
  técnicos («Error 500», «Failed to fetch») se cambian por un texto que dice qué hacer.
- Lectores de pantalla: los avisos del mapa ya no llevan su propio `role="status"` (una región que se monta con su
  contenido suele no leerse). Dicen una frase corta a una región `aria-live` fija del mapa, sin el contador de
  segundos.
- Microcopy: «Sin conexión · último dato hace 54 s · reintentando»; «Ver críticos» y «Cerrar aviso de críticos» en
  lugar de «Ver» y «Descartar aviso»; los snackbars sin punto final y en participio («Valores por defecto
  restablecidos», «Operación día a día reiniciada con los parámetros vigentes»). Sin cambio: «replanificado en N ms»
  en la subida de pedidos, porque el tiempo de cómputo es parte del criterio CPA-055.
- Teclado: Ctrl+Z (⌘Z) ejecuta el «Deshacer» de una avería recién registrada mientras se ve el aviso, sin tener que
  llegar con Tab hasta el final de la página. No actúa sobre un campo de texto y figura en la ayuda de Operación.
- El snackbar también sale animado (baja y se desvanece en 150 ms); con «reducir movimiento» se quita al instante.
- Documentado en `docs/design-system.md` («Avisos: tres formas») y `docs/propuesta-unificacion-ui.md` §2.5.

### Mapa: el zoom ya no manda la vista a otra parte (web)

- Al llegar al tope de zoom (o al mínimo) la vista saltaba hasta ~850 px lejos del cursor, porque el desplazamiento se
  calculaba con la escala pedida y no con la que quedaba tras el límite. Ahora el punto bajo el cursor se mantiene
  y, en el tope, seguir acercando no mueve la vista.
- Los botones «Acercar» y «Alejar» y las teclas `+` y `-` acercan hacia el centro de lo que se ve. Con el panel
  derecho abierto acercaban hacia el centro del contenedor entero, que queda bajo el panel, y el mapa se corría.
- Sin cambio: mientras la malla es más angosta o baja que el lienzo, el zoom la sigue centrando en ese eje para no
  dejar espacio vacío (el punto bajo el cursor se desliza hasta unos 60 px por paso hasta que la malla llena el área).
- Al seleccionar algo desde el buscador, el detalle o «Seguir en el mapa», el mapa se centra con un zoom relativo: 1,8
  veces la vista completa, igual en cualquier pantalla, y nunca baja el que ya tenías. Un objeto cercano al borde se
  acerca solo lo que hace falta para quedar al centro, con tope de 3 veces la vista completa (antes el zoom y el tope
  eran px/km fijos y variaban con el tamaño de la ventana). En seguimiento el zoom no se va acumulando.
- El marcador de «entregando» se separa de la unidad según el radio del marcador (antes un valor estimado de 16 px).
- Acceso por teclado a los objetos del mapa: con el mapa enfocado, Intro activa el modo de objetos y Tab recorre
  unidades, destinos, almacenes y marcadores de grupo. Cada uno se anuncia con su nombre y estado (los del tooltip),
  Intro o Espacio lo selecciona, y Esc o sacar el foco del mapa vuelve al modo normal.

### Mapa: almacenes con el nivel de stock en todo el ícono y rótulo en dos líneas (web)

- El almacén intermedio se llena por completo según su stock: todo el interior de la silueta es el medidor, de abajo
  hacia arriba, y lleno queda del color del semáforo. Antes solo se llenaba una franja baja. La leyenda dice
  «relleno = stock» y la ilustración del login usa el mismo ícono.
- El rótulo de un almacén con stock pasa a dos líneas, el nombre y debajo el porcentaje (`Interm. 1` / `40 %`), y ocupa
  unos 60 px de ancho en vez de más de 100. Al ubicarlo se cuida que ninguna de las dos líneas tape una unidad.
- Rótulos más chicos: el nombre del almacén baja de 13 a 12 px y su porcentaje de 12 a 11 px; el código de cada
  unidad baja de 12 a 11 px. La regla de letra mínima del mapa (12 px) admite ahora estos rótulos de 11 px.
- El destino de un pedido ya no es un pin sino un círculo centrado en su punto de llegada: las rutas terminan en su
  centro y, al seleccionarlo, el anillo es concéntrico. Conserva el color y la marca de la holgura (cuadrado,
  triángulo, círculo o «!» en el crítico). Cambia también en la leyenda, la lista de atención y los minimapas de
  pedidos. Alternativas en `docs/prototipos/iconos-destino.html`.
- El ámbar del semáforo pasa de `#B45309` (naranja oscuro, casi marrón) a un ámbar más dorado en dos tonos del mismo
  matiz: `#C77700` en íconos, bordes y rellenos (3,46:1 sobre blanco) y `#A16207` en texto (4,92:1). Comparación en
  `docs/prototipos/ambar.html`.
- Prototipos de comparación en `docs/prototipos/iconos-almacen.html` y `iconos-almacen-central.html`.

### Simulación: subida de archivos por cola, una fila por archivo (API y web)

- Pedidos, bloqueos y mantenimiento se arrastran a la zona o se eligen (también una carpeta, que toma solo los
  archivos del tipo y avisa de los demás). Cada archivo tiene su fila con su estado (en cola, guardando, listo, con
  error), un resumen anunciado a lectores de pantalla («12 de 60 listos · 1 con error») y botones para quitar o
  reintentar uno solo, o «Quitar todos».
- La subida corre en segundo plano: el primer archivo crea el lote y los demás suben de tres en tres; un error en un
  archivo no frena a los otros. El formulario sigue usable y «Ejecutar simulación» solo se bloquea mientras haya
  archivos sin terminar o con error.
- Nuevos `DELETE /api/archivos/pedidos/{lote}?mes=`, `/archivos/bloqueos/{lote}?mes=` y
  `/archivos/mantenimiento/{lote}?archivo=` (204) para quitar un archivo de un lote que aún no usa ninguna simulación.
- Validar un archivo de un lote ya no recorre el lote: el costo dejó de crecer con los meses subidos. El tiempo de
  inserción en MySQL 8 (medida en un contenedor aparte): 462 ms por archivo en promedio, ~1 s los de 17 mil líneas; detalle
  en el documento de diseño.

### Mapa: las unidades que coinciden ya no se tapan entre sí (web)

- Las unidades que quedan juntas en pantalla se abren una al lado de otra, vayan o no en el mismo sentido;
  antes solo se separaban las que avanzaban igual y el resto se encimaba.
- Desde cinco unidades juntas (p. ej. una salida masiva de un almacén) el mapa dibuja un solo marcador con el
  número y el color de la peor situación (avería, o la carga más alta). Con un clic se abren en abanico, cada
  una con su código y su línea guía; otro clic, `Esc` o un toque en el fondo las vuelve a juntar. Elegir una
  unidad del marcador lo mantiene abierto, y el tooltip resume cuántas hay, de qué tipo y su peor situación.
- En un abanico pegado al borde del mapa, los rótulos van hacia el lado que tiene lugar y no se salen.
- Las rutas de las unidades de un marcador cerrado quedan de fondo hasta que se abre.
- La unidad con el cursor encima se dibuja al frente (la seleccionada sigue por encima de todas).
- El tooltip de un almacén indica cuántas unidades están saliendo de él en ese momento.
- Campos numéricos de «Registrar pedido»: un solo marco de foco, no dos.

### Averías: respuesta «APLICADA» y replanificación inmediata (API y web)

- `POST /api/ejecuciones/{id}/averias` responde `estado: APLICADA` cuando la avería es para ahora y la ejecución
  corre (la unidad ya figura averiada), y `PROGRAMADA` si espera su instante. La web ya no la trata como pendiente,
  así que no ofrece «Deshacer» sobre una avería que ya no se puede deshacer.
- Al aplicar una avería «ahora», la cola de pedidos se replanifica un minuto simulado después, igual que con un
  pedido nuevo, sin esperar al siguiente Sa.

### Bitácora sin replanificaciones vacías (web)

- La bitácora de Operación ya no muestra las replanificaciones que no hicieron salir a ninguna unidad
  ("0 unidades despachadas"). El planificador sigue corriendo igual; solo se ocultan esas entradas en la web.

### Día a día: las unidades ya no aparecen en otro almacén antes de salir

- Causa (prueba OpeDiaDia): cada pedido registrado en un minuto que ya tuvo su paso se planificaba en el acto en
  `ultimoInstante + 1`. Con varios registros por minuto el núcleo se adelantaba al reloj visible (unos 14 min con 4
  registradores cada 20 s), y una unidad despachada para un minuto que el reloj aún no alcanzaba se dibujaba en su
  almacén de destino hasta su hora de salida.
- `MotorEjecucion.replanificarAhora`: si el minuto ya tuvo su paso, el registro deja agendado un paso con
  planificación para el minuto siguiente y lo corre el tick cuando el reloj llega ahí. Los registros de un mismo
  minuto se planifican juntos, como mucho un minuto después; la respuesta trae `replanifico = false`. El Sa
  periódico no cambia. Un paso de avería, que no planifica, no consume ese paso agendado.
- Los bloqueos en vivo siguen re-trazando en el acto (`replanificarSinDiferir`): deben informar cuántas unidades
  rodean el bloqueo y se registran en una sola llamada.
- `ConstructorInstantanea.ubicacionFueraDeTramo`: una unidad en tránsito que aún no sale se dibuja en su punto de
  partida, no en su almacén de destino.
- Web: los avisos de registro dicen «entra en la próxima planificación» cuando el pedido no se planificó en el acto.
- Pruebas: `MotorEjecucionTest` (registro en un minuto con paso y tres registros en el mismo minuto: ninguna unidad
  sale después del reloj), `ConstructorInstantaneaTest` (antes de salir y al terminar) e `IntegracionPedidosTest`
  con reloj controlable.

### Averías: la de «ahora» se aplica al registrarla

- Antes, una avería registrada para «ahora» quedaba en la agenda del motor hasta su siguiente salto Sc (o hasta el
  minuto siguiente si un paso ya había caído en el actual), y el diálogo avisaba «se aplica en los próximos minutos».
  Ahora `MotorEjecucion.programarAveria` la aplica en el mismo registro, como un pedido nuevo: la unidad figura
  averiada en la instantánea que se difunde y su carga queda reparada, sin replanificar la cola.
- Las programadas para un instante futuro, o registradas con la ejecución pausada, siguen esperando en la agenda y
  se pueden deshacer. Una avería de «ahora» ya no se puede deshacer, porque se aplicó al registrarla.

### Se elimina la pestaña Métricas

- Cuatro de sus cinco bloques repetían lo que ya muestra Operación (cumplimiento, unidades en ruta, flota por tipo,
  pedidos por holgura y stock por almacén). Los dos datos propios que le sirven al operador pasaron a la pestaña
  Resumen del panel de Operación: «Tiempo promedio de entrega» y «Distancia recorrida». Las planificaciones y el
  tiempo de cómputo siguen en el informe de cada simulación. Un enlace viejo `?tab=metricas` abre Operación.

### Rangos del semáforo por simulación y nuevo flujo de Simulación (API y web)

- Cada simulación lleva sus propios rangos del semáforo. `POST /api/ejecuciones` acepta `rangosSemaforo` (misma
  forma y validación que los globales); sin él, la API copia los globales vigentes. Quedan guardados con la
  ejecución (nodo `semaforo` de `parametros`, sin migración), `RespuestaEjecucion.rangosSemaforo` los devuelve y
  el motor los usa para la holgura y el stock de esa corrida. Cambiar los globales después no la altera. El día
  a día sigue con los globales.
- Formulario de "Nueva simulación" reorganizado en dos columnas, con la sección "06 Semáforos" (editor de
  umbrales con vista previa en bandas, "Personalizar rangos" y "Volver a los globales") y un panel de
  preparación que lista lo que falta y la duración estimada.
- La entrada de Simulación es ahora una lista de simulaciones con búsqueda, filtro por estado, aviso de las
  corridas vivas y "Duplicar configuración"; el formulario se abre con "Nueva simulación".
- Durante una simulación la leyenda del mapa muestra los rangos de esa corrida y no ofrece editar los globales,
  que se cambian en Configuración.

### Corregido: registro de averías en el día a día

- La avería se aplicaba, pero la API respondía 500 y la web mostraba "No se pudo registrar la avería": se guardaba
  con el id en memoria (`dia-a-dia`) y la clave foránea de la tabla `averia` exige la fila del mes
  (`dia-a-dia-AAAAMM`). Ahora se guarda con la fila del mes, y la cancelación la busca por ese mismo id.

### Día a día: pedidos por archivo (API y web)

- `POST /api/pedidos/archivo` registra en el día a día todos los pedidos de un archivo con el formato del curso
  (`ddDhhHmmM:x,y,cliente,cantidad,plazoHoras`). Todos entran con la hora actual del reloj, sin importar la marca de
  tiempo de cada línea, y se guardan como pedidos manuales. Las líneas pasan las mismas reglas que el registro
  manual. Si una es inválida no se registra ninguna y se devuelven los errores por línea. Antes la subida de pedidos
  solo servía para simulaciones.
- `MotorEjecucion.registrarPedidos` agrega todos los pedidos y replanifica una sola vez: un archivo de 16 pedidos
  corre el planificador una vez, no 16.
- Web: botón "Subir archivo" en la cola de Pedidos.

### Día a día: registro de bloqueos a mano y por archivo (núcleo, API, web e infraestructura)

- `POST /api/bloqueos` registra un bloqueo a mano (vigencia en fecha y hora, vértices de la polilínea) y
  `POST /api/bloqueos/archivo` registra todas las líneas de un `bloqueo.AAAAMM.txt`, con los días contados desde el
  inicio del mes en curso. Si una línea es inválida no se registra ninguna. Antes el día a día solo leía los
  bloqueos de la carpeta `APP_DATOS_BLOQUEOS` al arrancar.
- El registro replanifica en el acto. En el núcleo, `SimulacionEnCurso.agregarBloqueos` re-traza desde su posición
  las unidades en ruta cuyo camino pendiente cruza el bloqueo: mismas entregas y mismo almacén, otro camino
  (`ResultadoPaso.getRutasRecalculadas()`). Antes una unidad ya en camino no veía un bloqueo nuevo.
- Los bloqueos se guardan en la tabla `bloqueo` con el lote `dia-a-dia` y un reinicio de la API los recupera.
  `limpiar-dia-a-dia.sh` también los borra.
- Eventos STOMP `BLOQUEO_REGISTRADO` y `RUTA_RECALCULADA`; hito "Ruta recalculada por bloqueo" en los pedidos.
- Web: "+ Registrar bloqueo" en la pestaña Estado de Operación (sección "Bloqueos activos", visible en el día a día
  aunque no haya bloqueos), con las pestañas "A mano" y "Desde archivo".

### Desvío de unidades en ruta hacia pedidos urgentes (núcleo, API y web)

- Nuevo `GestorDesvio` (fuera del GA/IACO, como el trasbordo): si un pedido de la cola queda sin cobertura de la
  flota libre, una o más unidades en ruta lo entregan con su carga a bordo y ceden entregas de plazo holgado, que
  vuelven a planificarse. Solo se cede una entrega si su hora límite supera a la del pedido urgente en al menos
  120 min y, saliendo de nuevo en el ciclo siguiente, aún le sobran 120 min. Un pedido se cubre entero o no se
  desvía ninguna unidad. Lo que se queda a bordo y llegaba a tiempo sigue llegando a tiempo.
- La cobertura de la flota libre se calcula repartiéndola entre los pedidos por hora límite. Antes cada pedido se
  evaluaba contra toda la flota libre y las mismas motos parecían cubrirlos a todos.
- Activo por defecto en todos los escenarios (`Orquestador.fijarDesvioEnRuta(false)` lo apaga).
  `ResultadoPaso.getDesvios()`, contadores `pedidosDesviados` y `unidadesDesviadas` en `ResultadoSimulacion`.
- API: evento STOMP `DESVIO` e hitos "Despachado por desvío", "Cedido por desvío" y "Ruta recalculada por desvío".
  Web: el evento aparece en la bitácora.
- Las dos rondas de la prueba OpeDiaDia, reproducidas en el núcleo (`OrquestadorDesvioTest`): 11 de 16 pedidos
  urgentes llegaban tarde; con el desvío, ninguno, y los pedidos de 36 h cedidos se reentregan a tiempo.

### Día a día: tabla de envíos limpia (API e infraestructura)

- La API ya no carga los archivos de ventas del curso al arrancar (`CargaPedidosSistema` eliminada) y el día a día
  opera solo con los pedidos registrados en la operación. Se quita la propiedad `paqtracker.datos.ventas`
  (`APP_DATOS_VENTAS`).
- Migración V12: borra los pedidos que la carga anterior dejó en la base (`origen = 'ARCHIVO_SISTEMA'`).
- El despliegue no lleva las ventas al servidor: `desplegar.sh` ya no las copia y `.dockerignore` las excluye de la
  imagen.
- Nuevo `paqtracker-infra/scripts/limpiar-dia-a-dia.sh`: respalda la base, borra los pedidos registrados, sus
  averías y el registro del día a día, y reinicia la API (prueba OpeDiaDia: "la tabla de envíos debe estar
  limpia").
- Pendiente: el día a día aún lee los bloqueos de la carpeta configurada y el plan de mantenimiento del sistema.

### Simulaciones: solo con los archivos subidos (API)

- La simulación de periodo y la de colapso toman los pedidos **solo** del lote subido para la corrida: exigen el
  archivo de ventas (400 sin lote) y un mes que el lote no trae no tiene pedidos. Antes completaban con los pedidos
  del sistema (`lote = 'SISTEMA'`), que provienen de los archivos del curso.
- Sin lote de bloqueos la simulación no tiene bloqueos; ya no lee la carpeta `APP_DATOS_BLOQUEOS` (que queda solo
  para el día a día).
- Se elimina `AlmacenArchivosLocal` (guardado de bloqueos como archivo), sin uso desde que los bloqueos van a la
  base, y `PuertoPedidos.mesesDelSistema`.
- Pendiente para el día a día: la carga automática de ventas y del plan de mantenimiento al arrancar, los valores
  por defecto que apuntan a `datos/` y la copia de `datos/` en el Dockerfile y `desplegar.sh`.

### Simulación: relojes en la barra superior y una sola franja (web)

- Los dos pares de tiempos (fecha-hora simulada con su transcurrido, fecha-hora real con su transcurrido / restante)
  pasan a la barra superior, como los relojes de Operación; la fila de tarjetas desaparece y el mapa gana ~55 px
  de alto. Tamaños con tokens de la escala (18 · 14 · 13 · 11 px); sin hueco en la barra (celular) van en línea.
- La franja de la corrida es una sola línea de 44 px: regreso al listado ("‹ Simulaciones", antes el botón "Otras
  simulaciones"), título y estado, **pausar / reanudar** (usa `/pausar` e `/iniciar` de la API; nuevo estado
  "Pausada"), avance con % , detalle (ⓘ), velocidad y "Detener" al extremo.
- El cursor del avance ya no lleva rótulo propio, que se pisaba con el rótulo "D5" al final de la corrida.
- Pendiente (necesita historial de instantáneas en el servidor): revisar instantes anteriores de la corrida.

### Almacenes intermedios: sin unidades varadas (planificador)

- Una unidad solo vuelve a un intermedio si su stock proyectado alcanza para llenarla; antes bastaba con que fuera
  positivo y la unidad quedaba varada sin carga hasta la recarga de medianoche (`Reparador.esRetornoValido`, que
  también usan la mutación de destino y el despacho directo).
- La construcción golosa ya no agrupa en un intermedio las entregas que su stock no cubre: salen del central en vez
  de ir a la cola de espera, y el stock escaso queda para las más urgentes.
- Una unidad libre en un intermedio cuyo stock ya no la llena vuelve en vacío al central
  (`Orquestador.reposicionarVaradas`), salvo que la recarga llegue antes que ella. Los km en vacío entran en la
  distancia total y se informan aparte.
- Con `ventas.v20261126` (GA, semilla 1), la corrida continua desde ene-2026 ya no colapsa el 7-dic-2027 y cierra
  2027 sin incumplimientos; enero de 2029 pasa de colapsar el día 3 al día 21.

### Sin barras inferiores (web)

- Pedidos y Métricas ya no llevan la barra inferior con totales, antigüedad del dato y versión; la conexión la
  sigue diciendo la barra superior y la versión se ve en el login.

### Panel del mapa: botón de ocultar sobrio (web)

- La solapa curva con "Ocultar" en vertical pasa a un botón pequeño con una flecha, igual al resto de controles.

### Simulación: el mismo diseño que Operación (web)

- Mapa como hoja blanca sobre azul, limitado a la ciudad y sin ejes, claro en los dos temas y con los controles
  en los márgenes.
- Las franjas se compactan: título, estado y acciones arriba; tiempos y avance en una línea. Sin barra inferior ni
  versión; el dato atrasado o sin conexión se avisa sobre el mapa. A 1366 × 768 la ciudad ocupa un 80 % más.
- La barra de pestañas y el panel son los de Operación (Estado reúne Resumen e Incidencias); se quitan los
  indicadores y la píldora de riesgo que repetían sobre el mapa.
- El diagnóstico del colapso ocupa la zona del panel y su texto se recorre con el teclado.
- En celular ya no se enciman el encabezado ni los controles.

### Operación: la ciudad como hoja blanca sobre azul (web)

- El mapa ya no tiene contorno oscuro ni fondo gris: la ciudad es una hoja blanca con un filete azul claro sobre un
  azul muy pálido; en tema oscuro, una sola hoja blanca sobre el fondo.
- La cuadrícula usa un azul claro; averías (4,95:1) y bloqueos (3,61:1) contrastan un poco más sobre las calles.

### Operación: buscador completo, ícono de Eventos y versión (web)

- El buscador del mapa muestra entero "Pedido, unidad o almacén"; si hace falta, la ciudad se corre sin achicarse.
- El ícono de Eventos mide lo mismo que los demás.
- Operación ya no muestra la versión ni el commit; siguen en Pedidos, Métricas y el login.

### Operación: el mapa llena su columna y los controles no lo tapan (web)

- El mapa es un solo recuadro: al acercar usa todo el ancho libre (un 30 % más con el panel cerrado).
- Los controles van en los márgenes que deja la ciudad: con su nombre si hay espacio y, si no, como íconos en un
  carril a cada lado; el buscador se abre al pulsarlo o con `/`. Ninguno tapa la ciudad al 100 %.
- El panel cede ancho antes de achicar la ciudad (a 1366 px mide 330).

### Operación: barra de pestañas alineada con el sistema (web)

- Íconos de línea del sistema de diseño dentro de los anillos; Estado usa el mismo anillo que las demás pestañas,
  repartido por tipo de asunto urgente.
- Una sola línea bajo cada cifra en la barra cerrada, con la hora de Eventos hasta el minuto; Eventos va separado.
- La pestaña activa se marca con fondo y borde azul; el ámbar del anillo de Pedidos tiene más contraste.
- En Estado, lo que requiere atención va antes de los totales.
- Prototipo de las variantes evaluadas en `docs/prototipos/barra-lateral-variantes.html` (se eligió la D).

### Operación y barra superior: pendientes de la revisión de diseño (web)

- Barra superior: bajo 1280 px los módulos quedan como íconos (con nombre para el lector de pantalla y al
  pasar el mouse); en celular van en un menú junto con el tema y Salir. La pestaña activa se lee también en
  tema oscuro.
- Estado muestra la cifra de urgentes como contador, no como un anillo siempre lleno; su insignia usa las
  mismas marcas del semáforo (cuadrado, triángulo, círculo).
- El refrigerio va en gris: el naranja queda para lo que pide atención.
- El buscador del mapa muestra el foco y la pantalla tiene su encabezado de nivel 1.
- En celular la ciudad queda entre el buscador y los controles, sin que la cubran.

### Operación: revisión de diseño, tanda 4 — pulido (web)

- Celular: el mapa usa todo el alto libre, los controles van en fila y miden 44 px, igual que la flecha de
  cada fila de las listas. Con pantalla baja (apaisado) la barra cerrada se compacta y muestra sus 5 pestañas.
- Rutas con más contraste: recorrido `#7B8AA1` y pendiente `#5B6B84` (3:1 o más). Vale también en Simulación.
- Operación y el mapa no usan letra menor de 12 px; el número de avería pasa a 11 px, peso 600.
- `docs/design-system.md` al día: color de las unidades por carga, rutas, espaciado y tipografía.

### Operación: revisión de diseño, tanda 3 — usabilidad (web)

- Al abrir un detalle con el teclado el foco va a su título, y al volver (o con `Esc`) regresa a la fila.
- Estado lista los **bloqueos activos** (plegados, con su hora de fin); al elegir uno se centra en el mapa.
- La barra cerrada nombra el almacén intermedio más bajo cuando está peor que el conjunto.
- Elegir una fila de Pedidos, Flota o Almacenes ya no acerca el mapa: solo lo desplaza si el objeto quedó
  fuera de la vista. "Centrar en el mapa" sigue acercando.
- La leyenda muestra completas sus explicaciones.

### Operación: revisión de diseño, tanda 2 — visibilidad y accesibilidad (web)

- Bajo 1280 px, con el panel abierto, el mapa, sus controles y sus avisos usan la parte libre: ya no quedan
  bajo el panel.
- La holgura no depende solo del color: pines y puntos de lista llevan cuadrado, triángulo o círculo / "!"
  (también en Pedidos).
- Estado: las tres casillas de holgura miden lo mismo y un nivel sin pedidos va en gris, no en rojo.

### Operación: revisión de diseño, tanda 1 — claridad y rúbrica (web)

- E11: en Flota los rangos de km quedan siempre a la vista; el resto sigue tras "Filtrar lista".
- C22/C28: las cargas de las unidades y el stock de los almacenes buscan un sitio libre en el mapa; ninguna
  cifra se oculta.
- Textos con un solo nombre por concepto: "paq.", "Unidad asignada", "Posición", "críticos", "unidades en el
  mapa", "Sin unidad · límite mañana 02:23". La operación día a día ya no dice "minutos simulados".
- Estado desglosa los urgentes y la barra cerrada dice que el porcentaje de Flota es de carga.
- Evidencias de la autoevaluación (hoja del responsable del visualizador) apuntan a los componentes vigentes.

### Operación: mapa y un solo panel (web)

- El **mapa** y un solo panel a la derecha: **Estado, Pedidos, Flota, Almacenes y Eventos**. Arranca cerrado;
  `F` deja solo el mapa. Cada pestaña muestra su cifra con un anillo, abierto o cerrado, con íconos nuevos.
- **Estado** reúne los totales (holgura, estado, unidades, cumplimiento) y lo que requiere atención: averías
  activas, stock bajo, pedidos críticos y avisos plegados. Reemplaza a la pestaña Incidencias; los enlaces
  anteriores siguen funcionando.
- El mapa conserva la proporción 70:50 y llena el alto. Bajo 1280 px el panel flota sobre el mapa.
- Cada total abre su lista filtrada y resalta en el mapa lo que cuenta. Pedidos suma los filtros
  Críticos, Ajustados y Holgados (también en Simulación).
- Los críticos nuevos y el dato atrasado o sin conexión se avisan sobre el mapa.
- Operación ya no lleva barra inferior: la versión y el commit van en la esquina del mapa.
- Atajos `]`, `1`–`5` y `F`; los de una tecla se pueden desactivar desde la ayuda.
- La pestaña "Bitácora" pasa a llamarse "Eventos". La barra superior no cambia.
- El mapa de Operación usa lienzo claro también en tema oscuro; el de Simulación no cambia.
- Al abrir o cerrar el panel con el teclado, el foco se queda en la misma zona.
- El panel no recorta sus textos. En Flota y Pedidos los filtros se abren con "Filtrar lista"; Flota dice la
  saturación y ya no repite las averías.
- Sin pedidos pendientes, un aviso lo explica y ofrece **Registrar pedido**.
- El mapa de Operación muestra solo la ciudad de 70 × 50 km, con su borde visible; la cuadrícula ya no
  sigue fuera de ella.
- Íconos de pedidos y almacenes más pequeños (75 %), con un área de clic de 24 px; bloqueos con línea y aspa
  más delgadas. Vale también en Simulación.
- Autos, motos y bicicletas se dibujan vistos desde arriba y giran con la calle, en todas las pantallas.
- El panel se oculta con una solapa que dice "Ocultar" (en celular, con un botón dentro). Queda pegado al borde,
  sin huecos: mide entre 320 y 360 px abierto y 84 px cerrado.
- La lista no repite el nombre de la pestaña. Almacenes ya no repite el tipo ni "Sin tope".
- El almacén intermedio es **verde cuando está lleno y rojo cuando está bajo o vacío** (antes, rojo = lleno),
  con los cortes de la alerta de stock bajo (20 % / 50 %). "Configurar rangos" tiene un solo grupo para su
  stock y desaparece el aviso "Casi lleno" de almacén.

### Rendimiento de la malla, despacho ante estrés y correcciones (núcleo y API)

Sale del análisis de rendimiento y de las pruebas de estrés del 12-11-2026 (meses reales hasta el colapso y
35 escenarios sintéticos de 7 días). No cambia la función objetivo, sus pesos ni los parámetros calibrados
del GA.

**Rendimiento (mismos resultados, Ta entre 14 y 40 veces menor)**
- El 97 % del tiempo de cómputo estaba en `Malla.distancia`: cada vez que un bloqueo tocaba el rectángulo de
  un tramo se lanzaba una búsqueda en amplitud sobre casi toda la malla, y el planificador repite la misma
  consulta miles de veces por ciclo.
- `MemoDistancias` (nuevo): guarda la distancia de cada consulta (origen, destino, minuto de salida,
  velocidad y grupo de refrigerio) y la devuelve cuando se repite. Tabla de tamaño fijo, unos 3 MB por malla
  con bloqueos.
- La búsqueda en amplitud de `Malla` consulta los bloqueos en una máscara de bits por tramo de tiempo y usa
  una cola de enteros.
- `BusquedaLocal` (2-opt y Or-opt) comprueba primero si el movimiento acorta la ruta y solo entonces la
  recorre con sus tiempos para contar tardanzas.
- Medido con entregas, distancia, fitness acumulado e instante de colapso idénticos antes y después: semana
  real de junio de 2026, Ta promedio de 345 a 8 ms y máximo de 4 467 a 98 ms; 200 pedidos/día con 20
  bloqueos/día, de 1 386 a 33 ms y de 9 359 a 231 ms. Antes el Ta máximo llegaba a superar Sa/k en una
  simulación de 5 días en 30 minutos.

**Mecanismos de despacho (retrasan el colapso)**
- Retención (`FiltroDespacho`, nuevo): una entrega del plan que llegaría fuera de plazo no sale mientras el
  pedido pueda esperar un ciclo y cumplir con la unidad más rápida desde el almacén más cercano. Antes, con
  las unidades rápidas en ruta, el plan la mandaba en una bicicleta que llegaba tarde y declaraba el colapso
  con 13 a 32 unidades libres.
- Rescate de última oportunidad (`Orquestador.despachar`): un pedido que sigue en la cola se despacha fuera
  del plan cuando las unidades libres lo entregan a tiempo saliendo ahora pero ya no en el ciclo siguiente,
  repartido entre varias si no cabe en una (LE-009). Cubre los pedidos de 9 o 10 paquetes, que solo caben en
  un auto y vencían en la cola con motocicletas y bicicletas libres.
- Con los datos reales ya no hay colapso de junio a noviembre de 2026 (107 a 167 pedidos/día; antes caía el
  día 16 de junio). Diciembre de 2026 (227/día) pasa del día 6 al 18 y febrero de 2027 (277/día) del día 2
  al 4. En sintético aguanta 250 pedidos/día (antes colapsaba el día 3), 200/día con todos los plazos a 4 h
  y hasta 6 averías por día.
- Sigue colapsando desde unos 300 pedidos/día (entre 60 y 70 % de los ciclos sin unidades libres), con picos
  de demanda concentrados en 1 o 2 horas y con plazos de 1 h a destinos lejanos. El rescate adelantó unas
  horas el colapso en dos meses ya saturados (diciembre de 2026 y marzo de 2027).

**Correcciones**
- Fragmentos perdidos: `Orquestador.despachar` sacaba el pedido de la cola con cualquier porción despachada
  y el resto no se entregaba nunca (hasta 11 % del producto con pedidos mayores a 24 paquetes, sin que se
  declarara incumplimiento). Ahora el pedido sigue en la cola por la cantidad que falta.
- Tramo sin camino: cuando los bloqueos encerraban un nodo, la malla devolvía `Integer.MAX_VALUE / 4` como
  distancia y el reloj de la ruta se desbordaba (tardanzas absurdas o `IllegalArgumentException` en
  `Tramo`). Ahora devuelve `Malla.DISTANCIA_SIN_CAMINO`, acotado, y la entrega sin camino no se despacha:
  espera en la cola a que se levante el bloqueo.
- `SeguimientoPedidos` (API): un pedido que sale por partes en ciclos distintos se daba por entregado al
  llegar la última parte en camino. Ahora exige que lo entregado cubra su cantidad.

**Pendiente**
- Validar al registrar un pedido (CU-01, CU-02) que su plazo sea alcanzable desde el almacén más cercano.
- Que el planificador conozca cuándo queda libre cada unidad en ruta.
- Prueba propia del cambio en `SeguimientoPedidos`.

### Login con la cuenta del equipo (API y web)
- Pantalla de login. En escritorio es un panel dividido: a la izquierda la ilustración de la operación (malla,
  almacenes, bloqueo y unidades en movimiento) y a la derecha la tarjeta. En celular queda solo la tarjeta.
  Sin sesión, al recargar, cuando la sesión vence o cuando la API responde 401, se vuelve al login. Hay
  botón **Salir** en la barra superior.
- Una sola cuenta compartida, configurada con `APP_USUARIO` y `APP_CLAVE_HASH` (BCrypt). No hay registro ni
  gestión de usuarios. `GeneradorHashClave` genera el hash desde el JAR.
- `GET`, `POST` y `DELETE /api/sesion`. La sesión es un token en memoria que vence a las 12 h
  (`APP_DURACION_SESION`). Tras 5 intentos fallidos seguidos el login se bloquea 30 s.
- La API pide `Authorization: Bearer <token>` en todo `/api/**` salvo `/api/sesion` y `GET /api/ejecuciones`,
  que sigue abierta para la verificación del despliegue (A20). El handshake de `/ws` sigue respondiendo 101
  (A21); STOMP pide el token en el `CONNECT`.
- Sin usar el starter de Spring Security: un filtro propio y `spring-security-crypto` solo para BCrypt. Las
  pruebas existentes corren con `paqtracker.seguridad.activa=false`.

Fase 5 del plan de la rúbrica: configuración del dominio (B02, B04, B07–B09).

### Parámetros del dominio configurables (núcleo y API)
- `ParametrosDominio` (núcleo): ubicación y capacidad de los almacenes, capacidad, velocidad y costo por km de
  cada tipo de unidad y duraciones de las averías (detención tipo 1, permanencia en el sitio, mínimo del
  tipo 3, trasvase). Se valida al construirse: nodo dentro de 70 × 50, sin almacenes repetidos, capacidades y
  velocidades en rango, trasvase más corto que cada detención, tipo 3 ≥ permanencia. `porDefecto()` reproduce
  `ConfiguracionDominio`, así la experimentación no cambia.
- `Vehiculo` lleva su capacidad, velocidad y costo; los tiempos de viaje, el costo y la capacidad máxima del
  fraccionamiento salen de la unidad y no del tipo. `Averia`, `GestorTrasbordo` y `Orquestador` reciben las
  duraciones configuradas.
- `GET`, `PUT` y `DELETE /api/configuracion/parametros` (migración V7, tabla `parametros_dominio`). Cada
  ejecución nueva copia la versión vigente al crearse; las que están en curso no cambian.
- `POST /api/ejecuciones/dia-a-dia/reiniciar`: la operación día a día toma los parámetros vigentes desde el
  minuto actual. Los pedidos registrados a mano se recuperan y se replanifican.
- `GET /api/configuracion/dominio` responde con los parámetros vigentes.

### Avería programada (API y web, B07–B09)
- `POST /api/ejecuciones/{id}/averias` acepta `instanteMs` opcional: la avería se programa para un instante
  futuro del reloj de la ejecución. Responde 400 si ya pasó o cae después del fin. Se puede deshacer hasta
  que se aplica.
- El diálogo "Registrar avería" tiene **Cuándo ocurre**: ahora o programada (fecha y hora al minuto).

### Distancias en km en la lista de unidades (web y API, nivel 5)
- Búsqueda por **minutos o km** al destino inmediato o desde el origen inmediato (E06–E09).
- Filtro permanente por rangos de km al destino: 0–10, 10–20, 20–40 y 40–200 km. Se combina con la búsqueda y
  se recuerda al cerrar el panel (E11).
- Orden por **km por recorrer** y **km recorridos** de la ruta en curso (E16, E17). Cada fila muestra
  "Ruta: recorrió X km · faltan Y km".
- `UnidadEnMapa.distanciaRutaKm`: longitud de la ruta en curso, para calcular lo recorrido.

### Pantalla Configuración (web)
- Pestaña nueva **Configuración**: almacenes (con vista previa en la malla), unidades, averías y acceso a los
  rangos del semáforo. Valida junto al campo con las mismas reglas que la API. Incluye "Restablecer valores
  por defecto" y "Aplicar a la operación día a día", los dos con confirmación.
- El front lee los parámetros vigentes al arrancar y, al cambiarlos, actualiza el mapa, los paneles y las
  duraciones de avería que muestra.

## [0.6.0] — 2026-11-07

Rúbrica de autoevaluación 91.EvaSw para un equipo de 4 (plan en `docs/plan-rubrica-equipo4.md`).

### Fracciones de pedido y ventanas de 4 h (API)
- `SeguimientoPedidos` lleva las **fracciones** de cada pedido: la parte que lleva una unidad, con su almacén de
  origen, salida (puede ser futura), llegada y estado (`PROGRAMADA`, `EN_CAMINO`, `ENTREGADA`, `LIBERADA`). Se
  actualizan en los despachos, las entregas, las averías (liberación y respaldo) y los trasvases.
- `PedidoEnMapa` y `RespuestaPedido` agregan `entregaMs` y `fracciones`.
- La instantánea agrega `entregadosRecientes`: pedidos entregados en las últimas 4 h simuladas.

### Última planificación estable (API, G08–G10)
- El motor guarda una copia inmutable del plan después de cada planificación que termina sin colapso.
- `GET /api/ejecuciones/{id}/plan-estable`: rutas por unidad con sus paradas pendientes y pedidos sin asignar;
  si la ejecución colapsó después, trae el instante y el pedido del colapso. 404 si aún no planificó.

### Panel del mapa (web)
- Pestañas nuevas **Pedidos** (E31, con filtros de 4 h E32/E33) y **Almacenes** (E18, E19). El indicador
  global "Almacenes" abre la lista; "Flota" abre la Flota.
- Detalle del almacén: **En camino**, **Por salir · 4 h** y **Entregados · 4 h** (E20–E22).
- Selección compartida mapa ↔ listas (F01, F05): con una lista abierta, tocar el objeto en el mapa marca su
  fila; un clic en la fila lo resalta y centra en el mapa, y otro clic (o ›) abre el detalle.
- Una **fracción** se puede elegir: resalta solo la ruta de su unidad (F02); el pedido entero resalta todas
  (F03). "‹ Volver" dice adónde vuelve y recorre los detalles anteriores.
- Cola de pedidos: columnas **Salida** y todas las unidades de un pedido fraccionado (también en el CSV).

### Reportes (web)
- "Última planificación estable" en el informe de la simulación (G08) y del colapso (G10).
- "Generar reporte de cierre" en Resumen de la operación día a día, sin detenerla (G09). Exportar CSV e
  imprimir.

### Versión
- La versión del front y el commit del build se ven en el pie de página (A01).
- `docs/diagramas.md`: consumo Sc/Sa, varios navegadores y componentes (A22, A23).

### Registro de averías en el front (CU-13)
- Diálogo "Registrar avería" desde el detalle del vehículo o desde Incidencias:
  - tipo sin valor por defecto, con ejemplo, duración y la reincorporación que estima el
    servidor (`GET /api/ejecuciones/{id}/averias/estimacion`, no registra nada);
  - impacto sobre los pedidos a bordo antes de confirmar;
  - combobox con búsqueda para elegir la unidad en flotas grandes (hasta 150), con las ya
    averiadas o por aplicarse visibles pero no elegibles.
- Deshacer mientras la avería sigue programada: "Cancelar avería" en el detalle y "Deshacer"
  en el aviso (`DELETE /api/ejecuciones/{id}/averias/{averiaId}`; 409 si ya se aplicó).
  Migración V4: columna `averia.cancelada_en`; la avería cancelada queda en la bitácora.
- La instantánea incluye la avería vigente de cada unidad (`UnidadEnMapa.averia`): el detalle
  del vehículo, Incidencias, Flota y el mapa muestran el tipo y cuándo vuelve a operar.
- Bitácora: `UNIDAD_AVERIADA`, `TRASBORDO` y `UNIDAD_REINCORPORADA` con texto propio; un tipo
  de evento desconocido ya no rompe la bitácora.
- Aviso no bloqueante (snackbar) reutilizable; foco atrapado y devuelto al cerrar en los
  diálogos modales.

### Revisión de usabilidad del front (`paqtracker-web`)
- Glosario único (`config/glosario.ts`): holgura Crítico/Ajustado/Holgado, estados de pedido y
  de unidad, plazos y averías con un solo nombre en todas las pantallas.
- Navegación: pestañas Operación, Pedidos, Simulación y Métricas; Incidencias, Flota y
  Bitácora son pestañas del panel lateral del mapa en Operación y en Simulación.
- Mapa: pines y almacenes con la geometría de Figma, tooltip propio por objeto, detalle de
  almacén en el panel, leyenda como panel flotante y barra de escala.
- Flota: los seis estados de unidad del servidor, capacidad desde la API y carga a bordo por
  tipo con el semáforo de carga; el color de los vehículos sigue la carga en toda la interfaz.
- Pedidos: formulario sin valores precargados, "Ubicar en el mapa" que abre y centra el pedido,
  tabla alineada y detalle que se actualiza en vivo.
- Simulación: confirmación al detener, estado "Detenida" y bitácora propia de la corrida.
- Accesibilidad: foco visible, contraste AA, radios nativos, texto seleccionable y tipografía
  única Fira Sans con números tabulares.

### Pruebas del front
- Vitest + Testing Library (`npm test`); el workflow `web.yml` corre las pruebas entre el lint
  y el build.

### Design system
- Logo y favicon; paleta derivada del logo con `tailwind.config.js` como fuente única y
  contrastes WCAG verificados (`docs/design-system.md`). Los componentes aún usan colores fijos:
  su migración a los tokens queda pendiente.

### Averías: trasvase a unidades en ruta y respaldo desde almacén
- El mismo procedimiento para los tres tipos de avería en ruta:
  1. tipo 1: lo que llega a tiempo esperando las 2 h sigue a bordo;
  2. lo demás (y todo lo de tipo 2 y 3) se trasvasa a unidades **en ruta**: prefiltro con
     Manhattan (espacio libre, holgura propia que cubra el desvío, llegada a tiempo) y trazado
     exacto de las 5 que llegan antes. Cada entrega va a la receptora que la entrega antes, solo
     si llega a tiempo y sin dejar tarde las entregas propias de la receptora (LE-041/042);
  3. lo que no se trasvasa sale, si llega a tiempo, en una unidad libre del almacén con stock
     que llegue antes, con producto nuevo;
  4. lo que queda sigue a bordo (tipo 1) o vuelve a la cola del siguiente Sa (tipo 2 y 3).
- El trasvase toma 30 min (`TRASVASE_MINUTOS`, tramo `TRASVASE`) y debe terminar antes de que
  la averiada se vaya: 2 h en tipo 1 y 4 h (traslado al central) en tipo 2 y 3.
- Tipo 2 y 3 ya no devuelven la carga al almacén de origen: va con la unidad al central.
- El paso que dispara una avería en vivo ya no replanifica la cola; esta espera al siguiente Sa.
- Las unidades libres en almacén ya no son receptoras de trasbordo: las reemplaza el respaldo.
- Seguimiento de pedidos: hitos `Trasvasado`, `Desvio por trasvase` y `Respaldo por averia`;
  el evento `UNIDAD_AVERIADA` agrega `pedidosRespaldados` y `unidadesRespaldo`.

### Front conectado a la API (`paqtracker-web`)
- Los mocks se reemplazan por datos en vivo:
  - capa `services/` (cliente REST, cliente STOMP único con re-suscripción, adaptador de la
    instantánea a los modelos de vista);
  - hooks `useEstadoEjecucion`, `useRelojSimulado`, `useDatosOperacion`, `useColaPedidos`,
    `useEjecuciones`, `useTrazabilidadPedido`.
- Operación, Pedidos y la barra superior/inferior muestran la operación día a día. Simulación
  crea o abre cualquier simulación del servidor (varios dispositivos ven la misma corrida),
  sube archivos de pedidos y bloqueos validados por la API y permite configurar la flota.
- Movimiento interpolado en el cliente sobre el camino real del tramo en curso; ruta
  restante depurada; relojes simulado y real con tiempo transcurrido; diagnóstico del
  colapso, informe y detalle de pedido con trazabilidad calculados con datos reales.
- Se quitan los controles de velocidad (fuera del alcance de la entrega).
- `docker-compose.yml`: el healthcheck de MySQL hace ping por TCP y la API se reinicia
  si falla. Antes, con una base recién creada, la API arrancaba antes de tiempo y moría.

### Cambiado
- El repositorio pasa a ser un monorepo Maven (POM padre + Maven Wrapper 3.9.12):
  `paqtracker-planificador-nucleo` (Java puro), `paqtracker-api` (Spring Boot 4.0.1,
  esqueleto) y `paqtracker-experimentacion` (CLI, no se despliega). Los archivos se
  movieron con `git mv` y conservan su historial.
- Paquetes renombrados: `servicio` → `simulacion` (núcleo; `SimulacionDinamica` va a
  experimentación), `repositorio` → `lectura`, `experimento` → `experimentacion`.
- Las pruebas corren con Maven (`./mvnw test`); se retira el JUnit standalone de `lib/`.
- `Dockerfile` movido a `paqtracker-api/` (imagen de la API) y `docker-compose.yml`
  raíz con MySQL 8.0 + API. `.env.example` unificado en la raíz.
- `paqtracker-infra/init-db/01-init.sql` ya no crea tablas: el esquema es de Flyway.

- `ContadorEvaluaciones` deja de ser estático: cada simulación crea su contador y lo
  pasa a `PlanificadorGA`/`PlanificadorIACO` (nuevos constructores) y a
  `EvaluadorFitness`. Necesario para correr varias ejecuciones a la vez en la API.
- `Orquestador.simular` es ahora un bucle sobre `SimulacionEnCurso`; los resultados
  son idénticos a los anteriores (verificado en enero 2026, estrés con colapso e IACO).

### Añadido
- CI en `.github/workflows/` (`java.yml`, `web.yml`) con filtros por ruta.
- `simulacion.SimulacionEnCurso` (`Orquestador.iniciar`): simulación que avanza paso a
  paso con un reloj externo, admite pedidos registrados en vivo (`agregarPedido`) y
  devuelve un `ResultadoPaso` con pedidos incorporados, entregas completadas, unidades
  liberadas y despachadas, Ta, fitness y colapso.
- API de operación (`paqtracker-api`), con tres escenarios concurrentes:
  - día a día con reloj real, que arranca solo;
  - simulación de periodo y simulación hasta el colapso, con reloj acelerado.

  Cada ejecución tiene su motor con hilo propio. Difunde por STOMP (`/ws`,
  `/topic/ejecuciones/{id}/estado|eventos`) cada Sc y planifica cada Sa con GA o IACO.
  Incluye CU-01 (con replanificación inmediata, CU-12), CU-02 (validación línea por
  línea), CU-04, CU-15, CU-16, CU-17, CU-25 y la consulta de configuración del dominio.
  Persistencia en MySQL con Flyway (`V1__crear_tablas.sql`).
- Lo que el visualizador necesita para el alcance sem08 (desde la API):
  - **Rutas y movimiento:** camino real de cada tramo, que rodea los bloqueos
    (`Malla.camino`), y ruta restante por unidad.
  - **Relojes:** con tiempo transcurrido simulado y real.
  - **Mapa y KPI:** bloqueos vigentes con su polilínea y eventos de inicio y fin;
    semáforo de inventario; porcentaje de cumplimiento.
  - **Pedidos:** detalle de pedido con trazabilidad.
  - **Archivos:** carga de bloqueos y números de línea inválidos en las importaciones.
- Flota configurable al crear una simulación (LE-019), con códigos de unidad por
  ejecución y migración `V2__agregar_flota_ejecucion.sql`.
- Despliegue en la VM (`paqtracker-infra/`):
  - Nginx como proxy de la SPA, `/api` y `/ws`.
  - Unidad systemd de la API.
  - Script de base y usuario MySQL de permisos mínimos.
  - Script de despliegue idempotente.
- `CargadorPedidos.validar` y `ResultadoValidacion` (errores por línea para CU-02) y
  `RangoFechas.de(LocalDate, LocalDate)`.
- `modelo.Tramo` / `TipoTramo` y `CalculadoraTiempos.trazar`: tramos de cada ruta
  despachada (viaje, servicio y retorno, con salida y llegada) para que el visualizador
  interpole la posición de las unidades. `UnidadEnTransito` guarda origen, salida y tramos.
- `simulacion.ColapsoLogistico`: el colapso guarda el pedido que lo declara, su causa
  (`ENTREGA_TARDIA` o `PLAZO_VENCIDO_SIN_DESPACHO`), la hora límite y, si salió, la llegada
  estimada y la unidad. `ResultadoSimulacion.getColapso()` lo expone y el evento
  `ALERTA_COLAPSO` lo difunde en su `detalle` (LE-067).

### Corregido
- Un pedido que vencía en la cola sin despacharse solo se detectaba al cerrar el horizonte,
  así que la simulación hasta el colapso seguía corriendo después del colapso real. Ahora
  cada paso revisa la cola y declara el colapso en la hora límite del pedido. En las
  corridas de experimentación esto solo puede adelantar `getInstanteColapso()`; el resto de
  las métricas no cambia.
- Las unidades cruzaban bloqueos que empezaban durante el viaje: el camino y la distancia de
  cada tramo se calculaban con los bloqueos vigentes al salir (en octubre 2026, 5 % de los
  tramos de auto, 7 % de moto y 11 % de bicicleta). Como los bloqueos se conocen de antemano,
  `Malla.distancia`/`Malla.camino` reciben ahora la unidad y evalúan cada nodo en el minuto
  en que esta llegaría (velocidad y refrigerio, igual que `CalculadoraTiempos`). Un bloqueo
  que termina antes de que la unidad llegue ya no la desvía. GA e IACO evalúan con la misma
  distancia; la matriz del primer tramo de IACO sigue siendo una estimación en un instante.
  Costo: Ta promedio de 500 a 784 ms en 7 días de octubre 2026 (semilla 1), lejos de
  Sa/k = 10 s; con las semillas 2 a 4 el cumplimiento sigue en 100 %.
- Al subir un archivo de pedidos o bloqueos, si el movimiento del temporal al destino fallaba
  quedaba un `archivo*.tmp` huérfano en la carpeta de datos (llegaron 8 al repositorio).
  `AlmacenArchivosLocal` ahora lo borra, `*.tmp` queda en el `.gitignore` y se retiran los
  que se habían versionado.

## [0.5.0] — 2026-09-18

### Añadido
- Consumo real del stock de los almacenes intermedios: `Almacen.descontar` al
  despachar y `Almacen.recargar` a su capacidad máxima cada día a las 23:59:59
  (`Orquestador.recargarAlmacenes`). El planificador proyecta desde el stock
  disponible del momento y ya no desde el inicial.
- Costo por km por tipo de unidad (`ConfiguracionDominio.COSTO_KM_*`, provisional,
  tomado del banco de pruebas del IACO) y costo total en el informe.
- Medición de Ta por planificación (promedio y máximo) en el informe (LE-059).
- Lectura de `PLANIFICADOR_ALGORITMO`, `PLANIFICADOR_SEMILLA` y
  `PLANIFICADOR_SA_MINUTOS` en `SimulacionDinamica`.
- Pruebas: `AlmacenTest`, `TipoVehiculoTest`, `CalculadoraTiemposTest`,
  `InventarioProyectadoTest`, `EvaluadorFitnessTest`, `MallaTest`.
- Opcion `--detener-en-colapso` y sobrecarga `Orquestador.simular(horizonte,
  detenerEnColapso)` para terminar la ejecucion en el primer incumplimiento
  (CU-17).
- `docs/trazabilidad.md` (exigencias → clases → pruebas), `.gitattributes`
  (LF), `.dockerignore`.

### Corregido
- `util.Malla` reconstruia el conjunto de nodos bloqueados en **cada** consulta
  de distancia, recorriendo la lista completa de bloqueos del horizonte. En una
  corrida de un anio eran 7246 bloqueos recorridos por consulta para descubrir
  que solo uno estaba vigente (16 nodos), y el planificador hace millones de
  consultas por ciclo. Ahora la linea de tiempo se parte en tramos delimitados
  por el inicio y el fin de cada bloqueo, y el conjunto de cada tramo se calcula
  una sola vez. `caminoDirectoBloqueado` tambien recorre lo mas pequeno entre
  los nodos bloqueados y las celdas del rectangulo. Medido: la consulta de
  distancia con el anio cargado pasa de 42,1 us a 0,195 us (216 veces mas
  rapida) y una planificacion de 100 entregas de 45,6 s a 1,6 s (29 veces mas
  rapida), con soluciones identicas.
- El despacho directo de urgentes estimaba la llegada sin la pausa de
  refrigerio introducida en el PR #11. Elegía unidades que parecían llegar a
  tiempo y llegaban tarde por la hora de refrigerio: en enero de 2026 una
  moto llegaba 14 min tarde y se declaraba el colapso el día 2.
  `Orquestador.estimarLlegada` usa ahora `CalendarioTurnos.avanzarConPausa`.

### Cambiado
- Capacidad y velocidad de cada tipo de unidad pasan a `ConfiguracionDominio`;
  `TipoVehiculo` las toma de ahí.
- Java 21: el Dockerfile usa Temurin 21 Alpine con versión fija y usuario no root,
  y los scripts compilan con `--release 21`.
- `.env.example` y `docker-compose.yml` usan los nombres `PLANIFICADOR_*` y la red
  `paqtracker-red`.
- Documentación alineada con las velocidades vigentes (auto 40, moto 25 y bici
  12 km/h) y con el stock real de los almacenes.

## [0.4.0] — 2026-09-16

### Añadido
- `planificador.PlanificadorIACO`, `OperadoresColonia` y `MemoriaFeromonas`: la
  colonia de hormigas IACO v3.0 adaptada al contexto del GA. Implementa
  `AlgoritmoMetaheuristico` y reutiliza `Reparador`, `BusquedaLocal` y
  `EvaluadorFitness` sin modificarlos.
- Opción `--algoritmo ga|iaco` en `SimulacionDinamica`.
- Informe `docs/comparacion_ga_iaco.md` con las diferencias entre ambos
  contextos, los cambios de la adaptación y los resultados comparados.

### Corregido
- Despacho directo de urgentes: si ninguna unidad sola llega a tiempo, el pedido
  se reparte entre varias unidades libres que lleguen todas dentro del plazo. Un
  pedido de 9 paquetes con plazo de 4 h dependía de un único auto libre en el
  almacén más lejano y llegaba 33 min tarde (IACO, enero–junio 2026).

### Cambiado
- `Orquestador` recibe una fábrica de `AlgoritmoMetaheuristico`; el constructor
  anterior se conserva y sigue usando el GA, con resultados idénticos.

## [0.3.0] — 2026-09-15

### Añadido
- Reorganización del planificador a la estructura de paquetes por capas del
  estándar de programación: `modelo`, `planificador`, `planificador.comun`,
  `servicio`, `repositorio`, `util`.
- Interfaz `AlgoritmoMetaheuristico` para intercambiar algoritmos (prepara la
  incorporación de IACO reutilizando los bloques comunes).
- Configuración de negocio centralizada en `ConfiguracionDominio`.
- Excepciones propias del dominio: `CapacidadExcedidaException`,
  `RutaNoFactibleException`.
- Archivos de proyecto del estándar: README, .gitignore, .env.example,
  Dockerfile, docker-compose.yml y este CHANGELOG.

### Corregido
- Búsqueda de camino con destino sobre nodo bloqueado: antes devolvía una
  penalización desproporcionada que inflaba las distancias; ahora se aproxima al
  vecino transitable más cercano.
- Construcción abandonaba pedidos grandes cuando el tope aleatorio de carga
  resultaba menor que la cantidad del pedido; ahora el tope nunca excluye un
  pedido que quepa en la unidad mayor y se fuerza una entrega mínima si el
  cluster queda vacío.
- Agrupamiento asignaba un pedido al almacén más cercano con "alguna" unidad
  aunque esa unidad no tuviera capacidad suficiente, dejándolo en espera
  indefinida; ahora se agrupa solo a un almacén con capacidad suficiente.

### Cambiado
- El logging deja de usar `System.out` y pasa al logger del módulo.

## [0.2.0] — 2026-09-14

### Añadido
- Orquestador dinámico con reloj (Sa=30 min), salida inmediata de unidades y
  retorno al quedar libres; cola ordenada por urgencia.
- Búsqueda local memética (2-opt y Or-opt restringido por capacidad).
- Población inicial híbrida (golosa y aleatoria).

## [0.1.0] — 2026-09-13

### Añadido
- Versión inicial del algoritmo genético estático con función de fitness de
  cuatro términos y reparador de restricciones duras.

## Pendiente

- Pruebas de `Reparador`, `BusquedaLocal`, `ConstructorSoluciones`,
  `OperadoresGeneticos`, `PlanificadorGA`, `Malla` y `Orquestador`.
- Averías tipo 1, 2 y 3 como disparador de replanificación (el orquestador ya
  expone el punto de disparo).
- Media vuelta ante un nodo bloqueado (LE-055) y reasignación de carga en camino
  (LE-041, LE-042, LE-101), a definir entre el núcleo y el motor de `paqtracker-api`.
- El porcentaje de cumplimiento del informe puede salir negativo: resta a las
  entregas los incumplimientos de pedidos que nunca se despacharon.
- Volver a medir el techo de la flota y la comparación GA/IACO con las velocidades
  vigentes.
