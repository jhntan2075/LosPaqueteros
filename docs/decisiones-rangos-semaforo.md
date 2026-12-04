# Rangos del semáforo configurables: decisiones (punto 6 de la evaluación)

Fecha: 05-11-2026. No hubo tiempo de consultar al profesor; estas son las decisiones que tomó el equipo.
Si el profesor indica otra cosa, se corrigen aquí.

## Qué se configura

Hay tres semáforos. Todos se guardan como fracciones entre 0 y 1, y la interfaz los muestra en %.

| Semáforo | Mide | Umbrales | Regla | Por defecto | Lo calcula |
|---|---|---|---|---|---|
| Holgura del pedido | holgura restante / plazo | rojo, ámbar | rojo < ámbar | 15 % / 40 % | API |
| Stock de almacenes (verde = abastecido; LE-078) | stock / capacidad | vacío, rojo, ámbar | vacío < rojo < ámbar | 0 / 20 % / 50 % | color: interfaz; alerta: API |
| Carga de unidades | carga / capacidad | vacío, ámbar, rojo | vacío < ámbar < rojo | 0 / 70 % / 90 % | interfaz |

## Colores del almacén (30-11-2026)

El almacén intermedio se pinta **verde cuando está lleno y rojo cuando está bajo o vacío** (el vacío va hueco).
La unidad se sigue leyendo al revés: verde con espacio, rojo casi llena. Antes el almacén usaba el sentido de
la unidad (rojo = lleno, cortes 50 % / 80 %).

- Los cortes son los de la alerta de stock bajo, así el color y la alerta nunca se contradicen.
- No hubo cambio de API ni de base: el diálogo guarda esos cortes en `inventario` y el vacío en
  `ocupacionAlmacen.vacio`. Como la API exige vacío < ámbar < rojo en `ocupacionAlmacen`, ahí manda
  `ambar` = corte rojo y `rojo` = corte ámbar del stock, que la interfaz no lee.
- Desapareció el aviso "Casi lleno" de un almacén.

## Decisiones

1. **Estado vacío configurable con un umbral.** La unidad o el almacén es *vacío* si su fracción es
   ≤ `vacio`. Con 0 (por defecto) solo cuenta como vacío lo que no tiene carga, como antes.
   Sin carga o con capacidad 0 siempre es vacío. La holgura no tiene estado vacío.
2. **Globales para el día a día; propios para cada simulación (04-12-2026).** Los rangos globales se guardan
   en la tabla `rangos_semaforo` (migración V6), que tiene una sola fila, y rigen la operación día a día.
   Cada simulación lleva los suyos: se eligen en la sección "Semáforos" del formulario de una simulación
   nueva, se guardan con la ejecución (nodo `semaforo` del JSON `parametros`, sin migración) y no cambian
   aunque después se modifiquen los globales. Si el formulario no los toca, el servidor copia los globales
   vigentes al crearla, de modo que toda simulación nueva queda con sus rangos fijados. Las simulaciones
   históricas devuelven los rangos con que corrieron (o nada, si se guardaron antes de este cambio).
3. **Valores iniciales.** La migración pone como `DEFAULT` los valores de la tabla de arriba. Al arrancar,
   si la tabla está vacía, la API crea la fila. Los cortes de holgura e inventario salen de
   `APP_SEMAFORO_*` y `APP_INVENTARIO_*`. Desde entonces esas variables ya no tienen efecto: manda la base.
4. **Rigen sin reiniciar.** La API tiene los globales en memoria y los consulta cada vez que calcula un nivel
   del día a día; una simulación usa los suyos, fijos desde que se crea.
   Un cambio aparece en la siguiente difusión STOMP, es decir, dentro de un Sc (1 s). En la interfaz,
   quien guarda ve el cambio al instante en el mapa, los paneles y la leyenda. Las otras pestañas abiertas
   reciben al instante los niveles que calcula la API (holgura y stock bajo). Los de carga y stock, y los
   textos de la leyenda, los toman al recargar la página.
5. **Validación en dos capas.** El diálogo valida antes de enviar y la API vuelve a validar
   (`RangosSemaforo`). Responde 400 si:
   - falta un umbral o un grupo;
   - un valor no es numérico o está fuera de [0, 1];
   - no se respeta el orden de la tabla. Los umbrales iguales no se aceptan.
6. **Dónde está la opción.** Los globales, en la leyenda del mapa de Operación ("Capas y leyenda" →
   "Configurar rangos"). Los de una simulación, en el formulario de "Nueva simulación" (sección
   "06 Semáforos", con "Personalizar rangos" y "Volver a los globales"); también se pueden partir de otra
   simulación con "Duplicar configuración". Durante una simulación la leyenda muestra sus rangos y no ofrece
   editar los globales. No hay autenticación (es una exclusión de alcance), así que cualquiera que
   use la interfaz puede cambiarlos.

## Límites conocidos

- Otra pestaña ya abierta no recibe los rangos nuevos de carga y stock, porque no van por STOMP. Los toma
  al recargar.
- Los colores del semáforo siguen fijos. Lo configurable son los rangos.
- El estimador de holgura de "Registrar pedido" (`lib/factibilidad.ts`) usa los mismos cortes. Su borde
  ámbar/verde (`>`) no coincide con el de la API (`>=`); esa diferencia ya existía y no se cambió.
