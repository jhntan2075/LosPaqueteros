# Operación: indicadores a la izquierda, trabajo a la derecha · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Llevar a `paqtracker-web` el prototipo v4.2 de Operación (estado a la izquierda, mapa 70:50 que llena el alto, panel de trabajo a la derecha) sin tocar el header superior.

**Architecture:** `ModuloOperacion` pasa de "mapa con panel flotante" a tres columnas CSS dentro de un contenedor de tamaño; el mapa fija su ancho por el alto y los paneles se reparten el resto. Los totales salen de funciones puras sobre `DatosOperacion`. Las piezas ya probadas en `feature/rediseñomapa` (alertas, buscador, atajos, panel en columna) se traen tal cual; lo del header no se trae.

**Tech Stack:** React 18, TypeScript, Tailwind 3.4 con tokens propios, Vitest + Testing Library + jsdom, lucide-react, oxlint.

**Spec:** `docs/prototipos/operacion-indicadores-paneles.html` (abrir con `#abiertos`; no mirar su header) y los ítems C, D, E, F y G de `docs/91.EvaSw_Autoevaluacion_Eq2B.xlsx`. Donde difieren, mandan las "Decisiones" de abajo.

## Global Constraints

- Rama `feature/operacion-indicadores-paneles`, creada desde `main` (6016a65). Rutas relativas a `paqtracker-web/`; los comandos se corren ahí.
- **No se modifica nada en `src/components/layout/` ni en `src/index.css`** (el header de `main` usa `no-scrollbar`, que no está definida; traerla lo cambiaría). Comprobación: `git diff main --stat -- src/components/layout src/index.css` sale vacío.
- Simulación (`src/components/simulacion/`) no se modifica y se ve igual: todo prop nuevo es opcional y por defecto conserva lo actual. Excepciones: el buscador del mapa, el rótulo "Eventos" y los tres filtros nuevos de Pedidos.
- Paneles siempre cerrados al cargar (C11, E01): el estado abierto no se guarda; dura mientras la pantalla siga montada. Única excepción: un enlace con `?panel=…` abre el suyo.
- Marco del mapa exactamente 70:50, con 28 px de margen interno para que ningún símbolo del borde se corte (C09, C17, C23).
- Texto ≥ 11 px (`text-caption`) y zonas de clic ≥ 24 × 24 px en todo lo nuevo, también en paneles angostos.
- Todos los totales se comportan igual: abren su lista filtrada y resaltan lo que el mapa dibuja.
- Anchos: estado ≥ 212 px, trabajo ≥ 264 px, panel ≤ 440 px; franjas cerradas de 68 px (izquierda) y 64 px (derecha); razón de reparto 0,8 : 1. Bajo 1280 px los paneles flotan y hay uno abierto a la vez.
- El color nunca es la única señal. Textos en español con el vocabulario de `config/glosario.ts`.
- `src/config/estilos.test.ts` debe pasar: sin hex en clases, `text-[Npx]`, `font-bold` ni `bg-white`.
- De `src/test/rubrica/` solo se editan las pruebas que una tarea nombra.
- Commits en español (`feat(operacion): …`), **sin `Co-Authored-By`**. Cada tarea cierra con `npx vitest run`, `npm run lint` y `npx tsc -b` sin errores.

**Línea base medida:** `main` 413 pruebas en verde. Traer las piezas de la tarea 1 deja 465, y con las del mapa (tarea 2, versión `42c356d`) 477; comprobado en seco sobre esta rama.

**Origen de las piezas:** commit `42c356d` y ref local `refs/wip/operacion-mapa` (ad3e57f), que guarda los cambios sin confirmar de `feature/rediseñomapa`. La ref existe solo en este equipo.

## Decisiones respecto del prototipo

