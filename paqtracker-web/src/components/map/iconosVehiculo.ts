import type { TipoUnidad } from '../../config/dominio';
import { COLOR_SEMAFORO, nivelDeOcupacion } from '../../lib/semaforo';
import type { UnidadOperacion } from '../../types/operacion';

// Íconos de unidad vistos desde arriba, dibujados mirando al este para que giren con la calle sin quedar de
// costado ni de cabeza (son simétricos respecto de su eje de marcha). El color del cuerpo indica la ocupación
// (vacío hueco, verde, ámbar, rojo) o la avería. Alrededor lleva un contorno de un solo grosor (`CONTORNO`) del
// color del lienzo del tema: separa al ícono de la malla y de las rutas sin competir con el color, que es el dato
// (en tema claro es blanco; en oscuro, un recorte oscuro y no un anillo brillante).
// Se usan como data URI en <image> y en <img>, con el mismo tamaño en el mapa, la leyenda y las listas. Como una
// imagen no ve el CSS de la página, el tema se resuelve al dibujar: colores propios para el oscuro (≥ 3:1 sobre
// su lienzo, WCAG 1.4.11) y ruedas y detalles que lo siguen. Quien muestra un ícono usa `useTemaOscuro()` para
// redibujarse al cambiar de tema.

/** Caja común, en px, centrada en el nodo de la unidad. */
const ANCHO = 28;
const ALTO = 20;
/** Grosor del contorno que rodea a todo el ícono, en px. */
const CONTORNO = 1.5;

export type TemaIcono = 'claro' | 'oscuro';

/** Lienzo del mapa (`lienzo-mapa` de tailwind.config.js) y color de las ruedas, por tema. */
const TEMA: Record<TemaIcono, { lienzo: string; rueda: string }> = {
  claro: { lienzo: '#FFFFFF', rueda: '#1F2937' },
  oscuro: { lienzo: '#0F1729', rueda: '#8794AD' },
};

/** Tema vigente: la clase `oscuro` de <html> (hooks/useTema.ts). */
export const temaActual = (): TemaIcono =>
  typeof document !== 'undefined' && document.documentElement.classList.contains('oscuro') ? 'oscuro' : 'claro';

interface Pintura {
  /** Color de la ocupación o de la avería. */
  color: string;
  /** Atributos del cuerpo: relleno, o hueco si va vacía. */
  cuerpo: string;
  /** Color de lo que se dibuja sobre el cuerpo (lunas, casco). */
  detalle: string;
  /** Color del lienzo del tema: el del contorno. */
  lienzo: string;
  rueda: string;
}

/** Contorno de una pieza: un trazo del color del lienzo de `2·CONTORNO`, para que mida lo mismo en todas. */
const silueta = (lienzo: string, grosor = 0) =>
  `stroke="${lienzo}" stroke-width="${grosor + 2 * CONTORNO}" stroke-linejoin="round" stroke-linecap="round" fill="${lienzo}"`;

const RUEDAS_AUTO =
  '<rect x="-8" y="-7" width="4.5" height="2" rx="1"/><rect x="3.5" y="-7" width="4.5" height="2" rx="1"/>' +
  '<rect x="-8" y="5" width="4.5" height="2" rx="1"/><rect x="3.5" y="5" width="4.5" height="2" rx="1"/>';

