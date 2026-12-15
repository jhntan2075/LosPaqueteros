import React, { useState, useRef, useEffect, useLayoutEffect, useImperativeHandle, forwardRef, useMemo, useContext } from 'react';
import { ZoomIn, ZoomOut, Grid3x3, Layers, MapIcon, ListFilter, X } from 'lucide-react';
import { ALMACENES, MALLA_ALTO_KM, MALLA_ANCHO_KM, TIPOS_UNIDAD, UNIDADES, type IdAlmacen } from '../../config/dominio';
import { alertaStockBajo, NOMBRE_CARGA, NOMBRE_STOCK, NOMBRE_HOLGURA, SITUACION_UNIDAD, nombreAveria } from '../../config/glosario';
import { useCerrarConEscape } from '../../hooks/useCerrarConEscape';
import { cn } from '../../lib/clases';
import { useTamanoElemento } from '../../hooks/useTamanoElemento';
import { capitalizar, faltaParaLimite, formatearMomento, fraseHolgura, minutosDeHolgura, textoMargen } from '../../lib/formato';
import { ContextoDatosOperacion, useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useDeslizamientoUnidades } from '../../hooks/useDeslizamientoUnidades';
import {
  acercarEn,
  escalaDeEncuadre,
  escalaMinimaPermitida,
  esquinaSuperiorIzquierda,
  filaEnPantalla,
  limitarVista,
  nodoEn,
  pasoCuadricula,
  escalaMarcador,
  proyectar,
  trazado,
  vistaCompleta,
  type Lienzo,
  type Vista,
} from '../../lib/malla';
import { opcionesBusqueda, type OpcionBusqueda } from '../../lib/busquedaMapa';
import { agruparUnidades, SIN_AGRUPACION, type Agrupacion, type Marcador } from '../../lib/agrupacionUnidades';
import { distanciaManhattan } from '../../lib/factibilidad';
import { almacenEn, destinoCargaAveriada, fueraDelAlmacen, motivoRescate, ocupacionAlmacenes, ocupacionFlota, rotuloRescate, textoRescate } from '../../lib/operacion';
import { almacenPasaFiltros, cantidadFiltros, guardarFiltros, leerFiltros, NIVELES_RUTA, nivelRutaDe, SIN_FILTROS, unidadPasaFiltros, type FiltrosMapa as Filtros } from '../../lib/filtrosMapa';
import { COLOR_STOCK, NIVELES_CARGA, nivelDeOcupacion, type NivelCarga } from '../../lib/semaforo';
import { destinoResaltado, unidadesResaltadas, type SeleccionResaltable } from '../../lib/envios';
import { colocarRotulos, type Estorbo } from '../../lib/rotulosMapa';
import { carrilesDeRutas, grupoDeRuta, segmentosDeTramos, tramosPendientes, trazoDeRuta, type Sentido } from '../../lib/rutasMapa';
import { colorDeUnidad, iconoDeUnidad } from './iconosVehiculo';
import { CAPAS, TODAS_LAS_CAPAS, type Capa } from './capas';
import { PanelCapas } from './PanelCapas';
import { ANCHO_PANEL_CAPAS, ANCHO_PANEL_MAPA } from './panelesMapa';
import { FiltrosMapa, type ConteosFiltros } from './FiltrosMapa';
import { BuscadorMapa } from './BuscadorMapa';
import { IndicadoresGlobales } from './IndicadoresGlobales';
import { LeyendaMapa } from './LeyendaMapa';
import {
  AlmacenCentral,
  AlmacenIntermedio,
  AreaClic,
  COLOR_RUTA_RECORRIDA,
  ESCALA_ICONO,
  COLOR_EN_ENTREGA,
  InsigniaAveria,
  InsigniaRefrigerio,
  InsigniaStockBajo,
  COLOR_BLOQUEO,
  MarcaBloqueo,
  MarcadorGrupo,
  RADIO_MARCADOR_PX,
  TramoBloqueado,
  MarcadorDestino,
  RADIO_MARCADOR_DESTINO,
} from './simbolos';
import haloSeleccion from '../../assets/figma/pedidos/halo.svg';
import type { Coordenada } from '../../types/domain';
import type { AlmacenOperacion, BloqueoOperacion, PedidoOperacion, UnidadOperacion } from '../../types/operacion';
import type { NivelHolgura } from '../../types/pedidos';
import { useTemaOscuro } from '../../hooks/useTemaOscuro';

/** Destino de un pedido a bordo, dibujado como pin con el color de su holgura. */
export interface DestinoMapa {
  pedido: string;
  destino: Coordenada;
  nivel: NivelHolgura;
  /** Holgura ya formateada ("00:16"): margen con el que llega la unidad a esta parada, no lo que falta desde ahora. */
  holgura: string;
  unidad: string;
}

/**
 * Lo que el mapa resalta: un pedido (todas sus rutas), una fracción (solo la ruta de su unidad), una unidad o
 * un almacén. Al tocar el mapa solo se eligen pedidos, unidades y almacenes; la fracción se elige en el panel.
 */
export type ObjetoMapa = SeleccionResaltable;

/** Objeto bajo el cursor: muestra su tooltip. Los bloqueos tienen tooltip pero no se seleccionan. */
type ObjetoHover = { tipo: ObjetoMapa['tipo'] | 'bloqueo' | 'grupo'; codigo: string };

export interface GridMapHandle {
  /**
   * Centra el mapa en un nodo, acercando si hace falta para que se distinga. Devuelve false si el
   * mapa aún no midió su contenedor y no pudo centrar.
   */
  centrarEn: (punto: Coordenada) => boolean;
  /** Deja un nodo a la vista sin cambiar el zoom: solo desplaza si quedó fuera del área libre. */
  mostrar: (punto: Coordenada) => void;
  /** Lleva el foco al campo de búsqueda del mapa (atajo de teclado). */
  enfocarBuscador: () => void;
  /** Abre o cierra el panel de Capas y leyenda (atajo de teclado). */
  alternarLeyenda: () => void;
}

interface GridMapProps {
  unidades: UnidadOperacion[];
  destinos: DestinoMapa[];
  bloqueos: BloqueoOperacion[];
  /** Stock de los almacenes con su semáforo de inventario; sin datos se dibujan sin stock. */
  almacenes?: AlmacenOperacion[];
  seleccion: ObjetoMapa | null;
  /** Ancho ocupado por un panel flotante a la derecha; los controles de zoom se corren a su izquierda. */
  anchoPanelDerecho?: number;
  /** Celular: deja libres de ciudad las franjas del buscador (arriba) y de los controles (abajo). */
  reservaControles?: boolean;
  /**
   * Operación: el mapa llena su columna y los controles van en los márgenes que deja la ciudad. Con margen
   * amplio llevan su nombre; con margen angosto quedan como íconos en un carril a cada lado.
   */
  controlesAlMargen?: boolean;
  /** Pedidos en riesgo por nivel del semáforo de holgura. */
  riesgo: { rojo: number; ambar: number };
  onSeleccionar: (objeto: ObjetoMapa) => void;
  /** Clic en el objeto ya seleccionado: lo deselecciona. Sin valor, el clic lo vuelve a seleccionar. */
  onQuitarSeleccion?: () => void;
  onAbrirIncidencias: () => void;
  /** Píldora de averías: va a la flota, donde se ve el detalle de cada unidad. Sin valor, va a Incidencias. */
  onAbrirAverias?: () => void;
  /** Indicador de ocupación de la flota; sin valor, va adonde va la píldora de averías. */
  onAbrirFlota?: () => void;
  /** Indicador de ocupación de los almacenes; sin valor, el indicador solo informa. */
  onAbrirAlmacenes?: () => void;
  onHoverCoordenada?: (coord: Coordenada) => void;
  /** Píldoras de riesgo, bloqueos y averías e indicadores de ocupación sobre el mapa. Con false solo queda el buscador. */
  indicadoresEnMapa?: boolean;
  /** Muestra el nodo bajo el cursor (x · y en km) en la esquina inferior derecha. */
  mostrarCoordenadas?: boolean;
  /**
   * La vista queda acotada a la malla 70 × 50: sin alejarse más que la vista completa, con margen de 28 px, sin
   * rótulos de ejes. Sin valor, se conserva el desplazamiento libre (Simulación, donde un panel flota encima).
   */
  acotada?: boolean;
  /** Resalta un total: lo que no cuenta se atenúa (el objeto seleccionado nunca). null o sin valor, nada. */
  foco?: { unidades: Set<string>; pedidos: Set<string> } | null;
  /** Controles propios de la pantalla, al final de la pila de zoom. */
  controlesExtra?: React.ReactNode;
  /**
   * Tiempos de la pantalla (relojes y conexión). En escritorio y tableta flotan bajo el buscador, a la izquierda de
   * la ciudad (`'tarjeta'`); si no caben, la ciudad se corre a la derecha para dejarles su ancho o, si así se achica
   * más, baja y van en la fila de arriba (`'fila'`), salvo que la pantalla los saque del mapa con `onTiemposFuera`.
   * En celular van siempre en la fila de arriba.
   */
  tiempos?: (disposicion: 'tarjeta' | 'fila') => React.ReactNode;
  /**
   * Si se da, la pantalla muestra los tiempos fuera del mapa cuando no caben a la izquierda de la ciudad (la
   * simulación, en su barra): se avisa con `true` y el mapa no los dibuja.
   */
  onTiemposFuera?: (fuera: boolean) => void;
  /** Ancho estimado (px) de los tiempos plegados, hasta medirlos en pantalla (Operación: la píldora con la fecha). */
  anchoTiempos?: number;
  /** El usuario movió la vista (arrastre, rueda, teclado o botones de zoom); no se llama al centrar por código. */
  onVistaMovida?: () => void;
  children?: React.ReactNode;
}

/**
 * La malla de 70 × 50 km se encuadra completa ('contener') con márgenes para que todos los
 * vehículos, almacenes y destinos se vean a la primera sin recortes. Los controles flotan sobre el mapa.
 */
/** Ancho del marco; Operación suma dos veces esta medida al dimensionar el recuadro del mapa. */
const MARCO_ACOTADO_PX = 28;
const LIENZO_BASE = { margen: 32, margenSuperior: 56, ajuste: 'contener' } as const;
/** Operación: marco fuera de la ciudad, el mínimo para que ningún símbolo de un borde se corte. */
const LIENZO_ACOTADO = { margen: MARCO_ACOTADO_PX, margenSuperior: MARCO_ACOTADO_PX, ajuste: 'contener', acotada: true } as const;

/** Franjas que ocupan en celular el buscador (arriba) y las dos filas de controles (abajo). */
const FRANJA_BUSCADOR_PX = 56;
const FRANJA_CONTROLES_CELULAR_PX = 136;
/** Con menos alto libre que este, la ciudad usa todo el lienzo aunque los controles la cubran en parte. */
const ALTO_MINIMO_ENTRE_FRANJAS_PX = 150;

/** Margen (px) a la izquierda de la ciudad que piden los controles con nombre: el buscador mide 176 más 12 de borde. */
const MARGEN_CONTROLES_AMPLIOS_PX = 188;
/** Carril (px) de los controles reducidos a íconos; también el del zoom, a la derecha. */
const CARRIL_CONTROLES_PX = 56;
/** Margen perimetral (px) de los controles flotantes sobre el mapa (left-3, top-3, bottom-3, right-3). */
const MARGEN_FLOTANTE_PX = 12;
/** Alto (px) que dejan libre los paneles izquierdos para las píldoras y la escala debajo de ellos. */
const ALTO_PILDORAS_AL_MARGEN_PX = 200;
const ALTO_PILDORAS_EN_FILA_PX = 80;
/** Tarjeta de tiempos: arranca bajo el buscador (top-14) y se mide plegada; hasta medirla se usa `anchoTiempos`. */
const TOPE_TIEMPOS_PX = 56;
const ALTO_TIEMPOS_PLEGADOS_PX = 36;
/** Aire mínimo (px) entre los tiempos y el borde de la ciudad. */
const AIRE_TIEMPOS_PX = 8;
/** Franja superior (px) que reserva la ciudad cuando los tiempos pasan a la fila de arriba: borde de 12, fila de 36,
 *  aire de 8 y el marco de 28, para que ni el marco quede debajo. */
const FRANJA_TIEMPOS_PX = 84;

/**
 * Márgenes laterales de la ciudad con los controles al margen (`derecho` es el total, con la barra de la derecha).
 * Con la ciudad a todo el alto: si a ambos lados sobra para los controles (el buscador a la izquierda; la barra y el
 * zoom a la derecha) queda centrada en la pantalla; si no, centrada en el área que deja la barra; si solo sobra para
 * el buscador y el carril del zoom, se corre a la derecha sin achicarse; y si no, los controles quedan como íconos
 * en un carril a cada lado.
 */
const margenesDeControles = (ancho: number, alto: number, anchoPanelDerecho: number) => {
  const libre = ancho - anchoPanelDerecho;
  const marco = 2 * MARCO_ACOTADO_PX;
  const anchoAAltoCompleto = (MALLA_ANCHO_KM * (alto - marco)) / MALLA_ALTO_KM;
  const laterales = (ancho - anchoAAltoCompleto) / 2;
  if (laterales >= Math.max(MARGEN_CONTROLES_AMPLIOS_PX, anchoPanelDerecho + 2 * CARRIL_CONTROLES_PX)) {
    return { compactos: false, izquierdo: MARCO_ACOTADO_PX, derecho: MARCO_ACOTADO_PX };
  }
  const escala = Math.max(0, Math.min((libre - marco) / MALLA_ANCHO_KM, (alto - marco) / MALLA_ALTO_KM));
  const sobra = libre - MALLA_ANCHO_KM * escala;
  if (sobra / 2 >= MARGEN_CONTROLES_AMPLIOS_PX) {
    return { compactos: false, izquierdo: MARCO_ACOTADO_PX, derecho: anchoPanelDerecho + MARCO_ACOTADO_PX };
  }
  if (sobra >= MARGEN_CONTROLES_AMPLIOS_PX + CARRIL_CONTROLES_PX) {
    // Se corre solo lo justo: a la derecha queda todo lo que sobre.
    return { compactos: false, izquierdo: MARGEN_CONTROLES_AMPLIOS_PX, derecho: anchoPanelDerecho + sobra - MARGEN_CONTROLES_AMPLIOS_PX };
  }
  return { compactos: true, izquierdo: CARRIL_CONTROLES_PX, derecho: anchoPanelDerecho + CARRIL_CONTROLES_PX };
};

