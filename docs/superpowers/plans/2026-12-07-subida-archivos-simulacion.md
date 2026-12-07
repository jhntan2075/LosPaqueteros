# Subida de archivos en la Simulación: plan de implementación

> **Para quien ejecute:** usar superpowers:executing-plans (o subagent-driven-development) tarea por tarea. Los
> pasos usan casillas `- [ ]`.

**Meta:** que subir decenas de archivos de pedidos y bloqueos sea más corto y visible: una fila por archivo,
arrastrar y soltar, carpeta, subidas en paralelo, errores aislados y un servidor más rápido según medición.

**Arquitectura:** un hook de cola por tipo de archivo (`useColaArchivos`) con reglas puras en
`lib/archivosSimulacion.ts`; un componente `RanuraArchivos` que reemplaza a `RanuraArchivo`; en la API, un
`DELETE` para quitar un archivo de un lote y los ajustes que muestre la medición.

**Stack:** React 18 + TypeScript + Tailwind + vitest; Java 21 / Spring Boot 4 / JDBC / MySQL (H2 en pruebas).

**Spec:** `docs/superpowers/specs/2026-12-07-subida-archivos-simulacion-design.md`

## Restricciones globales

- Pruebas de rúbrica (`src/test/rubrica/*`) siguen verdes; solo se ajustan textos o nombres de botones que cambian
  por diseño (p. ej. "Quitar" por fila). Los textos "Guardado para esta simulación (mes 202603)" y
  "1 234 pedidos · 202603" se conservan.
- La validación de contenido es solo del servidor; el navegador revisa extensión, vacío, tamaño (20 MB), mes por
  nombre y repetidos.
- Microcopy en español, sin jerga. Estado con texto e ícono, no solo color.
- Commits sin línea de coautoría.
- Comandos: front `npx vitest run`, `npx tsc -b`, `npx oxlint` (PowerShell, ruta en minúsculas); API
  `./mvnw -o -q -pl paqtracker-api -am test` (Bash).

## Revisión de enfoque (casos que la spec no prueba)

- Un lote con meses ya subidos: si se quita el último, el lote desaparece; la cola debe volver a crear uno.
- Cancelar una subida en vuelo: el servidor puede terminar de guardar; se intenta quitar ese mes después.
- Dos archivos del mismo mes elegidos a la vez: el segundo queda "con error" sin enviarse.
- Elegir una carpeta con archivos de otro tipo o ajenos: se ignoran y se avisa cuántos.
- Recargar o salir con subidas en curso: se pide confirmación.

## Archivos

- Crear `paqtracker-web/src/lib/archivosSimulacion.ts` (+ `.test.ts`): reglas puras.
- Crear `paqtracker-web/src/hooks/useColaArchivos.ts` (+ `.test.tsx`): cola con paralelismo.
- Crear `paqtracker-web/src/components/simulacion/RanuraArchivos.tsx` (+ `.test.tsx`): interfaz.
- Modificar `ConfiguracionEscenario.tsx`, `services/servicioArchivos.ts`, `services/clienteApi.ts`,
  `types/simulacion.ts`, `test/rubrica/rubrica.simulacion.test.tsx`.
- API: `ControladorPedidos.java`, casos de uso y repositorios de pedidos, bloqueos y mantenimiento, más pruebas.
- Crear `paqtracker-api/tests/.../MedicionImportacionTest.java` (solo con `-Dmedicion=true`).

---

### Tarea 1: Medir la importación en el servidor

**Interfaces:** Produce la tabla de tiempos (anotada en la spec, sección "Medición") que decide la tarea 2.

- [ ] Prueba `MedicionImportacionTest` (`@EnabledIfSystemProperty(named="medicion", matches="true")`, Spring Boot
  con H2): sube en un mismo lote 12 meses reales de `datos/ventas.v20261126` con `CasoUsoImportarPedidos` y
  cronometra por archivo: lectura+`validar`, `convertir`, `mesesDelLote`, `tieneEjecucion`, `guardarTodos`.
- [ ] Ejecutar con `-Dmedicion=true -Dtest=MedicionImportacionTest` e imprimir la tabla; verificar si
  `mesesDelLote`/`tieneEjecucion` crecen con el tamaño del lote y qué paso domina.
- [ ] Anotar resultados en la spec. Commit.

### Tarea 2: Ajustar el servidor según la medición

**Interfaces:** Consume la tabla de la tarea 1.

- [ ] Corregir el paso dominante (candidatos: `tieneEjecucion` con `EXISTS ... LIMIT 1` en vez de `COUNT`,
  `mesesDelLote` sin escaneo del lote, tamaño de lote de inserción, conversión en una pasada).
- [ ] Repetir la medición y anotar antes/después. Pruebas del módulo de pedidos verdes. Commit.

### Tarea 3: `DELETE /api/archivos/{tipo}/{lote}` para quitar un archivo del lote