const DIBUJOS: Record<TipoUnidad, { medioAncho: number; trazos: (p: Pintura) => string }> = {
  AUTO: {
    medioAncho: 12,
    trazos: ({ cuerpo, detalle, lienzo, rueda }) =>
      // Contorno del cuerpo y de las ruedas, que sobresalen de él.
      `<g ${silueta(lienzo)}><rect x="-11" y="-5.8" width="22" height="11.6" rx="4.2"/>${RUEDAS_AUTO}</g>` +
      `<g fill="${rueda}">${RUEDAS_AUTO}</g>` +
      `<rect x="-11" y="-5.8" width="22" height="11.6" rx="4.2" ${cuerpo}/>` +
      // Parabrisas (adelante) y luna trasera.
      `<path d="M2.5 -4L5.8 -3.2Q6.8 0 5.8 3.2L2.5 4Z" fill="${detalle}"/>` +
      `<path d="M-6.8 -3.4L-4.6 -4V4L-6.8 3.4Z" fill="${detalle}"/>`,
  },
  MOTO: {
    medioAncho: 11.5,
    trazos: ({ color, cuerpo, lienzo, rueda }) =>
      `<g ${silueta(lienzo)}><rect x="-11" y="-2" width="22" height="4" rx="2"/><rect x="-10" y="-5" width="8" height="10" rx="1.5"/></g>` +
      `<path d="M5.2 -6V6" stroke="${lienzo}" stroke-width="${1.7 + 2 * CONTORNO}" stroke-linecap="round"/>` +
      `<g fill="${rueda}"><rect x="6" y="-1.8" width="5.5" height="3.6" rx="1.6"/><rect x="-11.5" y="-1.8" width="4" height="3.6" rx="1.6"/></g>` +
      // Carenado y, atrás, el cajón de reparto, que la distingue de la bicicleta.
      `<path d="M-4 -2.6L4 -3L7 0L4 3L-4 2.6Z" ${cuerpo}/>` +
      `<rect x="-9.5" y="-4.6" width="7.4" height="9.2" rx="1.4" ${cuerpo}/>` +
      `<path d="M5.2 -6V6" stroke="${cuerpo.includes('stroke') ? color : rueda}" stroke-width="1.7" stroke-linecap="round"/>`,
  },
  BICICLETA: {
    medioAncho: 11,
    trazos: ({ color, cuerpo, detalle, lienzo, rueda }) =>
      `<g fill="none" stroke="${lienzo}" stroke-linecap="round"><path d="M-11 0H11" stroke-width="${2 + 2 * CONTORNO}"/><path d="M5.5 -5.5V5.5" stroke-width="${2 + 2 * CONTORNO}"/></g>` +
      // Ciclista: hombros y casco, con su propio contorno.
      `<ellipse cx="-1" cy="0" rx="3.4" ry="4.4" ${silueta(lienzo)}/>` +
      `<path d="M-11 0H-4.5M4.5 0H11" stroke="${rueda}" stroke-width="2" stroke-linecap="round"/>` +
      `<path d="M-6 0H6" stroke="${color}" stroke-width="2"/>` +
      `<path d="M5.5 -5.5V5.5" stroke="${color}" stroke-width="2" stroke-linecap="round"/>` +
      `<ellipse cx="-1" cy="0" rx="3.4" ry="4.4" ${cuerpo}/><circle cx="0.2" cy="0" r="1.6" fill="${detalle}"/>`,
  },
};

/** Gris sólido cuando no hay dato; distinto del "vacío", que se dibuja hueco. */
export const COLOR_SIN_DATO = '#64748B';

/**
 * Color de cada tipo de avería (D8–D10): fuera de la paleta del semáforo, distinto del almacén central
 * (#0F172A), del bloqueo y de los otros tipos (ΔE00 ≥ 19 con todos). Sobre blanco: 5,93 / 10,03 / 10,15:1,
 * y el número blanco de la insignia, lo mismo. La insignia suma número y forma por tipo.
 *   1 azul celeste #0369A1 · 2 ciruela #701A75 · 3 marrón sombra #5B3A1E
 */
export const COLOR_AVERIA: Record<1 | 2 | 3, string> = { 1: '#0369A1', 2: '#701A75', 3: '#5B3A1E' };
/** Averiada sin detalle de la avería (aún no llegó del servidor). */
export const COLOR_AVERIADA_SIN_TIPO = '#334155';

/**
 * Cómo se dibuja cada color del ícono sobre el lienzo oscuro (#0F1729). Los de la paleta clara, de tonos oscuros,
 * se pierden ahí (rojo 2,8:1, avería 2 y 3 1,8:1): estos son del mismo matiz, más claros, y todos pasan de 3:1.
 * Quien pide un ícono sigue dando el color de siempre (`colorDeUnidad`); aquí se traduce al tema.
 */