const lienzoDe = (
  ancho: number,
  alto: number,
  acotada: boolean,
  anchoPanelDerecho: number,
  reservaControles: boolean,
  controlesAlMargen: boolean,
  reservaIzquierda = 0,
  reservaSuperior = 0,
): Lienzo => {
  const base = reservaSuperior > 0 ? { ...(acotada ? LIENZO_ACOTADO : LIENZO_BASE), margenSuperior: reservaSuperior } : acotada ? LIENZO_ACOTADO : LIENZO_BASE;
  const franjas =
    reservaControles && alto - FRANJA_BUSCADOR_PX - FRANJA_CONTROLES_CELULAR_PX >= ALTO_MINIMO_ENTRE_FRANJAS_PX
      ? { margenSuperior: FRANJA_BUSCADOR_PX, margenInferior: FRANJA_CONTROLES_CELULAR_PX }
      : {};
  // En celular (franjas arriba y abajo) no hay carriles laterales.
  if (controlesAlMargen && !reservaControles) {
    const { izquierdo, derecho } = margenesDeControles(ancho, alto, anchoPanelDerecho);
    // Con Leyenda, Filtros o Capas abiertos la ciudad se corre al espacio libre en vez de quedar debajo del panel;
    // a la derecha queda el carril del zoom.
    if (reservaIzquierda > izquierdo) {
      return { ancho, alto, ...base, margenIzquierdo: reservaIzquierda, margenDerecho: anchoPanelDerecho + CARRIL_CONTROLES_PX };
    }
    return { ancho, alto, ...base, margenIzquierdo: izquierdo, margenDerecho: derecho };
  }
  return { ancho, alto, ...base, ...franjas, margenDerecho: anchoPanelDerecho > 0 ? anchoPanelDerecho + 24 : base.margen };
};
/** Ancho medio estimado (px) de una letra de las coordenadas del marco (11 px). */
const ANCHO_LETRA_COORDENADA_PX = 6.5;
/** Ancho medio estimado (px) de una letra de un rótulo del mapa; conservador para letra de 11 a 13 px. */
const ANCHO_LETRA_ROTULO_PX = 7;
/** Franja superior ocupada por los controles flotantes: los rótulos del eje x se dibujan debajo. */
const FRANJA_CONTROLES_PX = 52;
/** Distancia al borde desde la que un objeto se considera a la vista. */
const MARGEN_A_LA_VISTA_PX = 24;
/** Desplazamiento máximo (px) para considerar un toque como clic y no como arrastre. */
const TOLERANCIA_CLIC_PX = 4;
/**
 * Zoom mínimo al centrar en un objeto, como múltiplo de la vista completa: acerca lo mismo en cualquier pantalla y no
 * baja el zoom que el usuario ya tenía.
 */
const FACTOR_ZOOM_AL_CENTRAR = 1.8;
/** Tope del zoom extra (veces la vista completa) con que se centra un objeto cercano a un borde de la malla acotada. */
const FACTOR_ZOOM_MAXIMO_AL_CENTRAR = 3;
/** Zoom de los botones y de las teclas + y -. */
const FACTOR_BOTON = 1.25;
/** Desplazamiento de las flechas del teclado. */
const PASO_TECLADO_PX = 80;
/** Duración de las transiciones de la vista: corta, para que se sienta inmediata pero continua. */
const DURACION_ANIMACION_MS = 200;

