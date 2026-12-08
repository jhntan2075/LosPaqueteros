# Mapa a pantalla completa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un botón en el mapa de Operación y de la corrida de Simulación que amplía el módulo a pantalla completa real del navegador, con ampliado por CSS como respaldo.

**Architecture:** `usePantallaCompleta(ref)` pide `requestFullscreen` sobre el contenedor del módulo y sincroniza con `fullscreenchange`; sin API o si se rechaza, ese contenedor pasa a `fixed inset-0`. `useRaizDeVentanas()` devuelve `document.fullscreenElement ?? document.body` y es el destino de todo `createPortal` que hoy apunta a `document.body`. Un solo `BotonPantallaCompleta` sirve a los dos módulos.

**Tech Stack:** React 18, TypeScript, Vitest + Testing Library (jsdom), Tailwind, lucide-react.

**Spec:** [docs/superpowers/specs/2026-12-08-mapa-pantalla-completa-design.md](../specs/2026-12-08-mapa-pantalla-completa-design.md) · Prototipo: [docs/prototipos/mapa-pantalla-completa.html](../../prototipos/mapa-pantalla-completa.html)

## Global Constraints

- Textos de interfaz en español: "Pantalla completa" / "Salir de pantalla completa"; título en Operación con "(P)".
- Atajo **P** solo en Operación, sujeto a "Atajos de teclado" desactivables (WCAG 2.1.4); Simulación solo botón.
- El árbol de trabajo tiene cambios sin commit de la barra lateral: se edita encima, **sin commitear ni revertir** (la persona no pidió commits).
- Ampliado por CSS: `fixed inset-0 z-[45]` (sobre la barra superior z-40, bajo los diálogos z-50).
- Ningún `createPortal(…, document.body)` nuevo fuera de `useRaizDeVentanas` (lista permitida: `ColaPedidos.tsx`, pestaña Pedidos, sin mapa).

## Review Focus

- Pantalla completa activa cuando el navegador sale por su cuenta (Esc/F11): el botón y el estado vuelven a "no activa".
- `requestFullscreen` rechazada (promesa rechazada): cae al ampliado por CSS, sin error en consola.
- Ampliado por CSS + diálogo abierto + Esc: cierra el diálogo, no sale del ampliado (un Esc, una capa).
- Atajos de una tecla desactivados: P no hace nada.
- Aviso con "Deshacer" y diálogos se montan en el elemento ampliado y vuelven a `body` al salir.

---

### Task 1: Raíz de las ventanas

**Files:**
- Create: `paqtracker-web/src/hooks/useRaizDeVentanas.ts`
- Modify: `components/map/LeyendaMapa.tsx:239`, `hooks/useRegistroAveria.tsx:57`, `hooks/useRegistroBloqueo.tsx:31`, `components/reporte/DialogoReporteCierre.tsx:52`, `components/layout/Avisos.tsx` (`ProveedorAvisos`)
- Test: `paqtracker-web/src/hooks/useRaizDeVentanas.test.tsx`

**Interfaces:**
- Produces: `useRaizDeVentanas(): HTMLElement` — `document.fullscreenElement` si es un `HTMLElement`, si no `document.body`; se actualiza con `fullscreenchange`.

- [ ] **Step 1: Tests** en `useRaizDeVentanas.test.tsx`: (a) `renderHook(useRaizDeVentanas)` devuelve `document.body`; tras definir `document.fullscreenElement` (con `Object.defineProperty`) a un `div` y disparar `fullscreenchange` devuelve ese `div`, y al quitarlo vuelve a `body`; (b) un `createPortal` con la raíz aparece dentro del `div` ampliado; (c) **guardia**: con `import.meta.glob('../**/*.{ts,tsx}', { query: '?raw', eager: true })` excluyendo `*.test.*`, ningún archivo salvo `useRaizDeVentanas.ts` y `components/pedidos/ColaPedidos.tsx` contiene a la vez `createPortal(` y `document.body`.
- [ ] **Step 2: Ver que fallan** — `npx vitest run src/hooks/useRaizDeVentanas.test.tsx`; falla (módulo inexistente; guardia lista los 5 archivos).
- [ ] **Step 3: Implementar `useRaizDeVentanas`** con `useSyncExternalStore` (suscripción a `document` `fullscreenchange`).
- [ ] **Step 4: Reemplazar** `document.body` por la raíz en los 4 `createPortal`, llamando al hook al inicio del componente/hook; en `ProveedorAvisos`, envolver la región del aviso (`div` `fixed bottom-11…`) en `createPortal(…, raiz)`.
- [ ] **Step 5: Verificar** — `npx vitest run src/hooks/useRaizDeVentanas.test.tsx src/components/layout` pasa (los avisos siguen en `body` sin pantalla completa).

### Task 2: `usePantallaCompleta`

**Files:**
- Create: `paqtracker-web/src/hooks/usePantallaCompleta.ts`
- Test: `paqtracker-web/src/hooks/usePantallaCompleta.test.tsx`

**Interfaces:**
- Produces: `usePantallaCompleta(ref: RefObject<HTMLElement | null>): { activa: boolean; ampliadaPorCss: boolean; alternar: () => void }`. `activa` = nativa o por CSS.
- Consumes: `useCerrarConEscape(abierto, onCerrar, elemento?)` de `hooks/useCerrarConEscape`.