1. **Flota conserva sus filtros y órdenes actuales** (E06–E17 los exige); no se cambian por los 3 selectores. Se quita solo su resumen, que ya está a la izquierda.
2. **Cada total abre su lista filtrada y resalta en el mapa** (consistencia). El mapa real no dibuja pedidos sin unidad ni unidades en el almacén: la lista los muestra igual y la píldora dice cuántos no están en el mapa. Si no hay nada que dibujar, el mapa no se atenúa.
3. **"Entregados" abre los de las últimas 4 h**, que son los que el cliente conoce (E33). El total sigue siendo el acumulado.
4. **Semáforo global = `indicadores.estadoSemaforoGlobal`**; es el peor nivel activo, y ROJO tras un colapso. El cumplimiento va sin semáforo, y como "—" si aún no hay entregas (la API manda 100).
5. **G01–G04 viven en la región "Ocupación global"** del panel y de la franja, para que se vean también con el panel cerrado. Conservan los nombres "Flota" y "Almacenes" que fija la rúbrica.
6. **Sin barra inferior en Operación** (repite los totales). La antigüedad del dato pasa al encabezado del panel y, si el dato se atrasa, a un aviso sobre el mapa. La versión y el commit (A01) van en la esquina inferior derecha del mapa, como la atribución de los visores de mapas; en las demás pantallas siguen en el pie.
7. **El mapa deja de estar centrado exacto** (≈ 27 px a 1920 × 1080): es el precio de que no se mueva al abrir paneles.
8. **El encuadre acotado es opcional** (`acotada`). En la versión de `feature/rediseñomapa` regía también en Simulación, donde el panel flota y taparía objetos que no se podrían descubrir arrastrando. Con zoom se puede arrastrar 72 px más allá del borde, para sacar un objeto de debajo de los controles.
9. **Dos cambios de pestañas:** "Bitácora" pasa a "Eventos" en todo el panel (la URL sigue siendo `?panel=bitacora`), y Resumen deja de ser pestaña en Operación: `?panel=resumen` abre el estado.
10. **Los críticos nuevos se avisan sobre el mapa**, no con el aviso global: ese muestra uno a la vez y taparía el "Deshacer" de una avería recién registrada.
11. **Los atajos de una sola tecla se pueden desactivar** desde la ayuda (WCAG 2.1.4). Esc funciona siempre.

## Review Focus

1. Dato atrasado o sin conexión con los paneles cerrados: debe notarse sin abrir nada (tarea 7).
2. Cero entregas, cero pedidos activos o flota toda en el almacén: "—" o 0, nunca `NaN` ni "100 %" (tareas 3 y 5).
3. Un total resaltado cuyo conjunto cambia con cada instantánea, o queda en 0: el resaltado se recalcula, se puede quitar y no deja el mapa atenuado sin motivo (tareas 4 y 7).
4. Objeto pegado a un borde de la malla, bajo los controles o bajo el panel de Simulación: se ve completo, se puede descubrir y centrar (tareas 2 y 8).
5. Críticos que llegan en ráfaga, que oscilan entre rojo y ámbar o que ya estaban al cargar: un solo aviso agrupado y sin repetir (tarea 7).
6. Enlaces viejos `?panel=resumen|incidencias|bitacora` y "Ubicar en el mapa" desde Pedidos (tarea 7).

## Estructura de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/indicadoresOperacion.ts` (nuevo) | Conteos de holgura, estado y cumplimiento |
| `src/lib/focoOperacion.ts` (nuevo) | Qué unidades y pedidos resalta un total |
| `src/components/operacion/IndicadoresOperacion.tsx` (nuevo) | Los cuatro bloques de totales |
| `src/components/operacion/PanelEstado.tsx` (nuevo) | Panel izquierdo y su franja |
| `src/components/operacion/BarraTotales.tsx` (nuevo) | Barra apilada con leyenda de botones |
| `src/components/operacion/AvisoDatoAtrasado.tsx` (nuevo) | Aviso de dato atrasado sobre el mapa |
| `src/hooks/useCriticosNuevos.ts` (nuevo) | Qué alertas críticas son nuevas |
| `src/components/operacion/AvisoCriticos.tsx` (nuevo) | Aviso agrupado sobre el mapa |
| `src/components/operacion/VersionApp.tsx` (nuevo) | Versión y commit en la esquina del mapa |
| `GridMap`, `malla`, `IndicadoresGlobales`, `BarraPaneles`, `ListaAtencion`, `EstadoFlota`, `ListaPedidos`, `PanelLateral`, `ModuloOperacion`, `App` | Cambios puntuales |

---

### Task 1: Traer las piezas ya probadas

**Files:**
- Create/Modify: los del comando del paso 2
- Create: `docs/prototipos/operacion-indicadores-paneles.html` y este plan (ya copiados en el worktree, sin confirmar)

**Interfaces:**
- Produces: `alertasOperacion(datos): AlertaOperacion[]`, `conteoAtencion(datos): number`; `useConsultaMedios(consulta): boolean`; `useAtajosOperacion(activo, acciones)`; `useRegistroAveria(alRegistrar) → { abrir, deshacer, dialogo }`; `PanelLateral` con `variante?: 'flotante' | 'columna'`, `siguiendo`, `onSeguir`; `useNavegacionPanel` con `pestanaInicial` y `limpiar()`; `BotonReporteCierre`; `formatearPorcentaje(n)`; `formatearAntiguedad(s)`; `leerPreferencia`/`guardarPreferencia` (solo para los atajos).

- [ ] **Step 1: Confirmar spec y plan**

```bash
git add ../docs/prototipos/operacion-indicadores-paneles.html ../docs/superpowers/plans/2026-11-29-operacion-indicadores-paneles.md
git commit -m "docs: prototipo y plan de Operación con indicadores y paneles"
```

- [ ] **Step 2: Traer los archivos**