/** Sin animación si el usuario pidió menos movimiento o el entorno no puede animar. */
const sinAnimacion = () =>
  typeof requestAnimationFrame !== 'function' ||
  (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * Zoom de la rueda proporcional al desplazamiento: una muesca del mouse acerca ~15 %, el trackpad y el
 * pellizco (ctrlKey, deltas pequeños) acercan de forma continua. Se normalizan líneas y páginas a píxeles.
 */
const factorDeRueda = (evento: WheelEvent, altoPagina: number) => {
  const delta = evento.deltaY * (evento.deltaMode === 1 ? 16 : evento.deltaMode === 2 ? altoPagina : 1);
  const sensibilidad = evento.ctrlKey ? 0.01 : 0.0015;
  return Math.min(2, Math.max(0.5, Math.exp(-delta * sensibilidad)));
};

/** Longitudes "redondas" para la barra de escala; se elige la que mide entre 40 y 120 px. */
const LARGOS_ESCALA_KM = [1, 2, 5, 10, 20, 50];
/** Largo mínimo (px) de la barra de escala en el carril angosto. */
const LARGO_ESCALA_COMPACTA_PX = 20;
const barraEscala = (pxPorKm: number, minimoPx = 40) => {
  const km = LARGOS_ESCALA_KM.find((largo) => largo * pxPorKm >= minimoPx) ?? LARGOS_ESCALA_KM[LARGOS_ESCALA_KM.length - 1];
  return { km, px: Math.round(km * pxPorKm) };
};

/** La leyenda abierta o cerrada se recuerda por navegador; sin almacenamiento, arranca cerrada. */
const CLAVE_LEYENDA = 'paqtracker.leyendaAbierta';
const leerLeyendaAbierta = () => {
  try {
    return localStorage.getItem(CLAVE_LEYENDA) === '1';
  } catch {
    return false;
  }
};
const guardarLeyendaAbierta = (abierta: boolean) => {
  try {
    localStorage.setItem(CLAVE_LEYENDA, abierta ? '1' : '0');
  } catch {
    // Sin almacenamiento disponible: la preferencia dura solo esta sesión.
  }
};

const COLOR_NIVEL: Record<NivelHolgura, string> = { ROJO: '#B91C1C', AMBAR: '#C77700', VERDE: '#15803D', CERRADO: '#94A3B8' };

const ESTILO_PILDORA = 'h-8 max-sm:h-11 whitespace-nowrap bg-superficie shadow-xs rounded-full border border-neutral-200 flex items-center';

export const GridMap = forwardRef<GridMapHandle, GridMapProps>(function GridMap(
  {
    unidades,
    destinos,
    bloqueos,
    almacenes = [],
    seleccion,
    anchoPanelDerecho = 0,
    reservaControles = false,
    controlesAlMargen = false,
    riesgo,
    onSeleccionar,
    onQuitarSeleccion,
    onAbrirIncidencias,
    onAbrirAverias,
    onAbrirFlota,
    onAbrirAlmacenes,
    onHoverCoordenada,
    indicadoresEnMapa = true,
    mostrarCoordenadas = false,
    acotada = false,
    foco = null,
    controlesExtra,
    tiempos,
    onTiemposFuera,
    anchoTiempos = 240,
    onVistaMovida,
    children,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { ancho, alto } = useTamanoElemento(containerRef);
  // Controles en los márgenes (escritorio y tableta); en celular conservan sus filas.
  const alMargen = controlesAlMargen && !reservaControles;
  const [leyendaAbierta, setLeyendaAbierta] = useState(leerLeyendaAbierta);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const [capasAbiertas, setCapasAbiertas] = useState(false);
  // El panel abierto de la esquina izquierda reserva su ancho (más los 12 px del borde y 12 de aire); en celular
  // los paneles quedan encima del mapa, como siempre.
  const anchoPanelIzquierdo = filtrosAbiertos || leyendaAbierta ? ANCHO_PANEL_MAPA : capasAbiertas ? ANCHO_PANEL_CAPAS : 0;
  const reservaPanelIzquierdo = alMargen && anchoPanelIzquierdo > 0 ? anchoPanelIzquierdo + 2 * MARGEN_FLOTANTE_PX : 0;
  // ¿Caben los tiempos a la izquierda de la ciudad (o encima, si sobra alto) sin taparla? Se mide con la vista
  // completa, no con la del usuario, para que no salten al acercar o arrastrar. Plegados se miden en pantalla.
  const [tamTiempos, setTamTiempos] = useState({ ancho: anchoTiempos, alto: ALTO_TIEMPOS_PLEGADOS_PX });
  const tiemposFuera = (() => {
    if (!tiempos || reservaControles || ancho === 0 || alto === 0) return false;
    const encuadre = vistaCompleta(lienzoDe(ancho, alto, acotada, anchoPanelDerecho, reservaControles, controlesAlMargen, reservaPanelIzquierdo));
    const marco = acotada ? MARCO_ACOTADO_PX : 0;
    const libreIzquierda = encuadre.x - marco - MARGEN_FLOTANTE_PX;
    const libreArriba = encuadre.y - marco - TOPE_TIEMPOS_PX;
    return libreIzquierda < tamTiempos.ancho + AIRE_TIEMPOS_PX && libreArriba < tamTiempos.alto + AIRE_TIEMPOS_PX;
  })();
  // Si no caben, se les hace sitio donde la ciudad pierda menos: corriéndola a la derecha (la tarjeta sigue a la
  // izquierda, como con el panel de capas; lo normal en pantallas anchas, donde la ciudad está limitada por el alto)
  // o bajándola para dejarles la fila de arriba (pantallas más angostas). Sin controles al margen no hay carril que
  // correr: van en la fila. En celular, siempre en la fila.
  const tiemposSinHueco = tiemposFuera && !onTiemposFuera;
  const tiemposAlCostado = (() => {
    if (!tiemposSinHueco || !alMargen) return false;
    const izquierda = Math.max(reservaPanelIzquierdo, MARGEN_FLOTANTE_PX + tamTiempos.ancho + AIRE_TIEMPOS_PX + (acotada ? MARCO_ACOTADO_PX : 0));
    const alCostado = escalaDeEncuadre(lienzoDe(ancho, alto, acotada, anchoPanelDerecho, reservaControles, controlesAlMargen, izquierda));
    const arriba = escalaDeEncuadre(lienzoDe(ancho, alto, acotada, anchoPanelDerecho, reservaControles, controlesAlMargen, reservaPanelIzquierdo, FRANJA_TIEMPOS_PX));
    return alCostado >= arriba;
  })();
  const tiemposEnFila = !!tiempos && (reservaControles || (tiemposSinHueco && !tiemposAlCostado));
  const reservaTiempos = tiemposAlCostado ? MARGEN_FLOTANTE_PX + tamTiempos.ancho + AIRE_TIEMPOS_PX + (acotada ? MARCO_ACOTADO_PX : 0) : 0;
  const reservaSuperior = tiemposSinHueco && !tiemposAlCostado ? FRANJA_TIEMPOS_PX : 0;
  const reservaIzquierda = Math.max(reservaPanelIzquierdo, reservaTiempos);
  const lienzo = lienzoDe(ancho, alto, acotada, anchoPanelDerecho, reservaControles, controlesAlMargen, reservaIzquierda, reservaSuperior);
  // Antes de pintar: los tiempos no deben verse un instante en otro sitio.
  useLayoutEffect(() => {
    onTiemposFuera?.(tiemposFuera);
  }, [onTiemposFuera, tiemposFuera]);
  // Se mide la píldora plegada (la tarjeta abierta la elige el usuario y no debe sacar los tiempos del mapa).
  const refTiempos = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const nodo = refTiempos.current;
    if (!nodo || typeof ResizeObserver === 'undefined') return;
    const medir = () => {
      const pildora = nodo.querySelector('[data-relojes-plegados]');
      if (!pildora) return;
      const { width, height } = pildora.getBoundingClientRect();
      if (width > 0) setTamTiempos((t) => (Math.abs(t.ancho - width) < 2 && Math.abs(t.alto - height) < 2 ? t : { ancho: width, alto: height }));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(nodo);
    return () => observador.disconnect();
  });
  const compactos = alMargen && margenesDeControles(ancho, alto, anchoPanelDerecho).compactos;

  // Vista elegida por el usuario (zoom / desplazamiento). null = vista inicial centrada, que se recalcula
  // sola con el tamaño del contenedor; una vista elegida se reajusta con limitarVista si el contenedor cambia.
  const [vistaUsuario, setVistaUsuario] = useState<Vista | null>(null);
  const vista = ancho > 0 && alto > 0 ? (vistaUsuario ? limitarVista(vistaUsuario, lienzo) : vistaCompleta(lienzo)) : null;
  // Al abrir o cerrar un panel izquierdo, la vista completa se corre animada al nuevo espacio libre: parte de la
  // vista que había y el efecto de más abajo la lleva a la nueva. Una vista movida por el usuario solo se limita.
  // El hueco de los tiempos no anima: depende del tamaño de la pantalla, no de un gesto del usuario.
  const [reservaVista, setReservaVista] = useState(reservaIzquierda);
  const [reservaPanelVista, setReservaPanelVista] = useState(reservaPanelIzquierdo);
  const [vistaDeTransicion, setVistaDeTransicion] = useState<Vista | null>(null);
  if (reservaPanelIzquierdo !== reservaPanelVista) setReservaPanelVista(reservaPanelIzquierdo);
  if (reservaIzquierda !== reservaVista) {
    const porPanel = reservaPanelIzquierdo !== reservaPanelVista;
    setReservaVista(reservaIzquierda);
    if (porPanel && (vistaUsuario === null || vistaUsuario === vistaDeTransicion) && ancho > 0 && alto > 0) {
      const previa = vistaCompleta(lienzoDe(ancho, alto, acotada, anchoPanelDerecho, reservaControles, controlesAlMargen, reservaVista));
      setVistaUsuario(previa);
      setVistaDeTransicion(previa);
    }
  }
  // Un clic en un objeto que abre el panel no reencuadra el mapa: el objeto sigue bajo el cursor y un segundo
  // clic lo suelta. El clic deja anotada la vista que había; si el panel se abre, esa vista se congela y al
  // cerrarlo, si nadie la movió, vuelve la vista completa. Abrir el panel de otro modo encuadra como siempre.
  const [vistaDelClic, setVistaDelClic] = useState<Vista | null>(null);
  const [panelVisto, setPanelVisto] = useState(anchoPanelDerecho);
  const [vistaCongelada, setVistaCongelada] = useState<Vista | null>(null);
  if (anchoPanelDerecho !== panelVisto) {
    setPanelVisto(anchoPanelDerecho);
    setVistaDelClic(null);
    if (anchoPanelDerecho > panelVisto && vistaUsuario === null && vistaDelClic !== null) {
      setVistaUsuario(vistaDelClic);
      setVistaCongelada(vistaDelClic);
    } else if (anchoPanelDerecho < panelVisto && vistaCongelada !== null && vistaUsuario === vistaCongelada) {
      setVistaUsuario(null);
      setVistaCongelada(null);
    }
  }
  const [isDragging, setIsDragging] = useState(false);
  const arrastreRef = useRef({ x: 0, y: 0, inicioX: 0, inicioY: 0, objeto: null as string | null, activo: false, avisado: false });
  // La rueda se registra una vez por ancho de panel: el aviso se lee de una ref para no usar uno viejo.
  const onVistaMovidaRef = useRef(onVistaMovida);
  useEffect(() => {
    onVistaMovidaRef.current = onVistaMovida;
  });

  const refBuscador = useRef<HTMLInputElement>(null);
  const opcionesDeBusqueda = useMemo(() => opcionesBusqueda(destinos, unidades), [destinos, unidades]);
  const [nodoActivo, setNodoActivo] = useState<Coordenada>({ x: 19, y: 9 });
  // Hover: se guarda el objeto, no la posición del cursor, así el mapa no se redibuja con cada movimiento.
  const [hover, setHover] = useState<ObjetoHover | null>(null);
  // La retícula del nodo bajo el cursor solo se muestra mientras el cursor está sobre el mapa.
  const [cursorEnMapa, setCursorEnMapa] = useState(false);
  // Modo de objetos por teclado: con Intro en el mapa enfocado, cada objeto pasa a ser un punto de la
  // tabulación (Intro o Espacio lo selecciona, Esc sale). Apagado, el mapa es un solo punto de foco.
  const [modoObjetos, setModoObjetos] = useState(false);
  const datosOperacion = useContext(ContextoDatosOperacion);
  // Capas, Leyenda y Filtros comparten la esquina: abrir uno cierra los otros.
  const alternarLeyenda = (abierta: boolean) => {
    setLeyendaAbierta(abierta);
    guardarLeyendaAbierta(abierta);
    if (abierta) {
      setFiltrosAbiertos(false);
      setCapasAbiertas(false);
    }
  };
  const alternarFiltros = (abiertos: boolean) => {
    setFiltrosAbiertos(abiertos);
    if (abiertos) {
      alternarLeyenda(false);
      setCapasAbiertas(false);
    }
  };
  const alternarCapas = (abiertas: boolean) => {
    setCapasAbiertas(abiertas);
    if (abiertas) {
      alternarLeyenda(false);
      setFiltrosAbiertos(false);
    }
  };
  // Esc cierra el panel abierto, como los demás paneles flotantes.
  useCerrarConEscape(leyendaAbierta, () => alternarLeyenda(false), containerRef);
  useCerrarConEscape(filtrosAbiertos, () => setFiltrosAbiertos(false), containerRef);
  useCerrarConEscape(capasAbiertas, () => setCapasAbiertas(false), containerRef);
  // Marcador de unidades juntas que el usuario abrió (código de la primera del grupo).
  const [grupoAbierto, setGrupoAbierto] = useState<string | null>(null);
  useCerrarConEscape(grupoAbierto !== null, () => setGrupoAbierto(null), containerRef);
  const gruposPrevios = useRef(new Map<string, string>());
  const [filtros, setFiltros] = useState<Filtros>(leerFiltros);
  const cambiarFiltros = (nuevos: Filtros) => {
    setFiltros(nuevos);
    guardarFiltros(nuevos);
  };
  const filtrosActivos = cantidadFiltros(filtros);
  const [capas, setCapas] = useState<Record<Capa, boolean>>(TODAS_LAS_CAPAS);
  const capasOcultas = CAPAS.filter(({ clave }) => !capas[clave]).length;

  // Zoom continuo (C08): botones, "ver todo" y centrar animan la vista; rueda y arrastre la cancelan.
  const animacionRef = useRef<number | null>(null);
  const cancelarAnimacion = () => {
    if (animacionRef.current !== null) cancelAnimationFrame(animacionRef.current);
    animacionRef.current = null;
  };
  useEffect(() => cancelarAnimacion, []);
  const animarA = (destino: Vista, alTerminar?: () => void) => {
    cancelarAnimacion();
    if (!vista || sinAnimacion()) {
      setVistaUsuario(destino);
      alTerminar?.();
      return;
    }
    const inicio = vista;
    const t0 = performance.now();
    // El avance se mide con performance.now(): el sello que entrega requestAnimationFrame puede venir de
    // otro origen de tiempo según el entorno.
    const paso = () => {
      const avance = Math.min(1, Math.max(0, (performance.now() - t0) / DURACION_ANIMACION_MS));
      const e = 1 - (1 - avance) ** 3; // ease-out cúbico
      setVistaUsuario({
        escala: inicio.escala + (destino.escala - inicio.escala) * e,
        x: inicio.x + (destino.x - inicio.x) * e,
        y: inicio.y + (destino.y - inicio.y) * e,
      });
      if (avance < 1) {
        animacionRef.current = requestAnimationFrame(paso);
      } else {
        animacionRef.current = null;
        alTerminar?.();
      }
    };
    animacionRef.current = requestAnimationFrame(paso);
  };
  // Lleva la vista de transición a la vista completa del nuevo espacio libre; si el usuario movió el mapa en el
  // medio, su vista manda. Se lee de una ref: el efecto corre solo al cambiar la reserva.
  const recentrar = () => {
    if (vistaDeTransicion === null || vistaUsuario !== vistaDeTransicion) return;
    setVistaDeTransicion(null);
    animarA(vistaCompleta(lienzo), () => setVistaUsuario(null));
  };
  const recentrarRef = useRef(recentrar);
  useEffect(() => {
    recentrarRef.current = recentrar;
  });
  useEffect(() => {
    recentrarRef.current();
  }, [reservaIzquierda]);

  // Centro vertical del área libre: el del lienzo, salvo que haya franjas de controles distintas arriba y abajo.
  const centroLibreY =
    lienzo.margenInferior === undefined ? alto / 2 : ((lienzo.margenSuperior ?? lienzo.margen) + alto - lienzo.margenInferior) / 2;

  // Centro horizontal del área libre: el del lienzo menos el panel derecho, que tapa parte del mapa.
  const centroLibreX = (ancho - anchoPanelDerecho) / 2;

  // Centra el nodo en el área libre (descontando el panel derecho).
  const centrarEn = (punto: Coordenada) => {
    if (!vista) return false;
    const centroX = centroLibreX;
    const base = escalaDeEncuadre(lienzo);
    let escala = Math.max(vista.escala, base * FACTOR_ZOOM_AL_CENTRAR);
    if (acotada) {
      // Acotada, un objeto cercano a un borde solo queda al centro con más zoom: se acerca lo que haga falta, con tope
      // relativo a la vista completa (así no depende del tamaño de la ventana).
      const kmAlBorde = (valor: number, total: number) => Math.max(1, Math.min(valor, total - valor));
      const necesaria = Math.max(centroX / kmAlBorde(punto.x, MALLA_ANCHO_KM), centroLibreY / kmAlBorde(punto.y, MALLA_ALTO_KM));
      escala = Math.max(escala, Math.min(necesaria, base * FACTOR_ZOOM_MAXIMO_AL_CENTRAR));
    }
    animarA(limitarVista({ escala, x: centroX - punto.x * escala, y: centroLibreY - filaEnPantalla(punto.y) * escala }, lienzo));
    return true;
  };
  // Deja el nodo a la vista sin cambiar el zoom: solo desplaza si quedó fuera del área libre.
  const mostrar = (punto: Coordenada) => {
    if (!vista) return;
    const { x, y } = proyectar(vista, punto);
    const libre = ancho - anchoPanelDerecho;
    const arriba = lienzo.margenInferior === undefined ? MARGEN_A_LA_VISTA_PX : (lienzo.margenSuperior ?? MARGEN_A_LA_VISTA_PX);
    const abajo = lienzo.margenInferior ?? MARGEN_A_LA_VISTA_PX;
    // Con carriles de controles, lo que queda bajo ellos no cuenta como a la vista.
    const izquierda = Math.max(MARGEN_A_LA_VISTA_PX, compactos ? CARRIL_CONTROLES_PX : 0);
    if (x >= izquierda && x <= libre - izquierda && y >= arriba && y <= alto - abajo) return;
    animarA(limitarVista({ ...vista, x: libre / 2 - punto.x * vista.escala, y: centroLibreY - filaEnPantalla(punto.y) * vista.escala }, lienzo));
  };
  // Con la vista congelada, el objeto elegido puede quedar bajo el panel recién abierto: solo entonces se desplaza.
  const puntoSeleccion = posicionDeSeleccion(seleccion, unidades, destinos);
  // Se lee de refs: el efecto corre solo al cambiar el panel; seguir a la unidad mientras se mueve es cosa de
  // "Seguir en el mapa".
  const mostrarRef = useRef(mostrar);
  const puntoSeleccionRef = useRef(puntoSeleccion);
  useEffect(() => {
    mostrarRef.current = mostrar;
    puntoSeleccionRef.current = puntoSeleccion;
  });
  useEffect(() => {
    const punto = puntoSeleccionRef.current;
    if (anchoPanelDerecho > 0 && punto) mostrarRef.current(punto);
  }, [anchoPanelDerecho]);

  useImperativeHandle(ref, () => ({
    centrarEn,
    mostrar,
    enfocarBuscador: () => refBuscador.current?.focus(),
    alternarLeyenda: () => alternarLeyenda(!leyendaAbierta),
  }));

  // La rueda se registra como listener no pasivo: React la marca pasiva y preventDefault no detendría el scroll.
  // Sobre paneles flotantes ([data-sin-zoom]) la rueda desplaza el panel en lugar de acercar el mapa.
  useEffect(() => {
    const elemento = containerRef.current;
    if (!elemento) return;
    const alGirar = (evento: WheelEvent) => {
      if ((evento.target as HTMLElement).closest('[data-sin-zoom]')) return;
      evento.preventDefault();
      const rect = elemento.getBoundingClientRect();
      const l = lienzoDe(rect.width, rect.height, acotada, anchoPanelDerecho, reservaControles, controlesAlMargen, reservaIzquierda, reservaSuperior);
      if (animacionRef.current !== null) cancelAnimationFrame(animacionRef.current);
      animacionRef.current = null;
      onVistaMovidaRef.current?.();
      const factor = factorDeRueda(evento, rect.height);
      setVistaUsuario((actual) =>
        acercarEn(actual ? limitarVista(actual, l) : vistaCompleta(l), factor, evento.clientX - rect.left, evento.clientY - rect.top, l),
      );
    };
    elemento.addEventListener('wheel', alGirar, { passive: false });
    return () => elemento.removeEventListener('wheel', alGirar);
  }, [anchoPanelDerecho, acotada, reservaControles, controlesAlMargen, reservaIzquierda, reservaSuperior]);

  // Arrastre con captura de puntero: sigue aunque el cursor salga del mapa, como en un visor de mapas.
  // Con la captura activa el click llega al contenedor, así que un toque sin desplazamiento sobre un
  // elemento [data-objeto] (unidad, pin, almacén) se interpreta como selección.
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const destino = e.target as HTMLElement;
    if (e.button !== 0 || !vista || destino.closest('button, input, a, [data-sin-zoom]')) return;
    cancelarAnimacion();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    setHover(null);
    arrastreRef.current = {
      x: e.clientX - vista.x,
      y: e.clientY - vista.y,
      inicioX: e.clientX,
      inicioY: e.clientY,
      objeto: destino.closest('[data-objeto]')?.getAttribute('data-objeto') ?? null,
      activo: true,
      avisado: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!vista || !containerRef.current) return;
    if (isDragging) {
      const a = arrastreRef.current;
      // Se avisa una vez por arrastre, cuando deja de ser un toque.
      if (!a.avisado && Math.hypot(e.clientX - a.inicioX, e.clientY - a.inicioY) > TOLERANCIA_CLIC_PX) {
        a.avisado = true;
        onVistaMovida?.();
      }
      setVistaUsuario(limitarVista({ ...vista, x: e.clientX - arrastreRef.current.x, y: e.clientY - arrastreRef.current.y }, lienzo));
    }
    if (!isDragging) {
      const objeto = (e.target as Element).closest('[data-objeto]')?.getAttribute('data-objeto') ?? null;
      const actual = hover ? `${hover.tipo}:${hover.codigo}` : null;
      if (objeto !== actual) {
        const [tipo, codigo] = objeto ? objeto.split(':') : [];
        setHover(objeto ? { tipo: tipo as ObjetoHover['tipo'], codigo } : null);
      }
    }
    const rect = containerRef.current.getBoundingClientRect();
    const nodo = nodoEn(vista, e.clientX - rect.left, e.clientY - rect.top);
    if (nodo && (nodo.x !== nodoActivo.x || nodo.y !== nodoActivo.y)) {
      setNodoActivo(nodo);
      onHoverCoordenada?.(nodo);
    }
  };

  // Seleccionar (o plegar un grupo) un objeto del mapa: lo comparten el clic y el teclado.
  const activarObjeto = (id: string) => {
    const [tipo, codigo] = id.split(':');
    if (tipo === 'grupo') {
      const marcador = agrupacion.marcadores.find((m) => m.id === codigo);
      if (marcador?.abierto) {
        // Si lo elegido está dentro, se suelta también: si no, la selección lo mantendría abierto.
        setGrupoAbierto(null);
        if (seleccion && marcador.codigos.includes(unidadDeSeleccion(seleccion) ?? '')) onQuitarSeleccion?.();
      } else setGrupoAbierto(codigo);
      return;
    }
    if (tipo === 'bloqueo') return;
    if (!agrupacion.marcadores.some((m) => m.id === grupoAbierto && m.codigos.includes(codigo))) setGrupoAbierto(null);
    if (onQuitarSeleccion && seleccion?.tipo === tipo && seleccion.codigo === codigo) {
      onQuitarSeleccion();
      return;
    }
    if (vistaUsuario === null) setVistaDelClic(vista);
    onSeleccionar({ tipo: tipo as 'pedido' | 'vehiculo' | 'almacen', codigo });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setIsDragging(false);
    const a = arrastreRef.current;
    if (!a.activo) return;
    a.activo = false;
    const fueClic = Math.hypot(e.clientX - a.inicioX, e.clientY - a.inicioY) <= TOLERANCIA_CLIC_PX;
    if (!fueClic) return;
    // Un toque en el fondo pliega el marcador abierto.
    if (!a.objeto) {
      setGrupoAbierto(null);
      return;
    }
    activarObjeto(a.objeto);
  };

  // Elegir una opción del buscador: se selecciona y el mapa se centra en ella.
  const elegirOpcion = (opcion: OpcionBusqueda) => {
    onSeleccionar({ tipo: opcion.tipo, codigo: opcion.codigo } as ObjetoMapa);
    centrarEn(opcion.punto);
  };

  const acercarAlCentro = (factor: number) => {
    if (!vista) return;
    onVistaMovida?.();
    // Se acerca hacia el centro de lo que se ve, no del contenedor: con el panel abierto el centro del contenedor
    // queda bajo el panel y el mapa se correría hacia otro lado.
    animarA(acercarEn(vista, factor, centroLibreX, centroLibreY, lienzo));
  };
  const verTodo = () => {
    onVistaMovida?.();
    animarA(vistaCompleta(lienzo), () => setVistaUsuario(null));
  };

  // Teclado con el mapa enfocado: + y - acercan y alejan, 0 encuadra la malla, las flechas desplazan.
  const alPresionarTecla = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Esc sale del modo de objetos desde cualquiera de ellos y devuelve el foco al mapa.
    if (modoObjetos && e.key === 'Escape') {
      setModoObjetos(false);
      setHover(null);
      containerRef.current?.focus();
      e.preventDefault();
      return;
    }
    if (!vista || e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') {
      setModoObjetos(true);
      e.preventDefault();
      return;
    }
    const desplazamientos: Record<string, [number, number]> = {
      ArrowLeft: [PASO_TECLADO_PX, 0],
      ArrowRight: [-PASO_TECLADO_PX, 0],
      ArrowUp: [0, PASO_TECLADO_PX],
      ArrowDown: [0, -PASO_TECLADO_PX],
    };
    if (e.key === '+' || e.key === '=') acercarAlCentro(FACTOR_BOTON);
    else if (e.key === '-' || e.key === '_') acercarAlCentro(1 / FACTOR_BOTON);
    else if (e.key === '0') verTodo();
    else if (desplazamientos[e.key]) {
      const [dx, dy] = desplazamientos[e.key];
      onVistaMovida?.();
      animarA(limitarVista({ ...vista, x: vista.x + dx, y: vista.y + dy }, lienzo));
    } else return;
    e.preventDefault();
  };

  // Atributos de un objeto del mapa en modo teclado: punto de tabulación con nombre y estado hablados
  // (los mismos del tooltip); Intro o Espacio lo selecciona como un clic.
  const accesoTeclado: AccesoTeclado = (id) => {
    if (!modoObjetos) return {};
    const [tipo, codigo] = id.split(':');
    const contenido = contenidoTooltip(
      { tipo: tipo as ObjetoHover['tipo'], codigo },
      { unidades, destinos, bloqueos, almacenes, marcadores: agrupacion.marcadores },
      datosOperacion?.reloj ?? new Date(),
      datosOperacion?.pedidos ?? {},
    );
    return {
      tabIndex: 0,
      role: 'button',
      'data-teclado': '',
      'aria-label': contenido ? `${contenido.titulo}. ${contenido.detalle}` : id,
      onFocus: () => setHover({ tipo: tipo as ObjetoHover['tipo'], codigo }),
      onBlur: () => setHover(null),
      onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        activarObjeto(id);
      },
    };
  };

  const escalaBase = ancho > 0 ? escalaDeEncuadre(lienzo) : 1;
  const escalaMinima = ancho > 0 ? escalaMinimaPermitida(lienzo) : 1;
  const enEscalaMinima = !vista || vista.escala <= escalaMinima * 1.001;
  const averiadas = unidades.filter((u) => u.estado === 'AVERIADA').length;
  const abrirAverias = onAbrirAverias ?? onAbrirIncidencias;
  // Un bloqueo con una polilínea de varios puntos se parte en varios tramos; se cuenta una sola vez.
  const cantidadBloqueos = new Set(bloqueos.map((b) => b.idOriginal)).size;
  const derechaControles = alMargen
    ? anchoPanelDerecho + MARGEN_FLOTANTE_PX
    : anchoPanelDerecho > 0
      ? anchoPanelDerecho + 24
      : 16;

  // Filtros globales: lo seleccionado nunca se oculta, para no perder el contexto de lo que se mira.
  const enMapa = unidades.filter(fueraDelAlmacen);
  const codigosSeleccionados = unidadesResaltadas(seleccion, destinos);
  const unidadesVisibles =
    filtrosActivos === 0 ? unidades : unidades.filter((u) => codigosSeleccionados.has(u.codigo) || unidadPasaFiltros(filtros, u));
  const codigosVisibles = new Set(unidadesVisibles.map((u) => u.codigo));
  // Unidades que coinciden en pantalla: se abren una al lado de otra o, desde cinco, se resumen en un marcador.
  const agrupacion: Agrupacion = vista
    ? agruparUnidades(unidadesParaAgrupar(separarUnidades(unidadesVisibles).enCalle, vista), gruposPrevios.current, {
        abierto: grupoAbierto,
        seleccionada: unidadDeSeleccion(seleccion),
        anchoLienzo: lienzo.ancho,
      })
    : SIN_AGRUPACION;
  const destinosVisibles = filtrosActivos === 0 ? destinos : destinos.filter((d) => codigosVisibles.has(d.unidad));
  const almacenesOcultos = new Set<IdAlmacen>(
    ALMACENES.filter(
      (a) =>
        !(seleccion?.tipo === 'almacen' && seleccion.codigo === a.id) &&
        !almacenPasaFiltros(filtros, a.id, almacenes.find((x) => x.id === a.id)),
    ).map((a) => a.id),
  );
  const contarNiveles = (niveles: NivelCarga[]) =>
    Object.fromEntries(NIVELES_CARGA.map((n) => [n, niveles.filter((x) => x === n).length])) as Record<NivelCarga, number>;
  const conteosFiltros: ConteosFiltros = {
    tipos: Object.fromEntries(TIPOS_UNIDAD.map((t) => [t, enMapa.filter((u) => u.tipo === t).length])) as ConteosFiltros['tipos'],
    carga: contarNiveles(enMapa.map((u) => nivelDeOcupacion(u.carga, u.capacidad))),
    rutas: Object.fromEntries(NIVELES_RUTA.map((n) => [n, enMapa.filter((u) => nivelRutaDe(u) === n).length])) as ConteosFiltros['rutas'],
    stock: contarNiveles(almacenes.flatMap((a) => (a.nivelStock ? [a.nivelStock] : []))),
    unidades: { visibles: unidadesVisibles.filter(fueraDelAlmacen).length, total: enMapa.length },
    almacenes: { visibles: ALMACENES.length - almacenesOcultos.size, total: ALMACENES.length },
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={alPresionarTecla}
      onBlur={(e) => {
        if (modoObjetos && !e.currentTarget.contains(e.relatedTarget as Node | null)) setModoObjetos(false);
      }}
      tabIndex={0}
      role="region"
      aria-roledescription="mapa"
      aria-label="Mapa de la malla. Con el mapa enfocado: + y - acercan y alejan, 0 muestra la malla completa, las flechas desplazan e Intro permite recorrer sus objetos con Tab."
      onPointerEnter={() => setCursorEnMapa(true)}
      onPointerLeave={() => {
        setHover(null);
        setCursorEnMapa(false);
      }}
      className={`relative flex-1 w-full h-full ${controlesAlMargen ? 'bg-margen-mapa' : acotada ? 'bg-fuera-mapa' : 'bg-superficie'} overflow-hidden select-none touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
    >
      {/* 1. Barra flotante: búsqueda, riesgo, bloqueos y averías a la izquierda; ocupación global a la
          derecha. En pantallas angostas los indicadores bajan a una segunda fila en lugar de tapar las
          píldoras. Los huecos de la barra dejan pasar el arrastre del mapa. */}
      <div
        className="absolute left-3 top-3 z-10 flex flex-wrap items-start gap-2 pointer-events-none [&>*]:pointer-events-auto"
        style={{ right: derechaControles }}
      >
        <BuscadorMapa
          opciones={opcionesDeBusqueda}
          onElegir={elegirOpcion}
          refEntrada={refBuscador}
          // Con los controles al margen el buscador es una lupa que se abre al pasar el mouse o al enfocarla: abierto
          // tapaba la esquina del mapa (y el rótulo de 50 km). En celular, con los tiempos en la misma fila, también.
          tamano={alMargen || tiemposEnFila ? 'compacto' : 'completo'}
        />

        {tiemposEnFila && tiempos('fila')}

        {indicadoresEnMapa && (
        <>
        <button
          type="button"
          onClick={onAbrirIncidencias}
          aria-label={`${riesgo.rojo} pedidos urgentes y ${riesgo.ambar} justos de tiempo. Ver incidencias`}
          className={`${ESTILO_PILDORA} px-3 gap-1.5 hover:bg-neutral-50`}
        >
          <span className="size-2 bg-critical-600 rounded-full"></span>
          <span className="text-critical-600 tabular-nums font-medium text-body-sm">{riesgo.rojo}</span>
          <span className="text-warn-700 text-body-sm leading-none" aria-hidden="true">▲</span>
          <span className="text-warn-700 tabular-nums font-medium text-body-sm">{riesgo.ambar}</span>
          <span className="text-neutral-600 font-sans text-body-sm">en riesgo</span>
        </button>

        <button
          type="button"
          onClick={onAbrirIncidencias}
          aria-label={`${cantidadBloqueos} bloqueos activos. Ver incidencias`}
          className={`${ESTILO_PILDORA} px-3 gap-1.5 hover:bg-neutral-50`}
        >
          <span className="size-2 rounded-full" style={{ background: COLOR_BLOQUEO }}></span>
          <span className="tabular-nums font-medium text-body-sm" style={{ color: COLOR_BLOQUEO }}>{cantidadBloqueos}</span>
          <span className="text-neutral-600 font-sans text-body-sm">bloqueos</span>
        </button>

        <button
          type="button"
          onClick={abrirAverias}
          aria-label={`${averiadas} unidades averiadas. Ver flota`}
          className={`${ESTILO_PILDORA} px-3 gap-1.5 hover:bg-neutral-50`}
        >
          <span className="size-2 bg-critical-600 rounded-full"></span>
          <span className="text-critical-600 tabular-nums font-medium text-body-sm">{averiadas}</span>
          <span className="text-neutral-600 font-sans text-body-sm">averías</span>
        </button>

        <div className="ml-auto">
          <IndicadoresGlobales
            flota={ocupacionFlota(unidades)}
            almacenes={ocupacionAlmacenes(almacenes)}
            onAbrirFlota={onAbrirFlota ?? onAbrirAverias}
            onAbrirAlmacenes={onAbrirAlmacenes}
          />
        </div>
        </>
        )}
      </div>

      {/* Tiempos: tarjeta bajo el buscador. Por debajo de la fila (z-9) para que la lista de resultados la cubra. */}
      {tiempos && !tiemposEnFila && !(tiemposFuera && onTiemposFuera) && (
        <div ref={refTiempos} data-tiempos-sobre-mapa data-sin-zoom className="pointer-events-none absolute left-3 top-14 z-[9] [&>*]:pointer-events-auto">
          {tiempos('tarjeta')}
        </div>
      )}

      {/* 2. Controles de zoom (a la izquierda del panel derecho si está abierto) */}
      <div
        className="absolute bottom-12 z-10 flex flex-col gap-1.5 bg-superficie p-1.5 rounded-card shadow-xs border border-neutral-200 max-sm:bottom-[72px] max-sm:flex-row max-sm:items-center max-sm:gap-0.5"
        style={{ right: derechaControles }}
      >
        <button
          type="button"
          onClick={() => acercarAlCentro(FACTOR_BOTON)}
          className="w-8 h-8 max-sm:size-11 flex items-center justify-center hover:bg-neutral-100 rounded-control text-neutral-600 hover:text-neutral-900 transition cursor-pointer"
          title="Acercar (+)"
          aria-label="Acercar"
        >
          <ZoomIn aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => acercarAlCentro(1 / FACTOR_BOTON)}
          disabled={enEscalaMinima}
          className="w-8 h-8 max-sm:size-11 flex items-center justify-center hover:bg-neutral-100 rounded-control text-neutral-600 hover:text-neutral-900 transition cursor-pointer disabled:opacity-40 disabled:cursor-default disabled:hover:bg-transparent"
          title="Alejar (-)"
          aria-label="Alejar"
        >
          <ZoomOut aria-hidden="true" className="size-4" />
        </button>
        <div className="w-full h-px bg-neutral-200 my-0.5 max-sm:h-6 max-sm:w-px max-sm:my-0"></div>
        <button
          type="button"
          onClick={verTodo}
          className="w-8 h-8 max-sm:size-11 flex items-center justify-center hover:bg-neutral-100 rounded-control text-neutral-600 hover:text-neutral-900 transition cursor-pointer"
          title="Ver la malla completa (0)"
          aria-label="Ver la malla completa"
        >
          {/* La rejilla dice "la malla completa"; las esquinas y las flechas son de "Solo mapa" y de "Pantalla completa". */}
          <Grid3x3 aria-hidden="true" className="size-3.5" />
        </button>
        <span className="text-body-sm tabular-nums text-center text-neutral-600 font-semibold block">
          {vista ? Math.round((vista.escala / escalaBase) * 100) : 100}%
        </span>
        {controlesExtra}
      </div>

      {/* 3. Capas, leyenda y filtros (paneles flotantes, no modales) y barra de escala */}
      <div className={`absolute ${alMargen ? 'left-3 bottom-3' : 'left-4 bottom-4'} z-20 flex flex-col items-start gap-2 max-sm:left-2`}>
        {/* El panel abierto se achica al alto libre del mapa (con su propio desplazamiento) para no tapar las píldoras. */}
        {anchoPanelIzquierdo > 0 && (
          <div
            data-paneles-izquierdos
            className="flex min-h-0 flex-col"
            style={{ maxHeight: Math.max(120, alto - (alMargen ? ALTO_PILDORAS_AL_MARGEN_PX : ALTO_PILDORAS_EN_FILA_PX)) }}
          >
            {filtrosAbiertos && (
              <FiltrosMapa filtros={filtros} conteos={conteosFiltros} onCambiar={cambiarFiltros} onCerrar={() => setFiltrosAbiertos(false)} />
            )}
            {leyendaAbierta && <LeyendaMapa onCerrar={() => alternarLeyenda(false)} />}
            {capasAbiertas && (
              <PanelCapas
                capas={capas}
                onCambiarCapa={(clave) => setCapas({ ...capas, [clave]: !capas[clave] })}
                onMostrarTodas={() => setCapas(TODAS_LAS_CAPAS)}
                onCerrar={() => setCapasAbiertas(false)}
              />
            )}
          </div>
        )}
        {/* En 320 px caben las píldoras y la escala con menos aire. */}
        <div className={alMargen ? 'flex flex-col items-start gap-1.5' : 'flex flex-wrap items-end gap-2 max-sm:gap-1'}>
          <button
            type="button"
            onClick={() => alternarCapas(!capasAbiertas)}
            aria-expanded={capasAbiertas}
            aria-label={capasOcultas > 0 ? `Capas, ${capasOcultas} ${capasOcultas === 1 ? 'oculta' : 'ocultas'}` : 'Capas'}
            title={compactos ? 'Capas' : undefined}
            className={`${ESTILO_PILDORA} gap-1.5 hover:bg-neutral-50 ${compactos ? 'w-11 justify-center' : `pl-3 max-sm:pl-2 ${capasOcultas > 0 ? 'pr-2' : 'pr-3 max-sm:pr-2'}`} ${capasAbiertas || capasOcultas > 0 ? 'border-primary-600' : ''}`}
          >
            <Layers aria-hidden="true" className={`size-3.5 ${capasOcultas > 0 ? 'text-primary-600' : 'text-neutral-600'}`} />
            <span className={compactos ? 'sr-only' : 'text-neutral-900 font-sans text-body-sm'}>Capas</span>
            {capasOcultas > 0 && !compactos && (
              <span aria-hidden="true" className="min-w-5 h-5 px-1 rounded-full bg-primary-600 text-sobre-color text-body-sm font-semibold tabular-nums flex items-center justify-center">
                {capasOcultas}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => alternarLeyenda(!leyendaAbierta)}
            aria-expanded={leyendaAbierta}
            title={compactos ? 'Leyenda' : undefined}
            className={`${ESTILO_PILDORA} gap-1.5 hover:bg-neutral-50 ${compactos ? 'w-11 justify-center' : 'px-3 max-sm:px-2'} ${leyendaAbierta ? 'border-primary-600' : ''}`}
          >
            <MapIcon aria-hidden="true" className="size-3.5 text-neutral-600" />
            <span className={compactos ? 'sr-only' : 'text-neutral-900 font-sans text-body-sm'}>Leyenda</span>
          </button>
          <div className={`${ESTILO_PILDORA} ${filtrosActivos > 0 || filtrosAbiertos ? 'border-primary-600' : ''}`}>
            <button
              type="button"
              onClick={() => alternarFiltros(!filtrosAbiertos)}
              aria-expanded={filtrosAbiertos}
              aria-label={filtrosActivos > 0 ? `Filtros, ${filtrosActivos} ${filtrosActivos === 1 ? 'activo' : 'activos'}` : 'Filtros'}
              title={compactos ? 'Filtros' : undefined}
              className={`h-full flex items-center rounded-full hover:bg-neutral-50 ${
                compactos ? 'w-[42px] justify-center gap-0.5' : `pl-3 max-sm:pl-2 gap-1.5 ${filtrosActivos > 0 ? 'pr-2' : 'pr-3 max-sm:pr-2'}`
              }`}
            >
              <ListFilter className={`size-3.5 ${filtrosActivos > 0 ? 'text-primary-600' : 'text-neutral-600'}`} />
              <span className={compactos ? 'sr-only' : 'text-neutral-900 font-sans text-body-sm'}>Filtros</span>
              {filtrosActivos > 0 && (
                <span className="min-w-5 h-5 px-1 rounded-full bg-primary-600 text-sobre-color text-body-sm font-semibold tabular-nums flex items-center justify-center">
                  {filtrosActivos}
                </span>
              )}
            </button>
            {filtrosActivos > 0 && (
              <button
                type="button"
                onClick={() => cambiarFiltros(SIN_FILTROS)}
                aria-label="Quitar los filtros"
                title="Quitar los filtros"
                // En el carril angosto no cabe: se limpia desde la ventana de filtros.
                className={`h-full pl-1 pr-2.5 items-center rounded-r-full text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50 ${compactos ? 'hidden' : 'flex'}`}
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          {vista && (
            // Misma píldora que Capas, Leyenda y Filtros: el número y la barra en una sola línea.
            <div
              data-escala
              aria-label={`Escala: la barra mide ${barraEscala(vista.escala, compactos ? LARGO_ESCALA_COMPACTA_PX : undefined).km} km`}
              role="img"
              className={`${ESTILO_PILDORA} ${compactos ? 'px-2 gap-1' : 'px-3 gap-2'} pointer-events-none`}
            >
              <span className="tabular-nums whitespace-nowrap text-body-sm text-neutral-600">{barraEscala(vista.escala, compactos ? LARGO_ESCALA_COMPACTA_PX : undefined).km} km</span>
              <span className="block h-1.5 border-x-2 border-b-2 border-neutral-600" style={{ width: barraEscala(vista.escala, compactos ? LARGO_ESCALA_COMPACTA_PX : undefined).px }} />
            </div>
          )}
        </div>
      </div>

      {/* 4. Lienzo: la geometría se proyecta con la vista; los marcadores conservan su tamaño en pantalla */}
      {vista && (
        <CapasMapa
          vista={vista}
          lienzo={lienzo}
          capas={capas}
          unidades={unidadesVisibles}
          destinos={destinosVisibles}
          bloqueos={bloqueos}
          almacenes={almacenes}
          almacenesOcultos={almacenesOcultos}
          seleccion={seleccion}
          foco={foco}
          previa={isDragging ? null : hover}
          agrupacion={agrupacion}
          nodoActivo={nodoActivo}
          mostrarReticula={cursorEnMapa}
          accesoTeclado={accesoTeclado}
          zonaControlesSuperior={alMargen && !indicadoresEnMapa ? CARRIL_CONTROLES_PX : null}
        />
      )}

      {/* Tooltip del objeto bajo el cursor (identifica; el detalle se abre con clic) */}
      {vista && hover && !isDragging && (
        <TooltipObjeto objeto={hover} vista={vista} lienzo={lienzo} unidades={unidades} destinos={destinos} bloqueos={bloqueos} almacenes={almacenes} marcadores={agrupacion.marcadores} />
      )}

      {/* Esquina inferior derecha: nodo bajo el cursor (aria-live="off": cambia con cada movimiento). */}
      {mostrarCoordenadas && vista && cursorEnMapa && (
        <span
          role="status"
          aria-live="off"
          aria-label="Nodo bajo el cursor"
          className="pointer-events-none absolute bottom-3 right-3 z-10 bg-superficie/95 backdrop-blur-xs px-2.5 py-1 rounded-control border border-neutral-200 shadow-xs tabular-nums text-body-sm text-neutral-600"
          style={anchoPanelDerecho > 0 ? { right: anchoPanelDerecho + 12 } : undefined}
        >
          x {nodoActivo.x} · y {nodoActivo.y} km
        </span>
      )}

      {children}
    </div>
  );
});

type AccesoTeclado = (id: string) => React.SVGAttributes<SVGGElement> & { 'data-teclado'?: string };

interface CapasMapaProps {
  vista: Vista;
  lienzo: Lienzo;
  capas: Record<Capa, boolean>;
  unidades: UnidadOperacion[];
  destinos: DestinoMapa[];
  bloqueos: BloqueoOperacion[];
  almacenes: AlmacenOperacion[];
  /** Almacenes ocultos por el filtro de stock. */
  almacenesOcultos: Set<IdAlmacen>;
  seleccion: ObjetoMapa | null;
  foco: GridMapProps['foco'];
  /** Objeto bajo el cursor: si es una unidad o un destino, su ruta se destaca sin necesidad de hacer clic. */
  previa: ObjetoHover | null;
  /** Unidades que coinciden en pantalla: su lugar en el grupo y los marcadores. */
  agrupacion: Agrupacion;
  nodoActivo: Coordenada;
  mostrarReticula: boolean;
  /** Atributos de teclado de un objeto ([data-objeto]); vacíos fuera del modo de objetos. */
  accesoTeclado: AccesoTeclado;
  /**
   * Ancho (px) de los controles de arriba a la izquierda cuando son lo único en la franja superior (controles al
   * margen): a su derecha un rótulo de la franja se puede dibujar. null: la franja entera está ocupada.
   */
  zonaControlesSuperior?: number | null;
}

/** Unidad (código) que la selección señala, si señala alguna. */
const unidadDeSeleccion = (seleccion: ObjetoMapa | null): string | null =>
  seleccion?.tipo === 'vehiculo' ? seleccion.codigo : seleccion?.tipo === 'fraccion' ? seleccion.unidad : null;

/**
 * Unidades que se dibujan sobre la calle y las averiadas que están en un almacén. Sobre el nodo del almacén
 * las taparían su símbolo y su rótulo, así que estas se dibujan aparte, una por fila.
 */
function separarUnidades(unidades: UnidadOperacion[]) {
  const filasPorAlmacen = new Map<string, number>();
  const enAlmacen: { unidad: UnidadOperacion; fila: number }[] = [];
  const enCalle: UnidadOperacion[] = [];
  for (const u of unidades.filter(fueraDelAlmacen)) {
    const almacen = u.estado === 'AVERIADA' ? almacenEn(u.posicion) : undefined;
    if (!almacen) {
      enCalle.push(u);
      continue;
    }
    const fila = filasPorAlmacen.get(almacen.id) ?? 0;
    filasPorAlmacen.set(almacen.id, fila + 1);
    enAlmacen.push({ unidad: u, fila });
  }
  return { enCalle, enAlmacen };
}

const unidadesParaAgrupar = (enCalle: UnidadOperacion[], vista: Vista) =>
  enCalle.map((u) => ({ codigo: u.codigo, p: proyectar(vista, u.posicion), sentido: orientacionIcono(u) ?? '' }));

/** Centro en la malla (km) de un conjunto de unidades. */
function centroDeUnidades(codigos: string[], unidades: UnidadOperacion[]): Coordenada {
  const miembros = unidades.filter((u) => codigos.includes(u.codigo));
  const n = Math.max(1, miembros.length);
  return { x: miembros.reduce((s, u) => s + u.posicion.x, 0) / n, y: miembros.reduce((s, u) => s + u.posicion.y, 0) / n };
}

/** Qué tan urgente es mirar una unidad: averiada primero y luego la carga más alta. */
const gravedadDeUnidad = (u: UnidadOperacion) =>
  u.estado === 'AVERIADA' ? NIVELES_CARGA.length : NIVELES_CARGA.indexOf(nivelDeOcupacion(u.carga, u.capacidad));

/** Resumen de un marcador: cuántas unidades hay, de qué tipo y la peor situación (con su color). */
function resumirMarcador(codigos: string[], unidades: UnidadOperacion[]) {
  const miembros = unidades.filter((u) => codigos.includes(u.codigo));
  const peor = miembros.reduce((a, b) => (gravedadDeUnidad(b) > gravedadDeUnidad(a) ? b : a), miembros[0]);
  const averiadas = miembros.filter((u) => u.estado === 'AVERIADA').length;
  const composicion = TIPOS_UNIDAD.map((t) => [t, miembros.filter((u) => u.tipo === t).length] as const)
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${n} ${UNIDADES[t].nombre}${n === 1 ? '' : 's'}`)
    .join(' · ');
  const situacion = !peor
    ? ''
    : averiadas > 0
      ? `${averiadas} ${averiadas === 1 ? 'averiada' : 'averiadas'}`
      : `Peor carga: ${NOMBRE_CARGA[nivelDeOcupacion(peor.carga, peor.capacidad)].toLowerCase()}`;
  return { total: miembros.length, composicion, situacion, color: peor ? colorDeUnidad(peor) : '#64748B', hayAveriadas: averiadas > 0 };
}


