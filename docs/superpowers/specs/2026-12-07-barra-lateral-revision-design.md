# Revisión de la barra lateral de Operación (Estado · Pedidos · Flota · Almacenes · Eventos)

Fecha: 2026-12-07 · Estado: **decisiones tomadas y aplicadas en la aplicación (2026-12-07); pruebas y rúbrica en verde; sin commit.** En celular los controles compactos miden 36 px (`max-sm:h-9`), no 44 px.

Prototipo para revisar: [docs/prototipos/barra-lateral-revision.html](../../prototipos/barra-lateral-revision.html) (alterna Antes/Después, panel abierto/cerrado, tema claro/oscuro).

La revisión sale de leer el código (`BarraInstrumentos.tsx`, `PanelLateral.tsx` y una lista por pestaña) y de cruzarlo con la autoevaluación 91.EvaSw (hoja Davila), `docs/propuesta-unificacion-ui.md` y `config/glosario.ts`. No se ha visto la aplicación en marcha: necesita la API, así que cada hallazgo de apariencia se confirma en el prototipo HTML antes de aplicarse.

## 1. Intención

Que quien opera el mapa encuentre lo que busca sin aprender un código oculto: nombres que no se confundan, un solo modo de filtrar y de abrir un detalle, textos que digan qué hacer. Debe verse como el resto del sistema (`Boton`, `Insignia`, `Pestanas`, `TituloGrupo`, tokens de `tailwind.config.js`).

**Fuera de alcance:** el mapa, los diálogos de avería y bloqueo, los detalles de pedido, vehículo y almacén (solo se revisa cómo se llega a ellos) y la API.

**Antiobjetivo:** perder un ítem de la rúbrica. Todo cambio se cruza con la lista del apartado 2.

## 2. Lo que la rúbrica fija (no se puede mover)

| Ítems | Qué exigen en esta barra |
|---|---|
| E01, C11 | Panel cerrado al iniciar; solo la barra de pestañas a la derecha. |
| G01–G04 | El indicador de Flota y el de Almacenes muestran ocupación en número o % y con semáforo, sin abrir el panel. |
| E02–E06, E11 | Lista de unidades con ocupación (número o %), semáforo, acceso a envíos y paquetes, búsqueda por minutos al destino, y chips permanentes de rangos de km (0–10, 10–20, 20–40, 40–200). |
| E18–E22 | Lista de almacenes con stock y semáforo; en el detalle, envíos en camino, por salir en 4 h y entregados en 4 h. |
| E31–E33, F02, F03 | Lista de pedidos con destino, ruta, unidad, cantidad, salida y llegada (una fila por fracción) y filtros de entregados en 4 h y por entregar en 4 h. Elegir un pedido resalta todas sus rutas; elegir una fracción resalta solo la suya. |
| F01, F05 | Selección doble: lista ↔ mapa, con la fila resaltada y a la vista. |
| G13 | Una sola terminología (pedido, fracción, paquete, unidad). |

## 3. Nombres e íconos de las pestañas

Hoy: **Estado** (`TriangleAlert`, o `Check` si no hay urgentes) · **Pedidos** (`Package`) · **Flota** (`Truck`) · **Almacenes** (`Warehouse`) · **Eventos** (`ScrollText`).

| Pestaña | Nombre | Ícono | Veredicto |
|---|---|---|---|
| Estado | Colisiona: "estado" ya es el del pedido (En espera, En tránsito), el de la unidad ("Estado de la flota · 12 unidades", dentro de Flota) y el de la avería. En el código la misma pestaña se llama "Resumen". Contiene qué atender, totales y cumplimiento: eso es un resumen. | El ícono cambia de forma según haya urgentes: la persona no puede asociar un símbolo fijo con la pestaña, y un triángulo de advertencia permanente en el riel mete ruido cuando el sistema está sano. | **Renombrar a "Resumen"** (decisión tuya, ver 7.1) y dar un ícono fijo; el estado se dice con el anillo y la cifra, que ya existen. Candidato: `LayoutDashboard`. |
| Pedidos | Bien. Pero en la barra superior hay otro "Pedidos" con el mismo ícono `Package` (registrar pedidos). Mismo nombre y símbolo para dos tareas distintas. | `Package` también es la unidad "paq.". | **Mantener el nombre** (G13 pide un solo término: no cambiarlo a "Envíos"). Diferenciar el ícono de la barra superior o del riel (7.2). |
| Flota | Bien: colectivo y corto; el glosario usa "unidad" para el elemento. | `Truck`, pero el mapa dibuja auto, moto y bicicleta (`iconosVehiculo.ts`). No hay un ícono de lucide que cubra los tres. | **Mantener** `Truck` como genérico de transporte (decisión del equipo en `propuesta-unificacion-ui.md`). Alternativa: `Route`. |
| Almacenes | Bien. | `Warehouse` coincide con el símbolo del mapa. | **Sin cambios.** |
| Eventos | Bien y corto, pero el tooltip dice "Bitácora de la operación/corrida", el archivo exportado "bitacora-eventos.csv" y los comentarios "Bitácora": dos nombres para lo mismo. | `ScrollText` (pergamino) no comunica "qué pasó" a quien no conoce el sistema. | **Unificar en "Eventos"** en tooltip, CSV y textos. Ícono: `Activity` o `ListChecks`; si prefieres no cambiar, `ScrollText` se queda (bajo impacto). |