```bash
R=refs/wip/operacion-mapa; H=src/hooks; L=src/lib; O=src/components/operacion; M=src/components/map
git checkout $R -- $H/useCerrarConEscape.ts $H/useCerrarConEscape.test.ts $H/useConsultaMedios.ts $H/useConsultaMedios.test.ts \
  $H/useListaEstable.ts $H/useListaEstable.test.tsx $H/useNavegacionPanel.ts $H/useNavegacionPanel.test.ts $H/useRegistroAveria.tsx $H/useAtajosOperacion.ts \
  $L/atencion.ts $L/atencion.test.ts $L/busquedaMapa.ts $L/busquedaMapa.test.ts $L/formato.ts $L/formato.test.ts $L/operacion.ts $L/preferencias.ts $L/envios.test.ts \
  src/services/adaptadorOperacion.ts src/services/adaptadorOperacion.test.ts src/types/operacion.ts src/config/dominio.ts src/config/paleta.test.ts \
  src/components/ui/Datos.tsx src/components/reporte/BotonReporteCierre.tsx \
  $O/ListaIncidencias.tsx $O/ListaAtencion.tsx $O/ListaAtencion.test.tsx $O/ResumenOperacion.tsx $O/PanelLateral.tsx $O/EstadoFlota.tsx $O/ListaPedidos.tsx $O/DialogoAyudaOperacion.tsx \
  $M/BuscadorMapa.tsx $M/BuscadorMapa.test.tsx $M/IndicadoresGlobales.tsx tailwind.config.js tailwind.config.d.ts
```

- [ ] **Step 3: Verificar**

Run: `npx tsc -b && npx vitest run && npm run lint`
Expected: 46 archivos y 465 pruebas en verde, lint sin errores.

- [ ] **Step 4: Commit** — `feat(operacion): alertas, buscador, atajos y panel en columna`

---

### Task 2: Mapa acotado a la malla y con opciones de pantalla

**Files:**
- Modify: `src/lib/malla.ts`, `src/components/map/GridMap.tsx`
- Test: `src/lib/malla.test.ts`, `GridMap.lienzo.test.tsx`, `GridMap.opciones.test.tsx`

**Interfaces:**
- Produces: `Lienzo.acotada?: boolean`; props de `GridMap`: `acotada?: boolean` (false), `indicadoresEnMapa?`, `mostrarCoordenadas?`, `controlesExtra?`, `onVistaMovida?`, `pie?: React.ReactNode` (esquina inferior derecha, en la misma fila que las coordenadas); `GridMapHandle` con `enfocarBuscador()` y `alternarLeyenda()`.

- [ ] **Step 1: Traer las opciones del mapa** (versión confirmada, no la WIP)

```bash
git checkout 42c356d -- src/components/map/GridMap.tsx src/components/map/GridMap.lienzo.test.tsx src/components/map/GridMap.opciones.test.tsx
npx vitest run   # 48 archivos, 477 pruebas en verde
```

- [ ] **Step 2: Pruebas que fallan en `malla.test.ts`**

```ts
describe('lienzo acotado a la malla', () => {
  const lienzo: Lienzo = { ancho: 1400, alto: 1000, margen: 28, acotada: true };
  it('no se aleja más que la vista completa', () => {
    expect(escalaMinimaPermitida(lienzo)).toBeCloseTo((1000 - 56) / 50);
    const v = limitarVista({ escala: 5, x: 900, y: 900 }, lienzo);
    expect(v.escala).toBeCloseTo(18.88);
    expect(v.y).toBeCloseTo(28);
  });
  it('con zoom se arrastra hasta 72 px más allá del margen', () => {
    const v = limitarVista({ escala: 40, x: 500, y: -5000 }, lienzo);
    expect(v.x).toBe(28 + 72);
    expect(v.y).toBe(1000 - 28 - 72 - 50 * 40);
  });
  it('sin acotar conserva el alejamiento del 60 % y el desplazamiento libre', () => {
    const libre = { ...lienzo, acotada: false };
    expect(escalaMinimaPermitida(libre)).toBeCloseTo(18.88 * 0.6);
    expect(limitarVista({ escala: 40, x: 500, y: 0 }, libre).x).toBe(500);
  });
});
```

- [ ] **Step 3: Pruebas que fallan en `GridMap.opciones.test.tsx`:** con `acotada`, el SVG no contiene `/\d+k/` y un destino en (70, 50) se proyecta a ≥ 28 px de los bordes superior y derecho; sin ella, contiene `70k`. `pie` se dibuja aunque el cursor no esté sobre el mapa.