- [ ] **Step 1: Tests** (componente de prueba con `ref` y un botón): (a) con `requestFullscreen` simulado que fija `document.fullscreenElement` y dispara `fullscreenchange`, `alternar` activa; el `fullscreenchange` con `fullscreenElement = null` la desactiva (salida por Esc); (b) `alternar` estando activa llama `document.exitFullscreen`; (c) sin `requestFullscreen` → `ampliadaPorCss` true, y `alternar` de nuevo la quita; (d) `requestFullscreen` que rechaza → `ampliadaPorCss` true sin excepción; (e) con ampliado por CSS, `Escape` lo desactiva, pero con un `role="dialog"` registrado con `useCerrarConEscape` abierto solo cierra el diálogo.
- [ ] **Step 2: Ver que fallan** — `npx vitest run src/hooks/usePantallaCompleta.test.tsx`.
- [ ] **Step 3: Implementar** el hook: estado `nativa` (`document.fullscreenElement === ref.current`, sincronizado en `fullscreenchange`) y `css`; `alternar` según prueba (a)–(d); `useCerrarConEscape(css, () => setCss(false), ref)`.
- [ ] **Step 4: Verificar** que pasan.

### Task 3: Botón y Operación

**Files:**
- Create: `components/operacion/BotonPantallaCompleta.tsx`, `components/operacion/BotonPantallaCompleta.test.tsx`
- Modify: `components/operacion/ModuloOperacion.tsx`, `hooks/useAtajosOperacion.ts`, `components/operacion/DialogoAyudaOperacion.tsx`
- Test: `components/operacion/Operacion.pantallaCompleta.test.tsx`

**Interfaces:**
- Produces: `BotonPantallaCompleta({ activa, onAlternar, atajo? })` y `claseBotonMapa` (movida desde `ModuloOperacion`); `AccionAtajo` gana `'pantallaCompleta'` con tecla `p`.
- Consumes: `usePantallaCompleta` (Task 2); `useAnuncio` (`'pantalla-completa'`, `'Pantalla completa activada'` mientras `activa`).

- [ ] **Step 1: Tests**: el botón nombra "Pantalla completa" / "Salir de pantalla completa" con `aria-pressed` y `title` (con `(P)` si `atajo`); en `montarOperacion()` existe el botón junto a "Solo mapa"; clic → `requestFullscreen` llamado sobre el contenedor del módulo; tecla `p` también; con `localStorage` `paqtracker.atajosDesactivados` activa, `p` no la llama; el diálogo de ayuda lista la tecla P; con `fullscreenElement` = contenedor, el diálogo de registrar avería se monta dentro de él.
- [ ] **Step 2: Ver que fallan**.
- [ ] **Step 3: Implementar** el botón (`Maximize2`/`Minimize2`, `claseBotonMapa`); en `ModuloOperacion` envolver `AreaMapaPanel` en `div ref` (`flex min-h-0 min-w-0 flex-1 flex-col bg-superficie`, más `fixed inset-0 z-[45]` si `ampliadaPorCss`), añadir el botón tras "Solo mapa", la acción `pantallaCompleta` y la fila `{ tecla: 'P', accion: 'Pantalla completa (Esc para salir)' }`.
- [ ] **Step 4: Verificar** — `npx vitest run src/components/operacion` completo.

### Task 4: Simulación

**Files:**
- Modify: `components/simulacion/CorridaSimulacion.tsx`, `components/simulacion/EncabezadoCorrida.tsx`
- Test: `components/simulacion/CorridaSimulacion.test.tsx` (casos nuevos), `components/simulacion/EncabezadoCorrida.test.tsx`

**Interfaces:**
- Produces: `EncabezadoCorrida` gana `relojesEnLinea?: boolean` (true: ignora la ranura de la barra superior y pinta los relojes en línea).
- Consumes: `usePantallaCompleta`, `BotonPantallaCompleta`, `claseBotonMapa`.

- [ ] **Step 1: Tests**: la corrida muestra el botón "Pantalla completa"; al activarla (por `fullscreenchange`) el contenedor incluye la franja y el mapa; con una ranura de relojes en el contexto, los relojes salen en línea (`[data-tiempos="en-linea"]`) mientras está activa y vuelven a la ranura al salir; Detener abre su confirmación dentro del contenedor.
- [ ] **Step 2: Ver que fallan**.
- [ ] **Step 3: Implementar**: `ref` en el contenedor raíz de `CorridaEnVivo` (con `bg-superficie` y `fixed inset-0 z-[45]` si `ampliadaPorCss`), botón en `controlesExtra` (sin atajo), `relojesEnLinea={pc.activa}`.
- [ ] **Step 4: Verificar** — `npx vitest run src/components/simulacion`.

### Task 5: Verificación final y cierre

- [ ] **Step 1:** `npx tsc -b` sin errores; `npx oxlint` sin errores nuevos.
- [ ] **Step 2:** `npx vitest run` completo (incluye la rúbrica 91.EvaSw); sin fallos nuevos.
- [ ] **Step 3:** Actualizar el estado del spec a "aplicado, sin commit" y añadir una línea al `CHANGELOG.md` siguiendo su formato.
- [ ] **Step 4:** Comprobación en navegador del flujo real (pantalla completa nativa) con el prototipo como referencia, si la API corre; si no, decirlo.