Además, `docs/propuesta-unificacion-ui.md` sigue diciendo "Resumen · Incidencias · … · Bitácora" con `BarChart3` y `AlertTriangle`: está desfasado y se actualiza con lo que se decida.

## 4. Hallazgos por heurística de Nielsen

Gravedad: **A** alta (confunde o bloquea), **M** media, **B** baja.

### Consistencia y estándares (H4)

- **A · Tres estilos de "seleccionado".** El riel y las tarjetas de Estado usan fondo azul 50 con anillo; los chips de filtro usan azul 100 sin borde; las filas de lista usan azul 50 con anillo. Un mismo estado se ve distinto según la pantalla.
- **A · Tres formas de filtro.** Pedidos: chips rectangulares, más píldoras de acceso rápido que repiten esos chips ("3 críticos" y "Críticos"). Flota: píldoras, selector segmentado (`radiogroup`), `<select>` y chips de km. Eventos: chips con conteo, selector segmentado y botón de pausa. Debe existir un componente de filtro en `components/ui` y usarse en las tres.
- **M · Pistas al pie, tres redacciones.** "Clic: resalta ruta en el mapa · 2.º clic o flecha: detalle" (Pedidos), "Clic: ubica en el mapa · 2.º clic o flecha: detalle" (Almacenes), "Clic en evento con flecha: detalle" (Eventos).
- **M · Dos controles de ordenar distintos** en Pedidos y en Flota (mismo `select` y botón, copiados; deberían ser un componente).
- **B · Títulos de sección inconsistentes.** Pedidos y Eventos repiten el nombre de la pestaña como título ("Pedidos" bajo la pestaña Pedidos); Almacenes dice "Stock y envíos"; Flota dice "Estado de la flota · 12 unidades" y "Por tipo de unidad".

### Visibilidad del estado del sistema (H1) y reconocimiento (H6)

- **A · El modelo de dos clics está escondido.** El primer clic en una fila de Pedidos o Almacenes solo resalta y centra; el segundo abre el detalle. Se explica únicamente en la línea del pie, de 12 px, que la gente no lee. Además hay una flecha aparte en cada fila que ya abre el detalle: dos caminos al mismo lugar. Para F01, F02 y F05 basta con que el primer clic seleccione; el detalle puede ir solo con la flecha (y Enter en la fila).
- **M · La cifra del riel no siempre dice a qué se refiere.** Flota muestra "62 %" con "de carga" solo cuando el riel es alto; en pantallas bajas queda sin explicación.
- **M · Totales repetidos** entre el riel (cifras y anillos) y las tarjetas de Estado. La regla del equipo ("cada dato en un solo lugar", prototipo v4.1) no se cumple del todo: el riel cuenta urgentes, Estado vuelve a contarlos.

### Control del usuario y libertad (H3)

- **M · "Pausar lista" en Eventos** congela la vista; el botón se pinta ámbar, pero nada dice cuántos eventos llegaron mientras tanto. Falta el conteo de nuevos ("Reanudar · 3 nuevos").
- **M · Qué se recuerda al cambiar de pestaña no es uniforme.** Eventos guarda su vista (`useVistaBitacora`); Flota guarda orden y rangos de km; el filtro y la búsqueda de Pedidos viven en estado local y se pierden al salir de la pestaña.
- **B · "Volver a Estado"** aparece como enlace de texto suelto sobre la lista; en un detalle es un botón con ícono. Mismo concepto, dos aspectos.

### Prevención de errores y diseño minimalista (H5, H8)