- [ ] **Step 4: Implementar.** En `malla.ts`, si `lienzo.acotada`: `escalaMinimaPermitida = escalaDeEncuadre` y `limitarEje` de `refs/wip/operacion-mapa`, con `HOLGURA_ARRASTRE_PX = 72` a cada lado solo cuando la extensión supera el área útil; si no, la versión de `main`. En `GridMap`, con `acotada`: `margen` y `margenSuperior` de 28, sin rótulos de ejes, y `centrarEn` con el zoom extra de la WIP (`ESCALA_MAXIMA_AL_CENTRAR = 40`). `acotada` viaja en el `Lienzo`.

- [ ] **Step 5: Verificar** — `npx vitest run`, todo en verde, incluidas C3 y `rubrica.simulacion` sin editarlas.

- [ ] **Step 6: Commit** — `feat(map): encuadre acotado a la malla y opciones de pantalla`

---

### Task 3: Totales de la operación

**Files:**
- Create: `src/lib/indicadoresOperacion.ts`, `src/lib/indicadoresOperacion.test.ts`

**Interfaces:**
- Produces:

```ts
export interface ConteoHolgura { rojo: number; ambar: number; verde: number; activos: number; nivel: NivelApi }
export interface ConteoEstados { enEspera: number; enTransito: number; entregados: number }
export interface Cumplimiento { porcentaje: number | null; aTiempo: number; conRetraso: number }
export function conteoHolgura(datos: DatosOperacion): ConteoHolgura;
export function conteoEstados(datos: DatosOperacion): ConteoEstados;
export function cumplimiento(datos: DatosOperacion): Cumplimiento;
```

- [ ] **Step 1: Pruebas que fallan**, con `datosRubrica()` de `src/test/rubrica/escenario.ts` y `indicadores` sobrescritos:

```ts
it('cuenta por holgura solo los pedidos no entregados', () => {
  const c = conteoHolgura(datos);
  expect(c.rojo + c.ambar + c.verde).toBe(c.activos);
  expect(c.activos).toBe(Object.values(datos.pedidos).filter((p) => p.estado !== 'Entregado').length);
});
it('el nivel global es el de la API, aunque no haya pedidos en rojo (colapso)', () =>
  expect(conteoHolgura(con({ estadoSemaforoGlobal: 'ROJO' })).nivel).toBe('ROJO'));
it('entregados suma a tiempo y con retraso', () =>
  expect(conteoEstados(con({ pedidosEntregadosATiempo: 7, pedidosEntregadosConRetraso: 2, pedidosPendientes: 3, pedidosEnTransito: 4 })))
    .toEqual({ enEspera: 3, enTransito: 4, entregados: 9 }));
it('sin entregas no hay porcentaje', () =>
  expect(cumplimiento(con({ pedidosEntregadosATiempo: 0, pedidosEntregadosConRetraso: 0, porcentajeCumplimiento: 100 })).porcentaje).toBeNull());
```

(`con(i)` = `{ ...datos, indicadores: { ...datos.indicadores, ...i } }`.)

- [ ] **Step 2: Correr** `npx vitest run src/lib/indicadoresOperacion.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3: Implementar** las tres funciones.
- [ ] **Step 4: Correr** → PASS.
- [ ] **Step 5: Commit** — `feat(operacion): totales por holgura, estado y cumplimiento`

---

### Task 4: Lo que cuenta un total: lista filtrada y resaltado

**Files:**
- Create: `src/lib/focoOperacion.ts`, `src/lib/focoOperacion.test.ts`
- Modify: `src/lib/envios.ts`, `src/components/operacion/ListaPedidos.tsx` (filtros), `src/components/map/GridMap.tsx`; Test: `envios.test.ts`, `GridMap.opciones.test.tsx`

**Interfaces:**
- Produces:

```ts
export type FocoOperacion =
  | { tipo: 'holgura'; nivel: NivelApi }
  | { tipo: 'pedidos'; estado: PedidoOperacion['estado'] }
  | { tipo: 'unidades'; estado: EstadoUnidad };
/** `dibujados`: cuántos de los contados están en el mapa. */
export interface ObjetosFoco { unidades: Set<string>; pedidos: Set<string>; dibujados: number; etiqueta: string }
export const mismoFoco: (a: FocoOperacion | null, b: FocoOperacion) => boolean;
export function objetosDelFoco(datos: DatosOperacion, foco: FocoOperacion): ObjetosFoco;
export function listaDelFoco(foco: FocoOperacion): { pestana: 'pedidos'; filtro: FiltroPedidos } | { pestana: 'flota'; filtro: EstadoUnidad };
// lib/envios.ts: FiltroPedidos suma 'CRITICOS' | 'AJUSTADOS' | 'HOLGADOS' (no entregados con ese nivel)
```

  Prop de `GridMap`: `foco?: Pick<ObjetosFoco, 'unidades' | 'pedidos'> | null`.

- [ ] **Step 1: Pruebas que fallan**

```ts
it('holgura: incluye los pedidos del nivel y todas las unidades que los llevan', …)   // pedido fraccionado en A-01 y M-01 → ambas (F03)
it('la etiqueta avisa los que el mapa no dibuja', () =>
  expect(objetosDelFoco(datosConUnRojoSinUnidad, { tipo: 'holgura', nivel: 'ROJO' }).etiqueta)
    .toBe('1 pedido crítico · 1 no está en el mapa'));