/** Ámbar del rótulo de una unidad que rescata: el warn-700 de la paleta (texto sobre blanco con contraste AA). */
const COLOR_RESCATE = '#B44D08';


/** Unidades cuya ruta se destaca al pasar el mouse: la unidad misma, o las que llevan o entregan el pedido. */
function unidadesDePrevia(previa: ObjetoHover | null, destinos: DestinoMapa[], unidades: UnidadOperacion[]): string[] {
  if (previa?.tipo === 'vehiculo') return [previa.codigo];
  if (previa?.tipo === 'pedido') {
    return [
      ...destinos.filter((d) => d.pedido === previa.codigo).map((d) => d.unidad),
      ...unidades.filter((u) => u.pedidoEnEntrega === previa.codigo).map((u) => u.codigo),
    ];
  }
  return [];
}

/** Fracción de la avería que falta cumplir (1 al empezar, 0 al reincorporarse). */
/** Separación vertical (px) entre el símbolo de un almacén y cada averiada que está en él. */
const DESPLAZAMIENTO_EN_ALMACEN_PX = 28;

/** Alto de cada línea del tooltip (text-body-sm) y relleno vertical (py-1.5), para saber si cabe arriba. */
const TOOLTIP_LINEA_PX = 16;
const TOOLTIP_RELLENO_PX = 12;
/** Espacio mínimo sobre el tooltip dentro del mapa; con menos, se abre debajo del objeto. */
const TOOLTIP_MARGEN_PX = 8;
/** Separación entre el objeto y un tooltip abierto debajo: libra el ícono o el pin. */
const TOOLTIP_DEBAJO_PX = 16;

