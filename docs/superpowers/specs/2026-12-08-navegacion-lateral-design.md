# Navegación lateral flotante (reemplaza la barra superior)

## Intención
Dar más tamaño al mapa. La barra superior (52 px) costaba alto en una pantalla donde el mapa 70:50 está limitado por el
alto; las bandas laterales sobraban. Un riel a la izquierda usa esas bandas.

## Metas / no metas
- Metas: más alto útil para el mapa; cuatro módulos alcanzables en cualquier ancho; cumplir la rúbrica 91.EvaSw (C12–C16,
  C35–C39, C2–C4, E01, G01–G04).
- No metas: nombre de usuario o avatar; botón para abrir o cerrar el riel; cambiar la información de los relojes.
- Anti-meta: que el riel tape controles del mapa o que la conexión caiga en un sitio donde nadie la mire.

## Alternativas consideradas
1. **Barra lateral anclada** (con nombres, 200 px): -5,6 % de mapa con el panel abierto en 1366 px. Descartada.
2. **Riel flotante, icono solo, despliegue por permanencia** (elegida): -6,4 % solo con el panel abierto en 1366 px y
   sin costo con él cerrado; el despliegue no empuja el contenido.
3. Menú de hamburguesa: oculta la navegación (heurística 6) y añade un clic.

## Decisiones
- Riel `fixed left-3 top-3`, 48 px; despliegue a 192 px tras 500 ms de ratón quieto; foco de teclado, al instante.
- Celular: barra inferior de 56 px con nombres siempre visibles.
- Conexión: junto a los relojes, con texto bajo el turno (ambos dicen cuán fresco es el dato), para que el estado real se vea siempre.
- Tema: interruptor claro/oscuro en su propia barra, abajo a la izquierda, fuera del riel (preferencia, no destino; en celular, solo en Configuración, que también ofrece «automático»). Cerrar sesión: al pie del riel y en Configuración.
- Relojes: tarjeta vertical bajo el buscador, en el borde izquierdo del mapa (`GridMap.tiempos`; reloj de operación con su
  turno y conexión debajo, y debajo el real; en la corrida, los cuatro bloques apilados), plegable a una píldora, y una fila a la derecha del encabezado
  de cada página (`ContextoTiempos`). En celular, en la fila del buscador (que queda como lupa).

## Pendiente para quien construye
Con el panel derecho abierto o en 1366 px la tarjeta (176–208 px) roza la esquina vacía del mapa; el usuario puede plegarla.
La alternativa descartada fue subir el margen superior del mapa, que devuelve ~28 px de alto.