export const COLOR_ICONO_OSCURO: Record<string, string> = {
  '#64748B': '#94A3B8', // vacío / sin dato
  '#15803D': '#3DBE6E', // verde
  '#C77700': '#E8A317', // ámbar
  '#B91C1C': '#F26D6D', // rojo
  '#0369A1': '#4DB2E8', // avería tipo 1
  '#701A75': '#D07FD8', // avería tipo 2
  '#5B3A1E': '#C89A6A', // avería tipo 3
  [COLOR_AVERIADA_SIN_TIPO]: '#A8B5C9',
};

type UnidadConCarga = Pick<UnidadOperacion, 'tipo' | 'estado' | 'carga' | 'capacidad'> & Partial<Pick<UnidadOperacion, 'averia'>>;

/** Color de una unidad en toda la interfaz: el de su tipo de avería si está averiada; si no, el semáforo + vacío de su carga. */
export const colorDeUnidad = (u: Omit<UnidadConCarga, 'tipo'>) => {
  if (u.estado === 'AVERIADA') return u.averia ? COLOR_AVERIA[u.averia.tipo] : COLOR_AVERIADA_SIN_TIPO;
  return COLOR_SEMAFORO[nivelDeOcupacion(u.carga, u.capacidad)];
};

/** Unidad sin carga (y no averiada): su ícono va hueco. */
export const unidadVacia = (u: Omit<UnidadConCarga, 'tipo'>) =>
  u.estado !== 'AVERIADA' && nivelDeOcupacion(u.carga, u.capacidad) === 'VACIO';

/** Ícono de una unidad con su color y, si va vacía, hueco. */
export const iconoDeUnidad = (u: UnidadConCarga) => iconoVehiculo(u.tipo, colorDeUnidad(u), unidadVacia(u));

/** Ícono de un conjunto de unidades por su carga total; gris sólido si no hay capacidad (ninguna fuera). */
export const iconoDeCarga = (tipo: TipoUnidad, carga: number, capacidad: number) => {
  if (capacidad === 0) return iconoVehiculo(tipo, COLOR_SIN_DATO);
  const nivel = nivelDeOcupacion(carga, capacidad);
  return iconoVehiculo(tipo, COLOR_SEMAFORO[nivel], nivel === 'VACIO');
};

export interface IconoVehiculoMapa {
  href: string;
  ancho: number;
  alto: number;
  centroX: number;
  centroY: number;
  /** Medio ancho de la silueta visible, para ubicar el rótulo a su derecha. */
  medioAnchoVisible: number;
}

const cache = new Map<string, IconoVehiculoMapa>();

/**
 * `hueco`: cuerpo del color del lienzo con contorno del color, para la unidad vacía.
 * `tema`: el vigente por omisión; el ícono dibujado para un tema no sirve en el otro, y la caché los distingue.
 */
export function iconoVehiculo(tipo: TipoUnidad, colorBase: string, hueco = false, tema: TemaIcono = temaActual()): IconoVehiculoMapa {
  const clave = `${tema}${tipo}${colorBase}${hueco ? 'hueco' : ''}`;
  const enCache = cache.get(clave);
  if (enCache) return enCache;
  const { medioAncho, trazos } = DIBUJOS[tipo];
  const { lienzo, rueda } = TEMA[tema];
  const color = (tema === 'oscuro' && COLOR_ICONO_OSCURO[colorBase]) || colorBase;
  const cuerpo = hueco ? `fill="${lienzo}" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"` : `fill="${color}"`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}" viewBox="${-ANCHO / 2} ${-ALTO / 2} ${ANCHO} ${ALTO}">` +
    `${trazos({ color, cuerpo, detalle: hueco ? color : lienzo, lienzo, rueda })}</svg>`;
  const icono = {
    href: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    ancho: ANCHO,
    alto: ALTO,
    centroX: ANCHO / 2,
    centroY: ALTO / 2,
    medioAnchoVisible: medioAncho,
  };
  cache.set(clave, icono);
  return icono;
}