it('un foco vacío no falla', () => {
  const o = objetosDelFoco(sinAverias, { tipo: 'unidades', estado: 'AVERIADA' });
  expect(o.etiqueta).toBe('0 unidades averiadas');
  expect(o.dibujados).toBe(0);
});
it.each([
  [{ tipo: 'holgura', nivel: 'ROJO' }, { pestana: 'pedidos', filtro: 'CRITICOS' }],
  [{ tipo: 'pedidos', estado: 'En espera' }, { pestana: 'pedidos', filtro: 'EN_ESPERA' }],
  [{ tipo: 'pedidos', estado: 'Entregado' }, { pestana: 'pedidos', filtro: 'ENTREGADOS_4H' }],
  [{ tipo: 'unidades', estado: 'DISPONIBLE' }, { pestana: 'flota', filtro: 'DISPONIBLE' }],
])('cada total tiene su lista', (foco, lista) => expect(listaDelFoco(foco)).toEqual(lista));
```

  En `envios.test.ts`: CRITICOS, AJUSTADOS y HOLGADOS excluyen entregados y suman todos los activos; los cinco filtros previos no cambian.

  En `GridMap`: con `foco`, los objetos fuera del conjunto llevan `opacity="0.2"` y los de dentro no; el objeto seleccionado nunca se atenúa; sin `foco`, ninguno. El padre pasa `null` si `dibujados` es 0.

- [ ] **Step 2: Correr** → FAIL. **Step 3: Implementar** (la opacidad va en el `<g data-objeto>` de unidades, pedidos, almacenes y bloqueos, y 0.15 en rutas ajenas). **Step 4: Correr** → PASS.
- [ ] **Step 5: Commit** — `feat(operacion): cada total abre su lista y resalta sus objetos`

---

### Task 5: Panel izquierdo "Estado de la operación"

**Files:**
- Create: `BarraTotales.tsx`, `IndicadoresOperacion.tsx`, `PanelEstado.tsx`, `PanelEstado.test.tsx` en `src/components/operacion/`
- Modify: `src/components/map/IndicadoresGlobales.tsx`

**Interfaces:**
- Consumes: tareas 3 y 4; `estadoFlota`, `ocupacionFlota`, `ocupacionAlmacenes`.
- Produces:

```ts
// IndicadoresGlobales: prop nueva  forma?: 'pildora' | 'panel' | 'franja'   (por defecto 'pildora')
interface PanelEstadoProps {
  abierto: boolean; onAlternar: () => void;
  foco: FocoOperacion | null; onElegir: (foco: FocoOperacion) => void;
  onAbrirFlota: () => void; onAbrirAlmacenes: () => void;   // región "Ocupación global"
  segundosDesdeActualizacion?: number; className?: string;
}
```

- [ ] **Step 1: Pruebas que fallan**

```tsx
it('cerrado: franja con los críticos y la ocupación global', …)  // sin 'complementary'; botón /Abrir estado de la operación, \d+ críticos/; región 'Ocupación global'
it('abierto: cuatro bloques en orden', () =>
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
    .toEqual(['Pedidos por holgura', 'Pedidos por estado', 'Ocupación', 'Cumplimiento']));
