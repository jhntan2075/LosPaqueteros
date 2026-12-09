// Forma común de los paneles flotantes de la esquina izquierda del mapa (Capas, Leyenda y Filtros): un encabezado
// fijo para que cerrar siga a mano al desplazarse y el mismo cuerpo. Leyenda y Filtros comparten ancho; Capas, que
// solo lleva cinco casillas, es más angosto.

/** Ancho (px) de Leyenda y Filtros; el mapa reserva este ancho más el borde y el aire cuando uno está abierto. */
export const ANCHO_PANEL_MAPA = 256;
/** Ancho (px) de Capas: lo que piden su etiqueta más larga («Almacenes») y el pie («2 ocultas» + «Mostrar todas»). */
export const ANCHO_PANEL_CAPAS = 176;

/** Ancho de Leyenda y Filtros. En una pantalla más angosta que el panel se limita al ancho disponible. */
export const CLASE_ANCHO_PANEL_MAPA = 'w-[256px] max-w-[calc(100vw-24px)]';
/** Ancho de Capas. */
export const CLASE_ANCHO_PANEL_CAPAS = 'w-[176px] max-w-[calc(100vw-24px)]';

/** Cuerpo del panel, sin ancho. */
export const CLASE_PANEL_MAPA = 'min-h-0 overflow-y-auto bg-superficie border border-neutral-200 rounded-card shadow-overlay cursor-default';

/** Encabezado con el título y el cierre; queda fijo arriba mientras el cuerpo se desplaza. */
export const CLASE_ENCABEZADO_PANEL = 'sticky top-0 z-10 h-9 pl-3 pr-2 flex items-center border-b border-neutral-200 bg-superficie';