/** Dónde está en la malla lo seleccionado, si se dibuja: la unidad, su destino o el almacén. */
function posicionDeSeleccion(seleccion: ObjetoMapa | null, unidades: UnidadOperacion[], destinos: DestinoMapa[]): Coordenada | null {
  if (!seleccion) return null;
  if (seleccion.tipo === 'vehiculo') return unidades.find((u) => u.codigo === seleccion.codigo)?.posicion ?? null;
  if (seleccion.tipo === 'almacen') return ALMACENES.find((a) => a.id === seleccion.codigo)?.ubicacion ?? null;
  if (seleccion.tipo === 'pedido') return destinos.find((d) => d.pedido === seleccion.codigo)?.destino ?? null;
  return null;
}
/** Distancia del centro de un almacén a su rótulo. */
const ROTULO_ALMACEN_PX = 18;
/** Separación vertical (px) entre las líneas del rótulo de un almacén: el nombre y su porcentaje de stock. */
const INTERLINEA_ROTULO_PX = 14;
const ICONO = `scale(${ESCALA_ICONO})`;
/**
 * Cuánto sube (px) el marcador del pedido que una unidad está entregando para no tapar su ícono: media altura del
 * ícono de la unidad (20 px) más el radio del marcador a escala del mapa, más 1 px de aire.
 */
const DESPLAZAMIENTO_ENTREGA_PX = 10 + RADIO_MARCADOR_DESTINO * ESCALA_ICONO + 1;

const fraccionRestante = (desde: Date, vuelve: Date, ahora: Date) => {
  const total = vuelve.getTime() - desde.getTime();
  return total <= 0 ? 0 : Math.min(1, Math.max(0, (vuelve.getTime() - ahora.getTime()) / total));
};

/** Si el punto está sobre el tramo de calle (horizontal o vertical) entre a y b, extremos incluidos. */
function sobreTramo(p: Coordenada, a: Coordenada, b: Coordenada): boolean {
  const entre = (v: number, x: number, y: number) => v >= Math.min(x, y) - 1e-6 && v <= Math.max(x, y) + 1e-6;
  return entre(p.x, a.x, b.x) && entre(p.y, a.y, b.y) && (Math.abs(a.x - b.x) < 1e-6 || Math.abs(a.y - b.y) < 1e-6);
}

/** Pedidos que se nombran en el tooltip de un almacén; el resto se resume como "+N". */
const MAX_PEDIDOS_TOOLTIP = 3;

/** Unidades que acaban de salir de un almacén y siguen a menos de 2 km de él, p. ej. "Saliendo ahora: 7 unidades". */
const RADIO_SALIDA_KM = 2;
function unidadesSaliendo(unidades: UnidadOperacion[], almacen: (typeof ALMACENES)[number]): string | undefined {
  const saliendo = unidades.filter(
    (u) => u.estado === 'EN_RUTA' && u.origen === almacen.id && distanciaManhattan(u.posicion, almacen.ubicacion) <= RADIO_SALIDA_KM,
  );
  if (saliendo.length === 0) return undefined;
  return `Saliendo ahora: ${saliendo.length} ${saliendo.length === 1 ? 'unidad' : 'unidades'}`;
}

/**
 * Unidades dentro del almacén (disponibles, fuera de turno, en refrigerio o mantenimiento sobre su nodo, y
 * averiadas llevadas ahí), p. ej. "En el almacén: 12 unidades · 8 autos · 3 motos · 1 bicicleta · 2 averiadas".
 */