- **M · Fila de Pedidos sobrecargada.** Una línea de 12 px junta estado, ruta, salida, llegada y límite; en el panel angosto se corta o se rompe en dos líneas. Se propone: línea 1 = código, destino, cantidad, holgura; línea 2 = estado, origen → unidad, salida y llegada. Solo se quita el límite («lím.»), que la holgura ya expresa y que sigue en el detalle y como criterio de orden. La salida y la llegada se quedan porque E31 las exige en la lista, también para un pedido sin fracciones.
- **M · Flota: panel de búsqueda técnico.** "Tramo ≤ [__] min/km · Llegada al destino / Salida del origen" son cuatro controles seguidos que obligan a entender qué es un tramo (E06). Se mantiene la función, se reescribe como una frase ("Llegan en menos de [__] min").
- **B · Objetivos táctiles de 24–28 px** (píldoras h-7, segmentados h-6/h-7, botón de limpiar h-6). En celular ya se amplía con `max-sm:`, pero el escritorio queda bajo el mínimo recomendado de 24 px solo por margen.

### Accesibilidad y lenguaje (H2)

- **M · Texto de 12 px en casi todo el panel** (`text-body-sm`) y gris 600 sobre fondos claros: verificar contraste de las combinaciones nuevas en el prototipo.
- **B · Abreviaturas** "paq.", "lím.", "prox.", "Tramo ≤". En panel angosto son comprensibles, pero "lím." y "prox." deben ir completas donde haya sitio.

## 5. Microcopy

| Dónde | Hoy | Propuesta |
|---|---|---|
| Pie de Pedidos | Clic: resalta ruta en el mapa · 2.º clic o flecha: detalle | Clic: ver en el mapa · › abre el detalle (el mismo texto en las tres listas) |
| Pie de Almacenes | Clic: ubica en el mapa · 2.º clic o flecha: detalle | igual que arriba |
| Pie de Eventos | Clic en evento con flecha: detalle | igual que arriba |
| Estado, cumplimiento | "Cumplimiento — · sin entregas cerradas aún" | "Cumplimiento: aún sin entregas cerradas" |
| Estado | "12 unidades" como título | "Unidades · 12" (mismo patrón que "Pedidos activos · 18") |
| Pedidos, título | "Pedidos" bajo la pestaña Pedidos | "18 en vista" (el nombre ya está en la pestaña) |
| Pedidos, filtros | "Por estado y ventana" / "Por holgura" | "Estado" / "Holgura" |
| Almacenes, título | "Stock y envíos" | "Stock de los almacenes" (los envíos viven en el detalle) |
| Eventos, vacío | "Sin eventos para este filtro." | "No hay eventos con este filtro. Quitar filtro" (con acción) |
| Eventos, pausa | "Pausar lista" / "Reanudar lista" | "Pausar" / "Reanudar · 3 nuevos" |
| Flota, búsqueda | "Tramo ≤ [__] [min\|km] · Llegada al destino \| Salida del origen" | "Llegan en menos de [__] min" con el cambio a km y a salida como segunda opción |
| Tooltip de Eventos | "Bitácora de la operación" | "Qué ha pasado en la operación" |

## 6. Plan de aplicación por tandas

Cada tanda es un cambio pequeño con sus pruebas (`rubrica.*.test.tsx` y `Operacion.*.test.tsx`).

1. **Nombres y textos** (sin tocar estructura): unificar Eventos/Bitácora, pies, títulos y vacíos; actualizar `propuesta-unificacion-ui.md`. Riesgo bajo: algunas pruebas buscan textos.
2. **Componente de filtro único** en `components/ui` (chips, segmentado, píldora de acceso rápido) con un solo estilo de "seleccionado", y su uso en Pedidos, Flota y Eventos.
3. **Primer clic selecciona, la flecha abre** en Pedidos, Almacenes y Eventos, y un solo pie.
4. **Íconos y riel:** ícono fijo de la primera pestaña, ícono de Eventos, diferenciación del `Package` de la barra superior.
5. **Fila de Pedidos y búsqueda de Flota** reescritas (las más delicadas por E06, E11 y E31).

Antes de cada tanda: prototipo HTML en `docs/prototipos/` (patrón del repo, sin artefactos) y revisión contra la sección 2.

## 7. Decisiones (se siguió la recomendación del informe)

1. Primera pestaña: **Resumen**, con ícono fijo `LayoutDashboard`.
2. Pedidos: la barra superior pasa a `PackagePlus` (registrar); el riel conserva `Package` (seguir).
3. Eventos: ícono `Activity` y nombre «Eventos» en todos los textos.
4. Modelo de clic: el primer clic selecciona y resalta en el mapa; solo la flecha `›` abre el detalle.

