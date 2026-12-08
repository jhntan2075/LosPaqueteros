# Mapa a pantalla completa (Operación día a día y corrida de Simulación)

Fecha: 2026-12-08 · Estado: **aprobado y aplicado en la aplicación (2026-12-08); pruebas en verde; sin commit.** Plan: [2026-12-08-mapa-pantalla-completa.md](../plans/2026-12-08-mapa-pantalla-completa.md). Prototipo: [mapa-pantalla-completa.html](../../prototipos/mapa-pantalla-completa.html). Ajustes al aplicar: el botón no lleva `aria-pressed` (su nombre ya cambia a «Salir de pantalla completa»; ambos a la vez se leerían al revés) y el ampliado por CSS usa `z-[45]`.

## 1. Intención

Que quien mira el mapa pueda verlo a pantalla completa real del navegador, en Operación y en la corrida de Simulación, con el mismo botón en el mismo lugar. Es una ampliación de la vista, no una vista nueva: el mapa, el panel flotante y los avisos funcionan igual.

**Objetivos:** un botón junto a "Solo mapa" · salir con el mismo botón o con Esc · todo lo que flota sobre el mapa sigue visible y operable en pantalla completa (diálogos, avisos con "Deshacer", reloj de la corrida) · en Simulación se conservan pausa, velocidad, Detener y progreso.

**No-objetivos:** pantalla completa de toda la página · recordar la preferencia · entrar sola · cambiar "Solo mapa" (sigue independiente y combinable).

**Antiobjetivo:** que algo que hoy se ve o se puede hacer (registrar una avería, confirmar Detener, deshacer, ver los relojes) deje de verse en pantalla completa sin avisar.

## 2. Qué se sabe del código

- Operación y Simulación comparten `AreaMapaPanel` y `GridMap`. El botón entra por `controlesExtra`, como "Solo mapa".
- El navegador solo pinta el elemento ampliado y lo que lleva dentro. Hoy hay cosas que se montan **fuera** de los módulos:
  - `createPortal(…, document.body)`: rangos del semáforo (`LeyendaMapa`), registro de avería (`useRegistroAveria`), registro de bloqueo (`useRegistroBloqueo`), reporte de cierre (`DialogoReporteCierre`).
  - El aviso con "Deshacer" (`ProveedorAvisos`, `fixed` en la raíz de `App`).
  - Los relojes de la corrida se pintan en la barra superior (`ContextoRanuraRelojes`), que queda oculta.
- Los diálogos de ayuda y de Detener ya viven dentro del módulo: no necesitan cambio.
- iPhone no ofrece pantalla completa a páginas web.

## 3. Enfoques

1. **Pantalla completa del módulo, con ventanas montadas dentro (elegido).** Se amplía el elemento que contiene el mapa (en Simulación, también la franja de control) y las ventanas se montan en el elemento ampliado cuando lo hay. Más código, pero el navegador no cambia nada fuera del módulo y la página queda intacta al salir.
2. Pantalla completa de todo el documento más ocultar la barra de la app. Más barato (las ventanas no se tocan), pero se descartó por preferencia del equipo.
3. Solo ampliado dentro de la app, sin API del navegador. Más simple, pero deja visibles la barra de direcciones y las pestañas.

Se descartó ampliar solo el área del mapa en Simulación: dejaba fuera pausa, velocidad y Detener justo cuando más se usan.

## 4. Diseño

- **`usePantallaCompleta(ref)`** → `{ activa, alternar }`. Llama a `requestFullscreen` sobre el elemento y sincroniza `activa` con `fullscreenchange`, así que Esc o F11 nunca la desalinean. Si el navegador no la ofrece (iPhone) o la rechaza, usa un **ampliado por CSS** (`fixed inset-0`, bajo los diálogos) con la misma interfaz. *Es una decisión mía, para que el botón funcione en todos los equipos.*
- **`useRaizDeVentanas()`** → `document.fullscreenElement ?? document.body`, reactivo a `fullscreenchange`. Los cinco montajes anteriores pasan a `createPortal(…, useRaizDeVentanas())`. El ampliado por CSS no la necesita: los diálogos son `fixed` y quedan por encima.
- **Elemento ampliado.** Un contenedor `div` en cada módulo: en `ModuloOperacion`, alrededor de `AreaMapaPanel`; en `CorridaEnVivo`, el contenedor que ya reúne `EncabezadoCorrida` y el área. Lleva fondo propio (`bg-superficie`).
- **Relojes de la corrida.** Con la pantalla completa activa, `EncabezadoCorrida` los pinta en línea (el camino que ya existe cuando no hay barra superior).
- **`BotonPantallaCompleta`** (en `components/operacion/`, usado por ambos módulos): ícono `Maximize2`/`Minimize2`, `aria-pressed`, nombre "Pantalla completa" / "Salir de pantalla completa", mismo estilo que "Solo mapa" (`claseBotonMapa`). El foco se queda en el botón. Se anuncia el cambio por `useAnuncio` (lectores de pantalla).
- **Atajo P** en Operación (`useAtajosOperacion`), listado en `DialogoAyudaOperacion` y sujeto a la preferencia "desactivar atajos de una tecla" (WCAG 2.1.4). Simulación no tiene atajos: solo botón. Con Esc, el navegador sale por su cuenta.
- **Prevención de regresión:** un test que falla si aparece un nuevo `createPortal(…, document.body)` en `src` fuera de la lista permitida. *Decisión mía.*

## 5. Pruebas

jsdom no tiene la API: se simula `requestFullscreen`, `exitFullscreen`, `fullscreenElement` y el evento `fullscreenchange`. Casos: entrar y salir por botón; sincronía cuando el navegador sale por su cuenta; ampliado por CSS sin API; atajo P y su desactivación; destino de los cinco montajes con y sin pantalla completa; relojes en línea en Simulación; el botón existe en ambos módulos. Se corre además la suite de rúbrica (91.EvaSw) para no perder ningún ítem.

## 6. Notas

- El árbol de trabajo tiene cambios de la barra lateral sin commit en archivos que esto también toca (`ModuloOperacion.tsx`, `DialogoAyudaOperacion.tsx`, `CorridaSimulacion.test.tsx`). Se construye encima, sin revertirlos ni commitearlos.
- Queda al implementador: posición exacta del botón entre los controles, z-index del ampliado por CSS y el texto de la ayuda.