function unidadesEnAlmacen(unidades: UnidadOperacion[], almacen: (typeof ALMACENES)[number]): string {
  const dentro = unidades.filter((u) =>
    u.estado === 'AVERIADA' ? almacenEn(u.posicion)?.id === almacen.id : !fueraDelAlmacen(u) && (almacenEn(u.posicion)?.id ?? u.origen) === almacen.id,
  );
  if (dentro.length === 0) return 'En el almacén: sin unidades';
  const composicion = TIPOS_UNIDAD.map((t) => [t, dentro.filter((u) => u.tipo === t).length] as const)
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${n} ${UNIDADES[t].nombre}${n === 1 ? '' : 's'}`);
  const averiadas = dentro.filter((u) => u.estado === 'AVERIADA').length;
  return [
    `En el almacén: ${dentro.length} ${dentro.length === 1 ? 'unidad' : 'unidades'}`,
    ...composicion,
    ...(averiadas > 0 ? [`${averiadas} ${averiadas === 1 ? 'averiada' : 'averiadas'}`] : []),
  ].join(' · ');
}

/** Pedidos a bordo de las unidades que salieron del almacén, p. ej. "Salen: #1001, #1002 +3". */
function pedidosQueSalen(unidades: UnidadOperacion[], almacen: AlmacenOperacion['id']): string | undefined {
  const codigos = [...new Set(unidades.filter((u) => u.origen === almacen).flatMap((u) => u.paradas.map((p) => p.pedido)))];
  if (codigos.length === 0) return undefined;
  const resto = codigos.length - MAX_PEDIDOS_TOOLTIP;
  return `Salen: ${codigos.slice(0, MAX_PEDIDOS_TOOLTIP).join(', ')}${resto > 0 ? ` +${resto}` : ''}`;
}

/** Contenido del tooltip y punto del mapa sobre el que se ancla (encima del símbolo). */
function contenidoTooltip(
  objeto: ObjetoHover,
  datos: Pick<GridMapProps, 'unidades' | 'destinos' | 'bloqueos'> & { almacenes: AlmacenOperacion[]; marcadores?: Marcador[] },
  reloj: Date,
  pedidos: Record<string, PedidoOperacion>,
  /** Flota completa, con las unidades dentro de los almacenes (el mapa solo recibe las de fuera). */
  flota: UnidadOperacion[] = datos.unidades,
): { titulo: string; detalle: string; extra?: string | string[]; color?: string; punto: Coordenada; alzaPx: number } | null {
  if (objeto.tipo === 'pedido') {
    const d = datos.destinos.find((x) => x.pedido === objeto.codigo);
    if (!d) return null;
    const pedido = pedidos[d.pedido];
    // Lo que el operador quiere saber de un destino: hasta cuándo hay para entregar sin penalidad, cuántos
    // paquetes faltan y qué unidades van a llegar (un pedido puede ir repartido en varias).
    const conParada = datos.unidades.filter((u) => u.paradas.some((p) => p.pedido === d.pedido));
    const porEntregar = conParada.reduce((total, u) => total + u.paradas.filter((p) => p.pedido === d.pedido).reduce((s, p) => s + p.cantidad, 0), 0);
    const entregando = datos.unidades.filter((u) => u.pedidoEnEntrega === d.pedido).map((u) => u.codigo);
    const llegan = conParada.map((u) => u.codigo).filter((c) => !entregando.includes(c));
    // La holgura de una parada es el margen con el que llega la unidad (hora límite − llegada estimada); lo
    // que falta para la hora límite se calcula aparte con el reloj. Son dos cifras distintas y se dicen las dos.
    const minutos = minutosDeHolgura(d.holgura);
    const nivel = NOMBRE_HOLGURA[d.nivel].toLowerCase();
    const alLlegar = pedido?.margenAlLlegar ?? true;
    const holgura =
      pedido && alLlegar && minutos !== null
        ? `Llegada estimada: ${pedido.eta} · ${textoMargen(minutos)}${Math.round(minutos) > 0 ? ' del plazo' : ''} (${nivel})`
        : `${minutos === null ? `Margen ${d.holgura}` : fraseHolgura(minutos, alLlegar)} · ${nivel}`;
    // Un destino sobre una calle bloqueada se alcanza entrando al tramo: se avisa para que no parezca un error.
    const enBloqueo = datos.bloqueos.some((b) => sobreTramo(d.destino, b.desde, b.hasta));
    return {
      titulo: `Pedido ${d.pedido}`,
      detalle: pedido ? `Entregar antes de ${pedido.horaLimite} · plazo ${faltaParaLimite(pedido.horaLimiteFecha, reloj)}` : holgura,
      extra: [
        pedido ? `Por entregar: ${porEntregar} de ${pedido.cantidad} paquetes` : `Por entregar: ${porEntregar} paquetes`,
        ...(llegan.length > 0 ? [`${llegan.length === 1 ? 'Unidad asignada' : `Unidades asignadas (${llegan.length})`}: ${llegan.join(', ')}`] : []),
        ...(entregando.length > 0 ? [`Entregando ahora · ${entregando.join(', ')}`] : []),
        ...(pedido ? [holgura] : []),
        ...(enBloqueo ? ['Destino dentro de un tramo bloqueado'] : []),
      ],
      color: COLOR_NIVEL[d.nivel],
      punto: d.destino,
      alzaPx: 23,
    };
  }
  if (objeto.tipo === 'vehiculo') {
    const u = datos.unidades.find((x) => x.codigo === objeto.codigo);
    if (!u) return null;
    const capacidad = u.capacidad;
    const averiada = u.estado === 'AVERIADA';
    return {
      titulo: `${capitalizar(UNIDADES[u.tipo].nombre)} ${u.codigo}`,
      detalle: averiada
        ? u.averia
          ? `Averiada · ${nombreAveria(u.averia.tipo).toLowerCase()} · vuelve ${formatearMomento(u.averia.vuelve, reloj)}`
          : 'Averiada'
        : `Carga ${u.carga}/${capacidad} · ${capacidad === 0 ? 0 : Math.round((u.carga / capacidad) * 100)} %`,
      // Un rescate (trasbordo) se explica con palabras: quién, por qué y para qué pedidos.
      extra: averiada
        ? (destinoCargaAveriada(u, reloj) ?? undefined)
        : u.rescate
          ? [textoRescate(u.rescate), motivoRescate(u.rescate)]
          : u.estado === 'EN_REFRIGERIO'
            ? u.refrigerio ? `${SITUACION_UNIDAD.EN_REFRIGERIO} · vuelve ${formatearMomento(u.refrigerio.vuelve, reloj)}` : SITUACION_UNIDAD.EN_REFRIGERIO
            : u.pedidoEnEntrega
            ? `Entregando ${u.pedidoEnEntrega}`
            : SITUACION_UNIDAD[u.situacion],
      color: colorDeUnidad(u),
      punto: u.posicion,
      alzaPx: 12,
    };
  }
  if (objeto.tipo === 'almacen') {
    const a = ALMACENES.find((x) => x.id === objeto.codigo);
    if (!a) return null;
    const estado = datos.almacenes.find((x) => x.id === a.id);
    const nivel = estado?.porcentajeStock != null ? estado.nivelStock : null;
    return {
      titulo: `Almacén ${a.nombre}`,
      // En stock bajo se nombra la alerta, que ya dice el nivel y su corte.
      detalle: nivel
        ? `Stock ${estado?.porcentajeStock} % · ${(estado?.stockBajo && nivel !== 'VACIO' ? alertaStockBajo() : NOMBRE_STOCK[nivel]).toLowerCase()}`
        : 'Stock ilimitado',
      extra: [unidadesEnAlmacen(flota, a), unidadesSaliendo(datos.unidades, a), pedidosQueSalen(datos.unidades, a.id)].filter((linea): linea is string => Boolean(linea)),
      color: nivel ? COLOR_STOCK[nivel] : undefined,
      punto: a.ubicacion,
      alzaPx: 15,
    };
  }
  if (objeto.tipo === 'grupo') {
    const m = datos.marcadores?.find((x) => x.id === objeto.codigo);
    if (!m) return null;
    const resumen = resumirMarcador(m.codigos, datos.unidades);
    return {
      titulo: `${resumen.total} unidades juntas`,
      detalle: resumen.composicion,
      extra: [resumen.situacion, m.abierto ? 'Clic para juntarlas' : 'Clic para ver cada unidad'],
      color: resumen.color,
      punto: centroDeUnidades(m.codigos, datos.unidades),
      alzaPx: 18,
    };
  }
  const b = datos.bloqueos.find((x) => x.id === objeto.codigo);
  if (!b) return null;
  return {
    titulo: 'Tramo bloqueado',
    detalle: `Hasta ${b.fin}`,
    color: COLOR_BLOQUEO,
    punto: { x: (b.desde.x + b.hasta.x) / 2, y: (b.desde.y + b.hasta.y) / 2 },
    alzaPx: 10,
  };
}

const TooltipObjeto: React.FC<
  { objeto: ObjetoHover; vista: Vista; lienzo: Lienzo } & Pick<GridMapProps, 'unidades' | 'destinos' | 'bloqueos'> & {
      almacenes: AlmacenOperacion[];
      marcadores: Marcador[];
    }
> = ({ objeto, vista, lienzo, ...datos }) => {
  // El mapa siempre se dibuja dentro del contexto de una ejecución: su reloj fecha la reincorporación.
  const { reloj, pedidos, flota } = useDatosOperacion();
  // El mapa recibe solo las unidades fuera del almacén: las de adentro se cuentan con la flota completa.
  const contenido = contenidoTooltip(objeto, datos, reloj, pedidos, flota);
  if (!contenido) return null;
  const p = proyectar(vista, contenido.punto);
  const MEDIO_ANCHO = 90;
  const left = Math.min(Math.max(p.x, MEDIO_ANCHO + 8), lienzo.ancho - MEDIO_ANCHO - 8);
  // Va sobre el objeto; si arriba no cabe (borde superior del mapa, bajo la franja), se abre debajo.
  const lineas = 2 + [contenido.extra ?? []].flat().length;
  const alto = TOOLTIP_RELLENO_PX + lineas * TOOLTIP_LINEA_PX;
  const abajo = p.y - contenido.alzaPx - alto < TOOLTIP_MARGEN_PX;
  return (
    <div
      role="tooltip"
      data-lado={abajo ? 'abajo' : 'arriba'}
      className={cn(
        'absolute z-20 pointer-events-none -translate-x-1/2 bg-inverso text-sobre-inverso rounded-control px-2.5 py-1.5 shadow-overlay whitespace-nowrap',
        !abajo && '-translate-y-full',
      )}
      style={{ left, top: abajo ? p.y + TOOLTIP_DEBAJO_PX : p.y - contenido.alzaPx }}
    >
      <p className="font-semibold text-body-sm tabular-nums">{contenido.titulo}</p>
      <p className="flex items-center gap-1.5 text-body-sm text-neutral-300 tabular-nums">
        {contenido.color && <span className="size-2 rounded-full shrink-0" style={{ background: contenido.color }} />}
        {contenido.detalle}
      </p>
      {[contenido.extra ?? []].flat().map((linea) => (
        <p key={linea} className="text-body-sm text-neutral-300 tabular-nums">
          {linea}
        </p>
      ))}
    </div>
  );
};

/** Porcentaje de stock de un almacén intermedio; undefined en el central o sin datos. */
const stockDe = (almacenes: AlmacenOperacion[], id: AlmacenOperacion['id']) =>
  almacenes.find((a) => a.id === id)?.porcentajeStock ?? undefined;

/** Divide la ruta de una unidad en el tramo ya recorrido y el pendiente, cortando en su posición. */
function dividirRuta(unidad: UnidadOperacion): { recorrido: Coordenada[]; pendiente: Coordenada[] } {
  const { ruta, posicion: p } = unidad;
  for (let i = 0; i < ruta.length - 1; i++) {
    const a = ruta[i];
    const b = ruta[i + 1];
    const enX = a.y === b.y && p.y === a.y && p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x);
    const enY = a.x === b.x && p.x === a.x && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
    if (enX || enY) return { recorrido: [...ruta.slice(0, i + 1), p], pendiente: [p, ...ruta.slice(i + 1)] };
  }
  return { recorrido: [], pendiente: ruta };
}

/**
 * Transform del ícono según el sentido del tramo que recorre, con centro en su anclaje. Las siluetas
 * miran al este: al oeste se espejan y al norte o al sur se giran 90°. Detenida, queda como está.
 */
function orientacionIcono(unidad: UnidadOperacion): string | undefined {
  const { pendiente } = dividirRuta(unidad);
  const p = pendiente[0];
  const siguiente = pendiente.find((q) => q.x !== p?.x || q.y !== p?.y);
  if (!p || !siguiente) return undefined;
  const dx = siguiente.x - p.x;
  const dy = siguiente.y - p.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'scale(-1, 1)' : undefined;
  // La y de la malla crece hacia el norte, que en pantalla es arriba.
  return dy > 0 ? 'rotate(-90)' : 'rotate(90)';
}

const CapasMapa: React.FC<CapasMapaProps> = ({
  vista,
  lienzo,
  capas,
  unidades,
  destinos,
  bloqueos,
  almacenes,
  almacenesOcultos,
  seleccion, foco,
  previa,
  agrupacion,
  nodoActivo,
  mostrarReticula,
  accesoTeclado,
  zonaControlesSuperior = null,
}) => {
  useTemaOscuro(); // los íconos de unidad se dibujan según el tema
  // Reloj simulado de la ejecución: mide cuánto le falta a cada avería.
  const { reloj } = useDatosOperacion();
  // Movimiento fluido (C29): las unidades se deslizan entre dos tics del reloj.
  const svgRef = useRef<SVGSVGElement>(null);
  useDeslizamientoUnidades(svgRef, vista);
  // Esquina superior izquierda de la malla en pantalla: de ahí parten el territorio, la cuadrícula y los rótulos.
  const origen = esquinaSuperiorIzquierda(vista);
  const paso = pasoCuadricula(vista.escala);
  const pasoPx = paso * vista.escala;
  // Al acercar, las unidades crecen (hasta 1,6×) y los demás símbolos y los rótulos, la mitad de eso: se siguen
  // viendo sobre calles más anchas sin tapar lo que las rodea. En la vista completa todo queda como siempre.
  const crecimiento = escalaMarcador(vista.escala, escalaDeEncuadre(lienzo));
  const crecimientoSimbolo = 1 + (crecimiento - 1) / 2;
  const transformSimbolo = crecimiento === 1 ? ICONO : `scale(${ESCALA_ICONO * crecimientoSimbolo})`;
  const tamanoRotulo = Math.round(11 * crecimientoSimbolo * 10) / 10;
  const anchoLetra = ANCHO_LETRA_ROTULO_PX * (tamanoRotulo / 11);

  // Operación (acotada) dibuja solo la ciudad: la cuadrícula termina en su borde y fuera queda un marco liso.
  // Sin acotar, la cuadrícula sigue por todo el lienzo.
  const territorio = lienzo.acotada
    ? { x: origen.x, y: origen.y, width: MALLA_ANCHO_KM * vista.escala, height: MALLA_ALTO_KM * vista.escala }
    : null;
  const claseCalle = territorio ? 'stroke-calle-mapa' : undefined;
  // En la ciudad, las líneas de los extremos las dibuja el borde.
  const iMin = territorio ? 1 : Math.floor((0 - origen.x) / pasoPx) - 1;
  const iMax = territorio ? Math.ceil(MALLA_ANCHO_KM / paso) - 1 : Math.ceil((lienzo.ancho - origen.x) / pasoPx) + 1;
  const jMin = territorio ? 1 : Math.floor((0 - origen.y) / pasoPx) - 1;
  const jMax = territorio ? Math.ceil(MALLA_ALTO_KM / paso) - 1 : Math.ceil((lienzo.alto - origen.y) / pasoPx) + 1;
  const decena = (linea: number) => territorio !== null && paso < 10 && (linea * paso) % 10 === 0;
  const arriba = territorio ? territorio.y : 0;
  const abajo = territorio ? territorio.y + territorio.height : lienzo.alto;
  const izquierda = territorio ? territorio.x : 0;
  const derecha = territorio ? territorio.x + territorio.width : lienzo.ancho;

  // Rótulos de los ejes: marcas cada 10 km a lo largo del plano
  const hayEspacioSuperior = origen.y >= FRANJA_CONTROLES_PX + 14;
  const yRotulosX = hayEspacioSuperior ? origen.y - 6 : Math.max(origen.y + 14, FRANJA_CONTROLES_PX + 4);

  const hayEspacioIzquierdo = origen.x >= 28;
  const xRotulosY = hayEspacioIzquierdo ? origen.x - 6 : Math.max(origen.x + 6, 8);
  const anchorY = hayEspacioIzquierdo ? 'end' : 'start';

  // Los rótulos no pasan del borde real de la malla (70 × 50 km): antes, al alejar o desplazar la
  // vista, seguían contando más allá (90k, 100k…) aunque ahí ya no hay ciudad.
  const totalRotulosX = Math.floor(MALLA_ANCHO_KM / 10) + 1;
  const totalRotulosY = Math.floor(MALLA_ALTO_KM / 10) + 1;

  const halo = { stroke: '#FFFFFF', strokeWidth: 3, paintOrder: 'stroke' } as const;

  // Unidades destacadas: la seleccionada, todas las que llevan el pedido seleccionado (F03, puede ir
  // fraccionado) o solo la que lleva la fracción seleccionada (F02).
  // Al pasar el mouse sobre una unidad o un destino, su ruta se destaca como si estuviera seleccionada, para
  // distinguir rutas que comparten calle sin tener que hacer clic.
  const unidadesDestacadas = new Set([...unidadesResaltadas(seleccion, destinos), ...unidadesDePrevia(previa, destinos, unidades)]);
  // Una unidad en refrigerio a mitad de su ruta conserva el dibujo de lo que le falta recorrer.
  const enRuta = unidades.filter((u) => u.estado === 'EN_RUTA' || (u.estado === 'EN_REFRIGERIO' && u.tramo !== undefined));
  // Unidades que coinciden en pantalla: las de un marcador cerrado no se dibujan sueltas.
  const ocultasPorMarcador = new Set(agrupacion.marcadores.filter((m) => !m.abierto).flatMap((m) => m.codigos));
  // Las rutas del mismo tipo y color se ven iguales: se unen en una sola línea por grupo (ver grupoDeRuta).
  // Solo grupos distintos que comparten calle se corren unos px, para que cada uno se vea (carriles paralelos).
  const piezasRuta = enRuta.map((u) => {
    const { recorrido, pendiente } = dividirRuta(u);
    return { unidad: u, recorrido, pendiente, grupo: grupoDeRuta(u), ...tramosPendientes(pendiente) };
  });
  const tramosPorGrupo = new Map<string, Set<string>>();
  for (const p of piezasRuta) {
    const tramos = tramosPorGrupo.get(p.grupo) ?? new Set<string>();
    p.tramos.forEach((_, t) => tramos.add(t));
    tramosPorGrupo.set(p.grupo, tramos);
  }
  const carriles = carrilesDeRutas([...tramosPorGrupo].map(([codigo, tramos]) => ({ codigo, tramos })));
  const opacidadRuta = (codigo: string) => {
    const destacada = unidadesDestacadas.has(codigo);
    if (foco && !foco.unidades.has(codigo) && !destacada) return 0.15;
    if (ocultasPorMarcador.has(codigo) && !destacada) return 0.2;
    return unidadesDestacadas.size > 0 && !destacada ? 0.35 : 1;
  };
  // Trazos unidos: un grupo por tipo + color + opacidad, con las rutas no destacadas.
  // Cada tramo guarda su sentido de avance, para que el punteado animado vaya hacia donde va la unidad; si
  // dos unidades del grupo lo recorren en sentidos opuestos, queda el de la primera.
  const trazosUnidos = new Map<string, { grupo: string; opacidad: number; unidad: UnidadOperacion; tramos: Map<string, Sentido>; puntas: [Coordenada, Coordenada][]; cortes: Coordenada[] }>();
  for (const p of piezasRuta) {
    if (unidadesDestacadas.has(p.unidad.codigo)) continue;
    const opacidad = opacidadRuta(p.unidad.codigo);
    const clave = `${p.grupo}@${opacidad}`;
    const t = trazosUnidos.get(clave) ?? { grupo: p.grupo, opacidad, unidad: p.unidad, tramos: new Map<string, Sentido>(), puntas: [], cortes: [] };
    p.tramos.forEach((sentido, x) => {
      if (!t.tramos.has(x)) t.tramos.set(x, sentido);
    });
    if (p.punta) t.puntas.push(p.punta);
    const inicio = p.punta?.[1] ?? p.pendiente[0];
    if (inicio) t.cortes.push(inicio);
    trazosUnidos.set(clave, t);
  }
  // De atrás hacia adelante: atenuados primero, plenos encima.
  const ordenTrazos = [...trazosUnidos.values()].sort((a, b) => a.opacidad - b.opacidad);

  const activo = proyectar(vista, nodoActivo);
  // Con un total resaltado, se atenúa todo objeto que no cuenta y no está seleccionado.
  const atenuar = (cuenta: boolean, seleccionado = false) => (foco && !cuenta && !seleccionado ? 0.2 : undefined);
  const unidadSeleccionada = (codigo: string) =>
    (seleccion?.tipo === 'vehiculo' && seleccion.codigo === codigo) || (seleccion?.tipo === 'fraccion' && seleccion.unidad === codigo);
  // De atrás hacia adelante: el resto, la que tiene el cursor encima y, al final, la seleccionada.
  const ordenDeApilado = (codigo: string) =>
    unidadSeleccionada(codigo) ? 2 : previa?.tipo === 'vehiculo' && previa.codigo === codigo ? 1 : 0;

  // Una averiada tipo 2 o 3 pasa al central a las 4 h y sigue averiada ahí: se dibuja aparte (ver separarUnidades).
  const { enCalle, enAlmacen } = separarUnidades(unidades);

  // En la malla acotada los rótulos no se salen del lienzo (mapa angosto).
  const marco = lienzo.acotada ? { x0: 0, y0: 0, x1: lienzo.ancho, y1: lienzo.alto } : undefined;
  const iconosUnidad = (): Estorbo[] =>
    !capas.unidades
      ? []
      : [
          ...enCalle.map((unidad) => ({ unidad, desplazamientoY: 0 })),
          ...enAlmacen.map(({ unidad, fila }) => ({ unidad, desplazamientoY: DESPLAZAMIENTO_EN_ALMACEN_PX * (fila + 1) })),
        ].flatMap(({ unidad, desplazamientoY }) => {
          const { x, y } = proyectar(vista, unidad.posicion);
          const centro = y + desplazamientoY;
          // El rótulo de la unidad tiene sitio fijo a su derecha: el del almacén lo esquiva a él.
          const rotuloX = x + iconoDeUnidad(unidad).medioAnchoVisible * crecimiento + 4;
          const ancho = Math.max(24, (unidad.codigo.length + 3) * anchoLetra);
          const medio = 11 * crecimiento;
          return [
            { x0: x - medio, y0: centro - medio, x1: x + medio, y1: centro + medio, de: unidad.codigo },
            { x0: rotuloX, y0: centro - 10, x1: rotuloX + ancho, y1: centro + 8, de: unidad.codigo },
          ];
        });

  // C22: nombre y stock de cada almacén, a la derecha de su símbolo y, si ahí se saldría o quedaría sobre una
  // unidad, a la izquierda, debajo o encima. Con stock van en dos líneas (el nombre y, debajo, el porcentaje):
  // ocupan unos 60 px de ancho en vez de más de 100.
  const rotulosAlmacen = (() => {
    const todos = ALMACENES.filter((a) => !almacenesOcultos.has(a.id)).map((almacen) => {
      const { x, y } = proyectar(vista, almacen.ubicacion);
      const stock = stockDe(almacenes, almacen.id);
      const lineas = stock === undefined ? [almacen.nombre] : [almacen.nombreCorto.replace('Int.', 'Interm.'), `${stock} %`];
      return { almacen, x, y, stock, lineas, ancho: Math.max(...lineas.map((l) => l.length)) * ANCHO_LETRA_ROTULO_PX };
    });
    const posiciones = colocarRotulos(
      todos.map(({ almacen, x, y, ancho, lineas }) => {
        // dy es la línea base de la primera línea: al costado el texto se centra en el símbolo; encima se sube
        // según cuántas líneas lleva para no tocarlo.
        const dos = lineas.length > 1;
        const costado = dos ? -1 : 5;
        const encima = dos ? -31 : -17;
        return {
          id: almacen.id,
          candidatos: (
            [
              { dx: ROTULO_ALMACEN_PX, dy: costado, anclaje: undefined, desde: 0 },
              { dx: -ROTULO_ALMACEN_PX, dy: costado, anclaje: 'end', desde: -ancho },
              { dx: 0, dy: 27, anclaje: 'middle', desde: -ancho / 2 },
              { dx: 0, dy: encima, anclaje: 'middle', desde: -ancho / 2 },
            ] as const
          ).map(({ dx, dy, anclaje, desde }) => {
            const x0 = x + dx + desde;
            return { valor: { dx, dy, anclaje }, caja: { x0, y0: y + dy - 15, x1: x0 + ancho, y1: y + dy + INTERLINEA_ROTULO_PX * (lineas.length - 1) + 3 } };
          }),
        };
      }),
      [...iconosUnidad(), ...todos.map(({ almacen, x, y }) => ({ x0: x - 12, y0: y - 12, x1: x + 12, y1: y + 12, de: almacen.id }))],
      marco,
    );
    return todos.map((a) => ({ ...a, posicion: posiciones.get(a.almacen.id)! }));
  })();

  // Unidades que coinciden en pantalla: las de un marcador cerrado no se dibujan sueltas.
  const lugaresEnGrupo = agrupacion.lugares;

  const dibujarUnidad = (u: UnidadOperacion, desplazamientoY: number) => {
    const { x, y } = proyectar(vista, u.posicion);
    const averiada = u.estado === 'AVERIADA';
    const refrigerio = u.estado === 'EN_REFRIGERIO';
    const color = colorDeUnidad(u);
    const seleccionada = unidadSeleccionada(u.codigo);
    const icono = iconoDeUnidad(u);
    // El rótulo va siempre en el mismo sitio, a la derecha del ícono: no salta cuando otra unidad se cruza.
    const rotuloX = icono.medioAnchoVisible * crecimiento + (seleccionada ? 6 : 4);
    const lugar = lugaresEnGrupo.get(u.codigo) ?? { dx: 0, dy: 0, rotuloDx: 0, rotuloDy: 0 };
    // Solo si no cabe antes del borde derecho del lienzo va a la izquierda: depende de la posición de la unidad,
    // nunca de las demás, así que no salta cuando otra se cruza. La hora de regreso (avería o refrigerio) va
    // solo en el tooltip: en el mapa tapaba a las unidades vecinas.
    const anchoRotulo =
      (averiada && u.averia) || refrigerio
        ? 23 * crecimientoSimbolo + u.codigo.length * anchoLetra
        : (u.codigo.length + (averiada ? 11 : 0) + (u.rescate ? rotuloRescate(u.rescate).length + 3 : 0)) * anchoLetra;
    // En el abanico de un marcador el rótulo va hacia afuera, del lado donde quedó su ícono.
    const lado = lugar.lado ?? (x + lugar.dx + lugar.rotuloDx + rotuloX + anchoRotulo > lienzo.ancho - 4 ? -1 : 1);
    const anclaje = lado === -1 ? 'end' : undefined;
    return (
      // El grupo exterior lo mueve useDeslizamientoUnidades (reescribe su transform); el desplazamiento
      // bajo un almacén va en el grupo interior para no perderse.
      <g
        key={u.codigo}
        transform={`translate(${x}, ${y})`}
        className="cursor-pointer"
        data-objeto={`vehiculo:${u.codigo}`}
        {...accesoTeclado(`vehiculo:${u.codigo}`)}
        opacity={atenuar(foco?.unidades.has(u.codigo) ?? false, seleccionada)}
        data-mover={u.codigo}
        data-kx={u.posicion.x}
        data-ky={u.posicion.y}
      >
        <g transform={desplazamientoY === 0 ? undefined : `translate(0, ${desplazamientoY})`} data-en-almacen={desplazamientoY === 0 ? undefined : true}>
        {/* Corrimiento dentro del grupo de unidades juntas; se anima para que el grupo se forme sin saltos. */}
        <g
          data-grupo-unidades={lugar.dx !== 0 || lugar.dy !== 0 ? true : undefined}
          style={{ transform: `translate(${lugar.dx}px, ${lugar.dy}px)`, transition: 'transform 250ms ease-out' }}
        >
          <g data-crecimiento={crecimiento === 1 ? undefined : crecimiento.toFixed(2)} transform={crecimiento === 1 ? undefined : `scale(${crecimiento})`}>
            <AreaClic />
            {seleccionada && <image href={haloSeleccion} x={-15} y={-15} width={30} height={30} />}
            <image
              href={icono.href}
              x={-icono.centroX}
              y={-icono.centroY}
              width={icono.ancho}
              height={icono.alto}
              transform={averiada ? undefined : orientacionIcono(u)}
            />
          </g>
          {/* En un grupo vertical los códigos van en columna junto al borde del grupo (derecho o izquierdo). */}
          <g
            data-rotulo-unidad
            transform={lugar.lado !== undefined ? undefined : `translate(${lado === 1 ? lugar.rotuloDx : -lugar.rotuloDx - 2 * lugar.dx}, ${lugar.rotuloDy})`}
          >
          {averiada ? (
            u.averia ? (
              // Ícono · insignia del tipo con el anillo de lo que falta · código (la hora de regreso, en el tooltip).
              <>
                <g transform={`translate(${lado * (rotuloX + 9 * crecimientoSimbolo)}, 0)`} data-averia={u.averia.tipo}>
                  <g transform={transformSimbolo}>
                    <InsigniaAveria tipo={u.averia.tipo} restante={fraccionRestante(u.averia.desde, u.averia.vuelve, reloj)} />
                  </g>
                </g>
                <text x={lado * (rotuloX + 23 * crecimientoSimbolo)} textAnchor={anclaje} y="4" fill={color} fontSize={tamanoRotulo} fontWeight="600" {...halo}>
                  {u.codigo}
                </text>
              </>
            ) : (
              <text x={lado * rotuloX} textAnchor={anclaje} y="4" fill={color} fontSize={tamanoRotulo} fontWeight="600" {...halo}>
                {u.codigo} · averiada
              </text>
            )
          ) : refrigerio ? (
            // Ícono · tazón con el anillo de lo que falta de la pausa · código (la hora en que vuelve, en el tooltip).
            <>
              <g transform={`translate(${lado * (rotuloX + 9 * crecimientoSimbolo)}, 0)`} data-refrigerio>
                <g transform={transformSimbolo}>
                  <InsigniaRefrigerio restante={u.refrigerio ? fraccionRestante(u.refrigerio.desde, u.refrigerio.vuelve, reloj) : undefined} />
                </g>
              </g>
              <text x={lado * (rotuloX + 23 * crecimientoSimbolo)} textAnchor={anclaje} y="4" fill="#334155" fontSize={tamanoRotulo} fontWeight="600" {...halo}>
                {u.codigo}
              </text>
            </>
          ) : (
            // Solo el código identifica la unidad (la carga está en el color del ícono y en el tooltip). Si
            // rescata a una averiada, dice a quién, para que el desvío no parezca un error.
            <text x={lado * rotuloX} textAnchor={anclaje} y="4" fill="#334155" fontSize={tamanoRotulo} fontWeight="600" {...halo}>
              {u.codigo}
              {u.rescate && <tspan fill={COLOR_RESCATE}>{` · ${rotuloRescate(u.rescate)}`}</tspan>}
            </text>
          )}
          </g>
        </g>
        </g>
      </g>
    );
  };

  // En tema oscuro el lienzo, la cuadrícula, los rótulos y sus halos pasan a tonos oscuros (clase lienzo-mapa).
  return (
    <svg ref={svgRef} className="lienzo-mapa absolute inset-0 w-full h-full">
      {territorio && (
        <>
          {/* La ciudad es una hoja blanca con un filete claro. El marco que la rodea evita que un símbolo del borde
              caiga sobre el margen oscuro; en tema claro se funde con ese margen. */}
          <rect
            data-marco
            x={territorio.x - MARCO_ACOTADO_PX}
            y={territorio.y - MARCO_ACOTADO_PX}
            width={territorio.width + 2 * MARCO_ACOTADO_PX}
            height={territorio.height + 2 * MARCO_ACOTADO_PX}
            rx="14"
            className="fill-fuera-mapa"
          />
          <rect data-territorio {...territorio} rx="8" className="fill-lienzo-mapa stroke-borde-mapa" strokeWidth="1" />
        </>
      )}

      {/* Cuadrícula: en la ciudad, las calles de cada 10 km (las rotuladas) un poco más marcadas. */}
      {Array.from({ length: Math.max(0, iMax - iMin + 1) }, (_, idx) => {
        const i = iMin + idx;
        const x = origen.x + i * pasoPx;
        return (
          <line
            key={`gv${i}`}
            x1={x}
            y1={arriba}
            x2={x}
            y2={abajo}
            stroke="#E2E8F0"
            className={claseCalle}
            strokeWidth={decena(i) ? 1.75 : 1}
          />
        );
      })}
      {Array.from({ length: Math.max(0, jMax - jMin + 1) }, (_, idx) => {
        const j = jMin + idx;
        const y = origen.y + j * pasoPx;
        return (
          <line
            key={`gh${j}`}
            x1={izquierda}
            y1={y}
            x2={derecha}
            y2={y}
            stroke="#E2E8F0"
            className={claseCalle}
            strokeWidth={decena(j) ? 1.75 : 1}
          />
        );
      })}

      {/* Rótulos cada 10 km (no en la malla acotada: allí las coordenadas se leen bajo el cursor) */}
      {!lienzo.acotada && Array.from({ length: Math.max(0, totalRotulosX) }, (_, i) => {
        const x = origen.x + i * 10 * vista.escala;
        if (x < 14 || x > lienzo.ancho - 16) return null;
        return (
          <text key={`rx${i}`} x={x} y={yRotulosX} fill="#94A3B8" fontSize="12" textAnchor="middle" {...halo}>
            {i * 10}k
          </text>
        );
      })}
      {!lienzo.acotada && Array.from({ length: Math.max(0, totalRotulosY) }, (_, i) => {
        const y = origen.y + i * 10 * vista.escala + 4;
        const topeSuperior = hayEspacioSuperior ? 14 : yRotulosX + 16;
        if (y < topeSuperior || y > lienzo.alto - 6) return null;
        return (
          <text key={`ry${i}`} x={xRotulosY} y={y} fill="#94A3B8" fontSize="12" textAnchor={anchorY} {...halo}>
            {filaEnPantalla(i * 10)}k
          </text>
        );
      })}

      {/* Malla acotada: coordenadas cada 10 km en el marco, x abajo e y a la izquierda, para ubicar un punto sin
          pasar el cursor. Si el borde de la ciudad sale de la vista (zoom), se pegan al borde visible. La unidad
          (km) va una sola vez, en el último rótulo de cada eje. */}
      {territorio && (
        <g data-coordenadas fontSize="11" fontWeight="500">
          {Array.from({ length: totalRotulosX }, (_, i) => {
            const x = origen.x + i * 10 * vista.escala;
            if (x < 10 || x > lienzo.ancho - 10) return null;
            const y = Math.min(territorio.y + territorio.height + 18, lienzo.alto - 8);
            return (
              <text key={`cx${i}`} data-coordenada-x={i * 10} x={x} y={y} fill="#64748B" textAnchor="middle" {...halo}>
                {i === totalRotulosX - 1 ? `${i * 10} km` : i * 10}
              </text>
            );
          })}
          {Array.from({ length: totalRotulosY }, (_, i) => {
            const y = origen.y + i * 10 * vista.escala + 4;
            if (y > lienzo.alto - 24) return null;
            const valor = filaEnPantalla(i * 10);
            const texto = i === 0 ? `${valor} km` : String(valor);
            let fuera = territorio.x - 7 >= 20;
            let x = fuera ? territorio.x - 7 : 6;
            // Arriba quedan el buscador y, si los hay, los indicadores. Con solo el buscador a la izquierda, el
            // rótulo (el de arriba es "50 km", el único con la unidad) se corre al lado de adentro del borde.
            if (y < FRANJA_CONTROLES_PX + 4) {
              if (zonaControlesSuperior === null) return null;
              const izquierdaTexto = fuera ? x - texto.length * ANCHO_LETRA_COORDENADA_PX : x;
              if (izquierdaTexto < zonaControlesSuperior + 4) {
                fuera = false;
                x = Math.max(territorio.x + 6, zonaControlesSuperior + 4);
              }
            }
            return (
              <text key={`cy${i}`} data-coordenada-y={valor} x={x} y={y} fill="#64748B" textAnchor={fuera ? 'end' : 'start'} {...halo}>
                {texto}
              </text>
            );
          })}
        </g>
      )}

      {/* --- RUTAS: tramo recorrido (gris sólido) y pendiente (punteado). El pendiente lleva el color de la
          holgura más ajustada que le queda y el grosor de su tipo de vehículo; el regreso al almacén queda en
          gris. Las rutas del mismo tipo y color se unen en una sola línea, cuyo punteado avanza: cada tramo se
          dibuja en el sentido de avance de su unidad. Destacada: azul que avanza sobre una banda del color de su holgura, por unidad. Con algo
          seleccionado, las demás rutas se atenúan para que la destacada resalte más. --- */}
      {capas.rutas &&
        piezasRuta.map(
          ({ unidad, recorrido }) =>
            recorrido.length > 1 && (
              <path
                key={`recorrido-${unidad.codigo}`}
                data-recorrido={unidad.codigo}
                d={trazado(vista, recorrido)}
                fill="none"
                stroke={COLOR_RUTA_RECORRIDA}
                strokeWidth="2"
                opacity={opacidadRuta(unidad.codigo)}
              />
            ),
        )}
      {capas.rutas &&
        ordenTrazos.map(({ grupo, opacidad, unidad, tramos, puntas, cortes }) => {
          const trazo = trazoDeRuta(unidad);
          const carril = carriles.get(grupo) ?? 0;
          const d = [...puntas, ...segmentosDeTramos(tramos, cortes)].map((s) => trazado(vista, s)).join(' ');
          if (!d) return null;
          return (
            <g
              key={`ruta-${grupo}@${opacidad}`}
              data-ruta={grupo}
              data-holgura={trazo.nivel ?? 'RETORNO'}
              transform={carril ? `translate(${carril} ${carril})` : undefined}
              opacity={opacidad}
            >
              <path data-casco-ruta d={d} fill="none" stroke="#FFFFFF" strokeWidth={trazo.grosor + 2.5} strokeLinecap="square" />
              <path
                className="ruta-avanza"
                d={d}
                fill="none"
                stroke={trazo.color}
                strokeWidth={trazo.grosor}
                strokeDasharray={trazo.punteado}
                strokeLinejoin="round"
              />
            </g>
          );
        })}
      {capas.rutas &&
        piezasRuta
          .filter(({ unidad }) => unidadesDestacadas.has(unidad.codigo))
          .map(({ unidad, pendiente, grupo }) => {
            const trazo = trazoDeRuta(unidad);
            const carril = carriles.get(grupo) ?? 0;
            const d = trazado(vista, pendiente);
            return (
              <g
                key={`ruta-${unidad.codigo}`}
                data-ruta={unidad.codigo}
                data-holgura={trazo.nivel ?? 'RETORNO'}
                transform={carril ? `translate(${carril} ${carril})` : undefined}
              >
                <path data-banda-ruta d={d} fill="none" stroke={trazo.color} strokeWidth="9" strokeLinejoin="round" strokeLinecap="round" opacity="0.35" />
                <path className="ruta-avanza" d={d} fill="none" stroke="#1E40AF" strokeWidth={2.5} strokeDasharray="7 5" strokeLinejoin="round" />
              </g>
            );
          })}

      {/* --- BLOQUEOS (LE-037): tramo de calle cortado --- */}
      {capas.bloqueos &&
        bloqueos.map((b) => {
          const a = proyectar(vista, b.desde);
          const z = proyectar(vista, b.hasta);
          const m = { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 };
          return (
            <g key={b.id}>
              <TramoBloqueado a={a} z={z} />
              <g transform={`translate(${m.x}, ${m.y})`} data-objeto={`bloqueo:${b.id}`} opacity={atenuar(false)}>
                <AreaClic />
                <MarcaBloqueo pulso />
              </g>
            </g>
          );
        })}

      {/* --- DESTINOS: pin con el color de la holgura del pedido --- */}
      {capas.destinos &&
        destinos.map((d) => {
          const { x, y } = proyectar(vista, d.destino);
          const seleccionado = destinoResaltado(seleccion, d);
          // Mientras su unidad lo entrega, el pin cambia de color para distinguirlo de los que esperan.
          const entregando = unidades.some((u) => u.codigo === d.unidad && u.pedidoEnEntrega === d.pedido);
          return (
            <g
              key={`${d.pedido}-${d.unidad}`}
              transform={`translate(${x}, ${y})`}
              className="cursor-pointer"
              data-objeto={`pedido:${d.pedido}`}
              {...accesoTeclado(`pedido:${d.pedido}`)}
              opacity={atenuar(foco?.pedidos.has(d.pedido) ?? false, seleccionado)}
            >
              <AreaClic />
              <g data-icono transform={transformSimbolo}>
                {/* El marcador está centrado en el punto de llegada: el anillo de selección es concéntrico. */}
                {seleccionado && <circle data-seleccion-destino r="14" fill="none" stroke="#1E40AF" strokeWidth="2" />}
                <MarcadorDestino color={entregando ? COLOR_EN_ENTREGA : COLOR_NIVEL[d.nivel]} critico={!entregando && d.nivel === 'ROJO'} />
              </g>
            </g>
          );
        })}
      {/* El servidor da el pedido por entregado al llegar: durante el servicio ya no está entre las paradas,
          así que su pin se dibuja en la unidad que lo entrega y, al tocarlo, abre esa unidad. */}
      {capas.destinos &&
        unidades
          .filter((u) => u.pedidoEnEntrega && !destinos.some((d) => d.pedido === u.pedidoEnEntrega))
          .map((u) => {
            const { x, y } = proyectar(vista, u.posicion);
            return (
              <g
                key={`entrega-${u.codigo}`}
                transform={`translate(${x}, ${y})`}
                className="cursor-pointer"
                data-objeto={`vehiculo:${u.codigo}`}
                opacity={atenuar((foco?.unidades.has(u.codigo) || foco?.pedidos.has(u.pedidoEnEntrega!)) ?? false, unidadSeleccionada(u.codigo))}
              >
                {/* El marcador va sobre la unidad, no encima de su ícono. */}
                <g transform={`translate(0, ${-DESPLAZAMIENTO_ENTREGA_PX})`}>
                  <AreaClic />
                  <g data-icono transform={transformSimbolo}>
                    <MarcadorDestino color={COLOR_EN_ENTREGA} />
                  </g>
                </g>
              </g>
            );
          })}

      {/* --- MARCADORES: desde cinco unidades juntas, un círculo con el número y el color de la peor. Abierto,
          sus unidades salen en abanico, unidas al centro por una línea guía. --- */}
      {capas.unidades &&
        agrupacion.marcadores.map((m) => {
          const resumen = resumirMarcador(m.codigos, unidades);
          const centro = centroDeUnidades(m.codigos, unidades);
          const { x, y } = proyectar(vista, centro);
          return (
            <g
              key={`grupo:${m.id}`}
              transform={`translate(${x}, ${y})`}
              className="cursor-pointer"
              data-objeto={`grupo:${m.id}`}
              {...accesoTeclado(`grupo:${m.id}`)}
              data-marcador={m.abierto ? 'abierto' : 'cerrado'}
              data-mover={`grupo:${m.id}`}
              data-kx={centro.x}
              data-ky={centro.y}
            >
              {m.anillo.map((a) => (
                <line key={a.codigo} x1="0" y1="0" x2={a.dx} y2={a.dy} stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="3 3" pointerEvents="none" />
              ))}
              <circle r={RADIO_MARCADOR_PX + 3} fill="transparent" />
              <MarcadorGrupo color={resumen.color} cantidad={m.codigos.length} averiadas={resumen.hayAveriadas} />
            </g>
          );
        })}

      {/* --- UNIDADES en ruta (color por ocupación, CF-02) y averiadas en el punto de la avería --- */}
      {/* La unidad seleccionada se dibuja al final: queda encima de las que la rodean en un grupo. */}
      {capas.unidades &&
        [...enCalle]
          .filter((u) => !ocultasPorMarcador.has(u.codigo))
          .sort((a, b) => ordenDeApilado(a.codigo) - ordenDeApilado(b.codigo))
          .map((u) => dibujarUnidad(u, 0))}

      {/* --- ALMACENES (posiciones de ConfiguracionDominio): al final, para que su símbolo y su rótulo
          nunca queden tapados por una ruta o una unidad que pase cerca. --- */}
      {capas.almacenes &&
        rotulosAlmacen.map(({ almacen, x, y, stock, lineas, posicion }) => {
          const estado = almacenes.find((a) => a.id === almacen.id);
          const nivel = estado?.nivelStock;
          // Semáforo + vacío de stock (verde = abastecido); vacío deja el depósito hueco y rojo.
          const color = stock === undefined || !nivel ? '#64748B' : COLOR_STOCK[nivel];
          const central = almacen.id === 'CENTRAL';
          return (
            <g
              key={almacen.id}
              transform={`translate(${x}, ${y})`}
              className="cursor-pointer"
              data-objeto={`almacen:${almacen.id}`}
              {...accesoTeclado(`almacen:${almacen.id}`)}
              opacity={atenuar(false, seleccion?.tipo === 'almacen' && seleccion.codigo === almacen.id)}
            >
              <AreaClic />
              <g data-icono transform={transformSimbolo}>
                {seleccion?.tipo === 'almacen' && seleccion.codigo === almacen.id && (
                  <circle r="21" fill="none" stroke="#1E40AF" strokeWidth="2" />
                )}
                {central ? <AlmacenCentral /> : <AlmacenIntermedio color={color} fraccionStock={stock === undefined ? undefined : stock / 100} />}
                {estado?.stockBajo && (
                  <g transform="translate(11, -10)">
                    <InsigniaStockBajo />
                  </g>
                )}
              </g>
              <g data-rotulo-almacen>
                {lineas.map((linea, i) => (
                  <text
                    key={i}
                    x={posicion.dx}
                    y={posicion.dy + i * INTERLINEA_ROTULO_PX}
                    textAnchor={posicion.anclaje}
                    fill={i === 0 ? '#334155' : '#475569'}
                    fontSize={i === 0 ? 12 : 11}
                    fontWeight={i === 0 ? 600 : 500}
                    {...halo}
                  >
                    {linea}
                  </text>
                ))}
              </g>
            </g>
          );
        })}

      {/* --- AVERIADAS EN UN ALMACÉN (tipo 2 y 3 tras pasar al central): encima de los almacenes y debajo
          de su símbolo, una por fila, para que el rótulo del almacén no tape la insignia de la avería. --- */}
      {capas.unidades && enAlmacen.map(({ unidad, fila }) => dibujarUnidad(unidad, DESPLAZAMIENTO_EN_ALMACEN_PX * (fila + 1)))}

      {/* Retícula del nodo bajo el cursor: solo mientras el cursor está sobre el mapa. */}
      {mostrarReticula && (
        <g transform={`translate(${activo.x}, ${activo.y})`} pointerEvents="none">
          <circle r="6" fill="none" stroke="#1E40AF" strokeWidth="1.5" strokeDasharray="2 2" />
          <circle r="2.5" fill="#1E40AF" />
        </g>
      )}
    </svg>
  );
};