**Interfaces:** Produce `DELETE /api/archivos/pedidos/{lote}?mes=YYYYMM`, `.../bloqueos/{lote}?mes=YYYYMM` y
`.../mantenimiento/{lote}?archivo=nombre`; responde 204 (también si ya no estaba) y 409 si una simulación usa el
lote. Repositorios: `borrarMes(String lote, YearMonth mes)` en pedidos y bloqueos; `borrarArchivo(String lote,
String archivo)` en mantenimiento, todos `int` (filas borradas).

- [ ] Pruebas de integración: quitar un mes y volver a subirlo funciona; quitar con lote usado → 409; quitar algo
  inexistente → 204.
- [ ] Implementar repositorios, casos de uso y endpoints. Commit.

### Tarea 4: Reglas puras de la cola (`lib/archivosSimulacion.ts`)

**Interfaces:** Produce
`type EstadoArchivo = 'en-cola'|'subiendo'|'listo'|'error'`;
`interface ItemArchivo { id: string; archivo: File; nombre: string; mes: string; estado: EstadoArchivo; registros: number; lineasInvalidas: number[]; lote: string|null; motivo?: string }`;
`prepararArchivos(tipo, elegidos: File[], existentes: ItemArchivo[], respaldoMes: string|null): { items: ItemArchivo[]; ignorados: number }`;
`resumenCola(items): { total, listos, errores, pendientes }`; `mesesTexto(items): string`.

- [ ] Pruebas: extensión no `.txt` y vacío y mayor a 20 MB → error con motivo; mes por nombre; mes sin
  reconocer → error con el ejemplo del nombre; mes repetido (en lo ya subido o en lo elegido) → error
  "Ya hay un archivo de pedidos del mes 202603 para esta simulación"; orden por mes; mantenimiento por nombre
  repetido; `mesesTexto` lista hasta 6 meses ("meses 202603, 202604") y, con más, "60 meses, de 202601 a 205012".
- [ ] Implementar. Commit.

### Tarea 5: Hook de cola `useColaArchivos`

**Interfaces:** Consume la tarea 4 y `servicioArchivos.subirArchivo/quitarArchivo`. Produce
`useColaArchivos(tipo): { items; resumen; agregar(files: File[], respaldoMes): number; quitar(id); quitarTodos(); reintentar(id); hayEnCurso: boolean }`.
Reglas: sin lote, un solo archivo en vuelo; con lote, hasta 3; un error no detiene la cola; el lote es el del
primer `listo`; si no queda ninguno `listo`, el siguiente crea lote nuevo; quitar un `listo` llama a
`quitarArchivo`; cancelar uno en vuelo aborta y, si ya hay lote, intenta quitar su mes.

- [ ] Pruebas: orden y llamadas (`subirVentas(marzo,'202603')`, luego `(abril,'202604','corrida-abc')`);
  máximo 3 simultáneas; un rechazo no frena a los demás; reintentar; quitar uno; quitar el último permite lote
  nuevo; cancelar en vuelo; nunca se llama dos veces por el mismo mes.
- [ ] Implementar (`subirArchivo` recibe `AbortSignal`; `quitarArchivo` en `clienteApi`/`servicioArchivos`;
  404 al quitar cuenta como éxito). Commit.

### Tarea 6: Interfaz `RanuraArchivos` e integración

**Interfaces:** Consume la tarea 5. Produce el componente
`RanuraArchivos({ tipo, etiqueta, ayuda, respaldoMes, onEstado })` donde `onEstado(resumen, hayEnCurso)` informa
a `ConfiguracionEscenario`.

- [ ] Pruebas de DOM: zona de arrastrar y soltar y botones "Elegir archivos" / "Elegir carpeta"; carpeta ignora lo
  ajeno y avisa; una fila por archivo con estado en texto; resumen "12 de 60 listos · 1 con error" en
  `aria-live="polite"`; "Quitar <nombre>" por fila y "Quitar todos" con 2 o más; "Reintentar" en error de red.
- [ ] Integrar: reemplazar `RanuraArchivo`; "Ejecutar" bloqueado solo con archivos en curso o con error y el aviso
  lateral lo dice; "Preparación" muestra "12 de 60 listos"; `beforeunload` con subidas en curso; usar los lotes
  `archivos[0].lote` como hoy al crear la simulación.
- [ ] Actualizar `rubrica.simulacion.test.tsx` (botón "Quitar <nombre>", mock de `quitarArchivo`) y que el resto de
  la rúbrica siga pasando. Suite completa, `tsc`, `oxlint`. CHANGELOG. Commit.

### Tarea 7: Cierre

- [ ] Suites completas (web y API) verdes; resultados de medición en la spec; CHANGELOG; commit.

## Cobertura de la spec

Estado por archivo (4, 5, 6) · elegir con arrastrar/carpeta y revisión previa (4, 6) · cola paralela (5) · quitar
uno y `DELETE` (3, 5, 6) · "Ejecutar" y Preparación (6) · medición y ajuste (1, 2) · textos (6) · pruebas (todas).
