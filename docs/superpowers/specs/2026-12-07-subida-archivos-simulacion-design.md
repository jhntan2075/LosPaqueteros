# Subida de archivos en la Simulación: diseño

Fecha: 2026-12-07 · Estado: aprobado

## Intención

Quien configura una simulación (sobre todo "hasta el colapso" o un periodo largo) sube muchos archivos: un
`ventas.AAAAMM.txt` y un `bloqueo.AAMM.txt` por mes, hasta unos 60 de pedidos y 36 de bloqueos. Hoy esa subida
tarda demasiado y no se entiende qué pasa mientras tanto. Los archivos **cambian de una simulación a otra**, así
que volver a subirlos es lo esperado; no se busca evitar la resubida.

Se quiere que la subida sea **más corta** y **visible**: que el usuario vea qué archivo va, cuáles están
listos, cuáles fallaron y por qué, y que pueda seguir configurando el resto mientras tanto.

## Cómo funciona hoy (lo que se encontró)

- `ConfiguracionEscenario.tsx` sube los archivos de un tipo **uno tras otro** (`await` en un bucle). El primero
  crea el lote en el servidor y los demás se agregan a ese lote.
- Cada archivo de pedidos tiene unas 18 000 líneas (~500 KB). El servidor lo valida (`CargadorPedidos.validar`)
  y lo inserta fila por fila en MySQL (`RepositorioPedidoJpa.guardarTodos`, lotes JDBC de 1 000, con
  `rewriteBatchedStatements`). Antes consulta `mesesDelLote` y `tieneEjecucion`. Con 60 meses son ~1,1 millones de
  filas.
- La pantalla solo muestra "Revisando el archivo…". No dice cuál archivo va, cuántos faltan ni cuánto tarda.
  No se puede cancelar.
- Si un archivo es rechazado, el bucle se detiene (`break`) y los siguientes no se intentan.
- "Quitar" borra **todos** los archivos de ese tipo, no uno. En el servidor, el lote anterior queda huérfano
  hasta reiniciar la API.
- Mientras se sube, "Ejecutar simulación" está bloqueado (`subiendo === null`).
- No hay arrastrar y soltar ni elegir una carpeta.
- El mes se toma del nombre del archivo (`mesDeArchivo`); si falta, el error aparece recién al elegir.

## Objetivos

1. Que subir N archivos tarde claramente menos que hoy (la meta numérica se fija con la medición, ver B).
2. Que cada archivo tenga una fila con su estado (en cola, subiendo, listo, con error) y se pueda quitar o
   reintentar **solo ese**.
3. Que se pueda arrastrar y soltar muchos archivos, o elegir una carpeta.
4. Que un archivo con error no detenga a los demás.
5. Que el usuario pueda seguir configurando las otras secciones mientras se sube.
6. Que quien use lector de pantalla o teclado tenga el mismo acceso (equivalente a arrastrar: botones).

## No objetivos

- Reutilizar archivos ya subidos entre simulaciones (se descartó: cambian y se prefiere resubir).
- Cambiar el formato de los archivos ni la gramática de validación.
- Rehacer la subida del día a día (`DialogoSubirPedidos`, `DialogoRegistrarBloqueo`): es otro flujo.
- Guardar la cola de subida si se recarga la página.
- Subir un zip.

## Anti-objetivos (sería un fracaso aunque "funcione")

- Que dos validaciones (cliente y servidor) se contradigan sobre qué archivo es válido.
- Que un archivo cancelado o quitado deje su mes ocupado en el lote y no se pueda volver a subir.
- Que el usuario ejecute una simulación con archivos a medio subir o con errores sin saberlo.
- Perder los avisos y textos que la rúbrica 91.EvaSw ya exige en esta pantalla.

## Restricciones

- Las pruebas de rúbrica existentes deben seguir pasando (`rubrica.simulacion.test.tsx` y afines).
- La web es React 18 + TypeScript + Tailwind; la API es Java 21 / Spring Boot 4 con MySQL.
- Límite de archivo del servidor: `APP_MAX_ARCHIVO` (20 MB por defecto).
- Los lotes de archivos los usa una sola simulación; uno que ya usa una simulación no admite más archivos.
- Microcopy en español, para usuarios no técnicos, sin jerga.