it('no lista pedidos ni unidades por su código', () => expect(panel.textContent).not.toMatch(/#\d+|\b[ABM]-\d{2}\b/));
it.each([['Críticos', { tipo: 'holgura', nivel: 'ROJO' }], ['En espera', { tipo: 'pedidos', estado: 'En espera' }],
  ['Entregados', { tipo: 'pedidos', estado: 'Entregado' }], ['Disponibles', { tipo: 'unidades', estado: 'DISPONIBLE' }]])(
  '%s llama a onElegir', …)
it('el total elegido queda marcado', …)                 // aria-pressed="true" solo en el de `foco`
it('Entregados aclara su lista', …)                     // title 'Ver los entregados de las últimas 4 h'
it('cada total mide al menos 24 px de alto', …)         // clase min-h-6
it('sin entregas el cumplimiento dice —', …)
it('flota toda en el almacén: la ocupación dice —', …)
it('muestra la antigüedad del dato', …)                 // segundosDesdeActualizacion=3 → 'actualizado hace 3 s'
it('incluye Generar reporte de cierre', …)              // G09
```

- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar.**
  - Holgura: `conteoHolgura`; cifra grande "`N` críticos de `M` activos", `Insignia` del nivel global (✓ Holgado / ⚠ Ajustado / ✕ Crítico, con `NOMBRE_HOLGURA`) y `BarraTotales`.
  - Estado: En espera, En tránsito, Entregados, en ese orden.
  - Ocupación: `IndicadoresGlobales forma="panel"` + `BarraTotales` de unidades por estado. Aquí y en la franja "Flota" llama a `onAbrirFlota()`.
  - Cumplimiento: `formatearPorcentaje` o "—"; "`N` a tiempo · `M` con retraso · desde el inicio de la operación"; `BotonReporteCierre`.
  - `BarraTotales`: `role="img"` con `aria-label` de los conteos; cada fila de leyenda es un `button` `min-h-6` con marca de forma y color.
  - Columnas de la leyenda: 2; una si el panel mide < 270 px (`[container-type:inline-size]` y variante `[@container_(max-width:270px)]:grid-cols-1`).
- [ ] **Step 4: Correr** → PASS. **Step 5: Commit** — `feat(operacion): panel de estado con totales accionables`

---

### Task 6: Panel de trabajo a la derecha

**Files:**
- Modify: `src/components/operacion/{BarraPaneles,ListaAtencion,PanelLateral,EstadoFlota,ListaPedidos}.tsx`, `src/hooks/useNavegacionPanel.ts` (rótulo)
- Test: `ListaAtencion.test.tsx`, `BarraPaneles.test.tsx`, `src/test/rubrica/rubrica.lista-unidades.test.tsx` (sin editar)

**Interfaces:**
- Produces: `BarraPaneles` con `pestanas?: PestanaPanel[]`, `integrada?: boolean`, `onOcultar?: () => void`, `className?`; `PanelLateral` con `filtros?: { version: number; pedidos?: FiltroPedidos; flota?: EstadoUnidad }`; `EstadoFlota` con `conResumen?: boolean` (true) y `filtroInicial?: EstadoUnidad`; `ListaPedidos` con `filtroInicial?: FiltroPedidos`.

- [ ] **Step 1: Traer la barra integrada** — `git checkout refs/wip/operacion-mapa -- src/components/operacion/BarraPaneles.tsx src/components/operacion/BarraPaneles.test.tsx`; correr su prueba → PASS.
- [ ] **Step 2: Pruebas que fallan**

```tsx
// BarraPaneles
it('flechas, Inicio y Fin cambian de pestaña y solo la activa entra en el orden de tabulación', …)
it('integrada muestra "Ocultar panel de trabajo" y llama a onOcultar', …)
it('la pestaña de la bitácora se llama Eventos', …)
it('angosta: la inactiva conserva nombre accesible y title', …)
// ListaAtencion
it('separa Crítico y Aviso, y los avisos muestran 6 con "Mostrar N más"', …)
it('los filtros no repiten conteos', () => expect(screen.getByRole('button', { name: 'Todas' })).toBeTruthy());
it('Registrar avería está aunque no haya alertas', …)
// PanelLateral variante columna
it('Incidencias usa la lista por gravedad y Flota va sin resumen', …)   // sin 'Estado de la flota', con región 'Todas las unidades'
it('variante flotante conserva la lista y el resumen de Simulación', …)
it('filtros.version nueva reabre Pedidos con su filtro', …)
```

- [ ] **Step 3: Implementar.** `filtros.version` va como `key` de la lista. Con panel < 330 px, las pestañas inactivas muestran solo su ícono (rótulo `sr-only` y `title`) y la activa conserva el suyo en `text-caption`; todos los botones, incluido el de ocultar, miden ≥ 24 × 24 px. Cambiar a "Eventos" en `BarraPaneles` y en `TITULO_PESTANA`.
- [ ] **Step 4: Correr** `npx vitest run` → PASS (ajustar en `ListaAtencion.test.tsx` solo los nombres de chips con conteo).
- [ ] **Step 5: Commit** — `feat(operacion): incidencias por gravedad y panel de trabajo sin totales repetidos`

---

### Task 7: Distribución de la pantalla

**Files:**
- Modify: `src/components/operacion/ModuloOperacion.tsx`, `src/App.tsx`, `src/hooks/useAtajosOperacion.ts`, `src/hooks/useConsultaMedios.ts`, `DialogoAyudaOperacion.tsx`
- Create: `AvisoDatoAtrasado.tsx`, `AvisoCriticos.tsx`, `VersionApp.tsx`, `ModuloOperacion.distribucion.test.tsx` y `src/hooks/useCriticosNuevos.ts` con su prueba
- Modify (rúbrica): `montaje.tsx`, `rubrica.mapa.test.tsx` (C2 y C4), `rubrica.panel.test.tsx` (centro libre, bordes)

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: `ModuloOperacion` con `visible?: boolean` (true), `segundosDesdeActualizacion?: number`, `conectado?: boolean` (true); `onHoverCoordenada` deja de ser obligatoria. Acciones nuevas de `useAtajosOperacion`: `pestana1` … `pestana5` (teclas 1–5). `CONSULTA_PANELES_FLOTANTES = '(max-width: 1279px)'`. `useCriticosNuevos(alertas: AlertaOperacion[], activo: boolean): { nuevas: AlertaOperacion[]; descartar: () => void }`.

- [ ] **Step 1: Ajustar la rúbrica.** `montaje.tsx`: versión de `refs/wip/operacion-mapa` (no toca el header). `rubrica.mapa.test.tsx` y `rubrica.panel.test.tsx`: los cambios de esa ref **excepto** los que buscan averías en `estado()`: aquí siguen en `panel()` con `subvista: 'incidencias'`, como en `main`. En C2, en vez de exigir que la malla toque el borde, exigir que quede a ≥ 27,5 px de los cuatro bordes y a 28 px (± 0,5) en al menos un eje. C4 se mantiene igual de exigente y suma que no exista el panel de estado. No traer `rubrica.tiempos-flota.test.tsx` (prueba el header).
- [ ] **Step 2: Pruebas que fallan en `ModuloOperacion.distribucion.test.tsx`**

```tsx
it('arranca con los dos paneles cerrados y la ocupación global visible', …)            // C11, E01, G01–G04
it('el área es un contenedor de tamaño y el mapa pide 70/50 del alto', …)               // [data-area] y [data-columna="mapa"]
it('[ abre el estado, ] el trabajo, F deja solo el mapa y 1–5 eligen pestaña', …)
it('con la pantalla oculta (visible=false) los atajos no actúan', …)
it('abrir el panel de trabajo bajo 1280 px cierra el estado', …)
it('?panel=resumen abre el estado y limpia la URL; ?panel=bitacora abre Eventos', …)
it('pedidoAEnfocar abre el detalle del pedido', …)
it('pulsar Críticos abre Pedidos filtrado y resalta; pulsarlo otra vez quita el resaltado y deja la lista', …)
it('un total resaltado se recalcula con otra instantánea y Esc lo quita', …)
it('si nada del total está en el mapa, no se atenúa', …)
it('al volver a montar arranca cerrado aunque se haya dejado abierto', …)                // C11, E01
it('al ocultar y mostrar la pantalla (visible) conserva lo abierto', …)
it('dato de hace 12 s: aviso "sin actualizaciones hace 12 s" con los paneles cerrados', …)
it('sin conexión: aviso "sin conexión · último dato hace 12 s"', …)
it('la versión y el commit se ven sobre el mapa al iniciar', …)                          // A01
it('desactivar los atajos en la ayuda los apaga, salvo Esc, y se recuerda', …)           // WCAG 2.1.4
// useCriticosNuevos
it('los críticos presentes al cargar no se avisan', …)
it('tres críticos nuevos se agrupan: "3 críticos nuevos"; uno solo muestra su título', …)
it('uno que sale y vuelve antes de 60 s no se repite', …)
it('no avisa con la pantalla oculta o con Incidencias abierta', …)
it('"Ver" abre Incidencias y descarta; el aviso no roba el foco', …)
```

- [ ] **Step 3: Correr** → FAIL.
- [ ] **Step 4: Implementar la distribución.** Partir de `42c356d:…/ModuloOperacion.tsx` para navegación, seguimiento y atajos, **sin** `EnBarraSuperior` ni `PulsoOperacion`. La rejilla (lg = 1280 px en esta pantalla):

```tsx
<div data-area className="relative flex-1 min-h-0 min-w-0 bg-fondo [container-type:size]">
  <div className="h-full grid" style={{
    gridTemplateRows: 'minmax(0,1fr)',
    gridTemplateColumns: flotantes
      ? `${enfoque ? 0 : 68}px minmax(0,1fr) ${enfoque ? 0 : 64}px`
      : `minmax(${izq}px,.8fr) minmax(0,calc(100cqh*70/50)) minmax(${der}px,1fr)`,
  }}>
```

  `izq` = 0 en enfoque, 212 abierto, 68 cerrado; `der` = 0, 264, 64. Celda central: `grid place-items-center [container-type:size] overflow-hidden`; dentro, `[data-columna="mapa"]` con `width: min(100cqw, 100cqh*70/50)` y `height: min(100cqh, 100cqw*50/70)`. `GridMap` con `acotada`, `indicadoresEnMapa={false}`, `mostrarCoordenadas`, `foco`. Las columnas laterales pegan su contenido al borde exterior. `100cqh` ya descuenta el header: no se escribe su alto.
- [ ] **Step 5: Implementar lo demás.**
  - El estado abierto vive en `useState(false)`, sin almacenamiento; el panel derecho sigue en la URL. Pestañas: incidencias, flota, almacenes, pedidos, bitacora. Contador solo en Incidencias (`conteoAtencion`).
  - Elegir un total: `listaDelFoco` abre la pestaña con su filtro (`filtros.version` + 1) y `objetosDelFoco` va al mapa. Píldora "Resaltado: {etiqueta}" con "Quitar resaltado". Esc: diálogo → detalle → resaltado → enfoque.
  - `AvisoCriticos`: arriba al centro del mapa, el texto en `role="status"` y los botones "Ver" y "Descartar" fuera de él; se va solo a los 10 s, salvo con el puntero o el foco encima. Este aviso, el de dato atrasado y las píldoras van en una sola columna, en ese orden de prioridad: dato atrasado, críticos, resaltado, seguimiento; nunca se superponen.
  - `VersionApp`: `v{__APP_VERSION__} · {__APP_COMMIT__}` en `text-caption text-neutral-600`, en el `pie` de `GridMap`.
  - `AvisoDatoAtrasado`: `role="status"` sobre el mapa si `!conectado` o ≥ 10 s.
  - `App.tsx`: `visible`, `conectado`, `segundosDesdeActualizacion`; sin `FooterBar` en Operación y sin `nodoHover`. `TopNavbar` no cambia.
  - Ayuda: textos del prototipo, teclas 1–5 e interruptor "Atajos de teclado" (preferencia `paqtracker.atajosDesactivados`, activos por defecto).
- [ ] **Step 6: Correr** `npx vitest run && npm run lint && npx tsc -b && npm run build` → todo en verde.
- [ ] **Step 7: Commit** — `feat(operacion): mapa a todo el alto entre el estado y el panel de trabajo`

---

### Task 8: Celular, verificación en navegador y documentación

**Files:**
- Modify: `ModuloOperacion.tsx` (celular), `docs/design-system.md`, `CHANGELOG.md`, `REPORTE_AUTOEVAL.md`

- [ ] **Step 1: Prueba que falla:** con `CONSULTA_CELULAR`, la franja del estado y la barra de pestañas (`aria-orientation="horizontal"`) van bajo el mapa.
- [ ] **Step 2: Implementar:** bajo 640 px la rejilla pasa a una columna (mapa, franja, barra); los paneles abiertos ocupan el área.
- [ ] **Step 3: Verificar en Chrome** con la API levantada y con datos, a 1920×1080, 1536×730, 1366×650, 1440×900, 1100×800 y 390×844, en claro y oscuro, con paneles abiertos, cerrados y en enfoque. Medir `[data-columna="mapa"]`: proporción 1,4 ± 0,01 y, con ambos paneles abiertos, alto completo a 1920×1080, 1536×730 y 1366×650. Sin desbordes horizontales en los paneles, textos ≥ 11 px y zonas de clic ≥ 24 px. Con destinos y unidades en (0,0), (70,0), (0,50) y (70,50), ningún símbolo se corta; acercando y arrastrando, se descubre el que quede bajo un control. A 1440×900 es esperable que ceda ancho.
- [ ] **Step 4: Verificar Simulación:** con el panel abierto se puede arrastrar el mapa para ver un objeto que el panel tapa, y los rótulos de ejes siguen.
- [ ] **Step 5: Recorrer la rúbrica** ítem por ítem (C, D, E, F, G y A01) en la aplicación en marcha y anotar la evidencia. Cualquier ítem que falle bloquea el cierre.
- [ ] **Step 6: Revisar usabilidad:** las diez heurísticas de Nielsen, solo teclado, zoom del navegador al 200 % y simulación de daltonismo en DevTools; registrar hallazgos con gravedad de 0 a 4 y corregir los de 3 y 4. Pruebas con 3 a 5 personas (las hace el equipo): hallar el pedido más urgente, registrar una avería, ubicar una unidad y ver el stock de un almacén.
- [ ] **Step 7: Verificar el header:** `git diff main --stat -- src/components/layout src/index.css` sale vacío.
- [ ] **Step 8: Documentar.** `design-system.md`: sección "Pantalla de Operación" con zonas, regla de reparto (reemplaza al centrado exacto), atajos y celular. `CHANGELOG.md`: entrada en "Sin publicar". `REPORTE_AUTOEVAL.md`: evidencia de C11, E01, G01–G04, G09 y A01.
- [ ] **Step 9: Commit** — `docs: pantalla de Operación con indicadores y paneles`

## Fuera de alcance

- Header superior, incluidos los tiempos transcurridos de los relojes (C13, C15) que están en `feature/rediseñomapa`.
- Cumplimiento por turno: el backend no lo calcula.
- Unir esta rama con `feature/rediseñomapa`: ambas cambian los mismos archivos; conviene decidir cuál se integra antes de abrir el PR.