## 8. Cosas que el prototipo deja ver y que el informe no decía

- En el panel angosto de la aplicación los filtros de Pedidos y Flota ya van plegados («Filtrar lista · n»). El prototipo lo reproduce en «Antes» y «Después» para que la comparación sea justa. Con los filtros abiertos la lista queda en 2–3 filas; conviene medirlo en una pantalla de 768 px de alto.
- En Flota, los chips de km (E11) ocupan dos líneas y no se pliegan por ser permanentes: es la parte que más espacio quita a la lista.
- Los textos y los tamaños de la propuesta se miden en el prototipo con 12 px; el contraste de los tonos de la propuesta (azul 50 con texto azul 700, ámbar y rojo sobre sus fondos) se valida al aplicar la tanda 2.

## 9. Grosor de las barras y altura de los controles

Medido en el código (`components/operacion/`). Hoy no hay una escala: el mismo tipo de elemento tiene varios tamaños.

**Barras de avance**

| Dónde | Hoy | Propuesta |
|---|---|---|
| Flota · carga por tipo (Auto, Moto, Bici) | `h-2` (8 px) | 4 px |
| Flota · barra apilada de estados (`conResumen`) | `h-3` (12 px) | 4 px |
| Almacenes · stock de cada tarjeta | `h-2` (8 px) | 4 px |
| Detalle de unidad · ocupación | `h-2` (8 px) | 4 px |
| Detalle de almacén · stock | `h-2` (8 px) | 4 px |
| Diagnóstico de colapso y subida de archivos (fuera de la barra) | `h-1` (4 px) | ya están: son el precedente |

Una sola regla: **pista `neutral-200` de 4 px (`h-1`), `rounded-full`, relleno con el color del semáforo, sin borde**. La cifra y el porcentaje que acompañan a cada barra ya dicen el valor, así que la barra más fina no pierde información. Se conserva `role="meter"` con `aria-valuenow`.

**Altura de chips, botones y filtros**

| Control | Hoy | Dónde |
|---|---|---|
| Chips de km, de Eventos | ~22 px (`py-0.5`) | Flota, Eventos |
| Chips de estado de Flota y de Pedidos | ~26 px (`py-1`) | Flota, Pedidos |
| Píldoras de acceso rápido | 28 px (`h-7`) | Pedidos, Flota |
| Segmentado, «Pausar lista», «Filtrar lista», selector de orden, botón de orden | 28 px (`h-7`) | Eventos, Pedidos, Flota |
| Campo de búsqueda | 32 px (`h-8`) | Pedidos, Eventos |

Son cuatro alturas distintas (22, 26, 28, 32) para el mismo tipo de control, y por eso en la captura los chips parecen más bajos que el segmentado y el botón de al lado.

**Propuesta:** una sola altura de **24 px** (`h-6`) para chips, píldoras, segmentados, selectores, «Filtrar lista» y «Pausar»; el campo de búsqueda baja a **28 px**. Cumple el mínimo de 24 px de WCAG 2.5.8 (nivel AA) y las separaciones de 4 px ya existentes. En celular se mantiene el `max-sm:` que sube a 44 px. Los botones de acción de los pies de detalle (`Boton sm`, 28 px) no cambian: son acciones principales, no filtros.

Alternativa, menos delgada: 28 px para todo (igual que `Boton sm`). Es lo que ya usan 20 controles, pero deja los chips más grandes y la lista con menos espacio.

**Otros hallazgos de las capturas**

- **M · La leyenda de rangos de carga es una frase.** «Carga: vacío 0 · con espacio < 70 % · ocupación alta 70–90 % · casi lleno ≥ 90 %» se parte en cualquier punto, y deja el «%» huérfano al inicio de la línea siguiente. Se propone una fila de cuatro elementos (marca + rango) que no se parten.
- **B · Los chips con cero eventos siguen mostrando «(0)»**: con la bitácora vacía, cinco chips dicen «(0)». En la propuesta se omite el conteo cuando es cero.
- **B · «Incidencias, Planificador, Pedidos, Entregas»** mezcla un plural de cosa (Incidencias, Pedidos, Entregas) con el nombre de un actor (Planificador). Se deja como está: cambiarlo afecta a la API.

La tanda 2 del apartado 6 incluye esta escala (barra de 4 px y control de 24 px) como parte del componente de filtro único.