## Enfoques considerados

- **A. Rehacer la experiencia con el mismo servidor.** Filas por archivo, arrastrar y soltar, carpeta,
  subidas en paralelo, errores aislados, segundo plano. Bajo riesgo y es lo que más se nota; la inserción en la
  base sigue pesada.
- **B. Además, acelerar el servidor.** Medir cuánto tarda cada paso y ajustar el cuello de botella.
- **C. Un solo envío (zip o carpeta) con progreso en vivo.** Menos peticiones, pero obliga a preparar un zip y
  reintentar un archivo suelto es difícil.

**Elegido: A + B** (decisión del usuario). Se mide primero; la parte del servidor solo cubre lo que la medición
muestre como cuello de botella.

## Diseño

### 1. Estado de cada archivo

Cada archivo elegido es un elemento con: nombre, mes, estado, registros, líneas inválidas y mensaje.
Estados: **en cola**, **subiendo**, **listo**, **con error**, **cancelado**. La lista de un tipo (pedidos,
bloqueos, mantenimiento) se ordena por mes. El resumen del tipo dice, por ejemplo, "12 de 60 listos · 1 con error"
y se anuncia con `aria-live="polite"`. El estado se dice con texto e ícono, no solo con color.

### 2. Elegir archivos

- Una zona de la sección que acepta arrastrar y soltar muchos archivos a la vez.
- Botones **Elegir archivos** y **Elegir carpeta**. Con carpeta se toman solo los `.txt` que corresponden al tipo
  (por nombre) y se avisa cuántos se ignoraron.
- Antes de enviar, el navegador revisa solo lo que no depende de la gramática: extensión `.txt`, que no esté
  vacío, que no supere el límite del servidor, que se reconozca el mes por el nombre y que el mes no esté repetido.
  Un archivo que no pasa esto aparece en la lista con su motivo y **no** se envía. La validación de contenido
  (líneas) sigue siendo solo del servidor, para no tener dos fuentes de verdad.

### 3. Cola de subida

- El primer archivo de un tipo crea el lote; hasta que termina, los demás de ese tipo esperan. Luego se envían
  hasta **3 a la vez** por tipo. Los tres tipos pueden avanzar a la vez.
- Un archivo con error (líneas inválidas, mes repetido, red) pasa a "con error" y la cola sigue con los demás.
- Un error de red se puede **reintentar**; uno de contenido pide corregir el archivo y volver a elegirlo.
- Se puede **cancelar** lo que está en cola o subiendo (`AbortController`).
- "Quitar" en una fila retira solo ese archivo. "Quitar todos" retira el tipo completo.

### 4. Relación con el formulario

- Subir no bloquea el resto de la página. "Ejecutar simulación" queda deshabilitado solo mientras haya archivos
  en cola o subiendo, o con error sin resolver; el aviso lateral dice cuál es la razón y el número.
- La lista "Preparación" muestra el resumen por tipo ("12 de 60 listos") y salta a la sección.
- Al salir de la página con archivos subiendo, se pide confirmación.

### 5. Servidor

- **Quitar un archivo del lote:** nuevo `DELETE /api/archivos/{tipo}/{lote}` con el mes (o el nombre, en
  mantenimiento). Solo vale si ninguna simulación usa el lote. Sirve para "Quitar" una fila, para reintentar tras
  cancelar y para no dejar meses ocupados. Si cancelar la petición no impide que el servidor termine de guardar,
  el cliente llama a este borrado.
- **Medición (B):** en un archivo real de 18 mil líneas, cronometrar por separado la lectura, `validar`,
  `convertir`, `mesesDelLote`/`tieneEjecucion` y `guardarTodos`, con 1 y con 3 subidas simultáneas al mismo lote.
  Se hace sobre una base de pruebas, no sobre los datos del usuario.
- **Ajuste (B):** se corrige el paso que domine. Candidatos, en el orden en que se revisarían: tamaño del lote de
  inserción, el índice único `uq_pedido_archivo` durante la carga, consultas repetidas por archivo y
  conversión en dos pasadas. Si ningún paso domina, B termina con la medición documentada.
- **Meta propuesta (mía):** un archivo de 18 mil líneas guardado en unos 2 s o menos. Se confirma o se ajusta con
  la medición.

### 6. Textos

Microcopy breve, en el idioma del usuario: "Arrastra los archivos aquí o…", "12 de 60 listos", "En cola",
"Guardando…", "Listo", "No se pudo subir · Reintentar", "3 líneas no respetan el formato (12, 40…)". Los avisos que
la rúbrica ya exige se conservan.

## Decisiones mías (revisables)

- 3 subidas simultáneas por tipo; el primer archivo de cada tipo va solo.
- La validación de contenido se queda en el servidor; el navegador revisa solo nombre, mes, tamaño y repetidos.
- Se agrega un endpoint de borrado de un archivo del lote (necesario para quitar uno solo y para cancelar bien).
- Sin porcentaje por archivo: el tiempo pesa en el servidor, no en la red, así que un porcentaje engañaría. Se
  muestra el conteo global ("12 de 60").
- Sin estimación de tiempo restante en esta versión.
- Meta de ~2 s por archivo grande: propuesta, a validar con la medición.

## Qué se deja al constructor

Nombres de componentes y archivos nuevos, el detalle visual de la fila (se parte del diseño actual de
`FilaArchivo`), la forma exacta del endpoint de borrado y cómo se organiza la prueba de medición.

## Verificación

- Pruebas de la cola (orden, paralelismo, error aislado, reintento, cancelar, quitar una).
- Pruebas de DOM de la sección (arrastrar y soltar, carpeta, resumen anunciado, "Ejecutar" bloqueado y liberado).
- Pruebas del endpoint de borrado y de que un mes quitado se puede volver a subir.
- Pruebas de rúbrica existentes sin cambios.
- Medición antes y después, anotada en este documento.

## Medición (resultado)

Prueba opt-in `MedicionImportacionTest` (`-Dmedicion=true -Dmeses=61`), sobre **H2 en memoria** y archivos de ~17 mil
líneas, subiendo los meses uno tras otro al mismo lote.

| Paso | Antes | Después |
|---|---|---|
| Validar que el lote existe y que el mes no está repetido (`mesesDelLote`, `tieneEjecucion`) | crecía con los meses del lote: ~70–80 ms por archivo con 61 meses | constante (una fila del lote; sin ordenar ni contar) |
| Insertar las líneas | ~160–190 ms por archivo | sin cambios: domina el tiempo |
| 60 archivos seguidos | — | ≈ 6,2 s en total |

- Lo único que crecía con el tamaño del lote era la validación; se dejó constante. El resto del tiempo es el insert
  y no se tocó.
- **MySQL real (medido después):** la misma prueba contra MySQL 8.0.40 en un contenedor aparte (puerto 3307, sin tocar
  la base de desarrollo), con `rewriteBatchedStatements=true` como en `application.yml`:

  | Concepto | Resultado (60 archivos de enero 2026 a diciembre 2030) |
  |---|---|
  | Total de `importar.ejecutar` | 27 760 ms (**462 ms por archivo**) |
  | Validar la existencia del mes y la ejecución | 2–4 ms por archivo, sin crecer con el lote |
  | Guardar (insertar las líneas) | ≈ 97 % del tiempo: de 100 ms (276 líneas) a ~1 s (18 mil líneas) |
  | Archivo más grande (18 195 líneas) | 2 003 ms: el único que llega a la meta de ~2 s; el resto de los grandes, ≤ 1 s |

  La meta de ~2 s por archivo grande se cumple. La medición es secuencial y local; con tres subidas a la vez el
  servidor serializa parte de las inserciones, así que el total real depende de la red y de la base del despliegue.
- En la web el cambio grande es de percepción y de paralelismo: el primer archivo va solo (crea el lote) y los demás
  suben de tres en tres, sin bloquear el formulario.
