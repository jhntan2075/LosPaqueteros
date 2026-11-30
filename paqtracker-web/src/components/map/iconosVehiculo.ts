import type { TipoUnidad } from '../../config/dominio';
import { COLOR_SEMAFORO, nivelDeOcupacion } from '../../lib/semaforo';
import type { UnidadOperacion } from '../../types/operacion';

// Íconos de unidad vistos desde arriba, dibujados mirando al este para que giren con la calle sin quedar de
// costado ni de cabeza (son simétricos respecto de su eje de marcha). El color del cuerpo indica la ocupación
// (vacío hueco, verde, ámbar, rojo) o la avería; el contorno blanco los separa de la malla y de las rutas.
// Se usan como data URI en <image> y en <img>, con el mismo tamaño en el mapa, la leyenda y las listas.

/** Caja común, en px, centrada en el nodo de la unidad. */
const ANCHO = 28;
const ALTO = 20;
const RUEDA = '#1F2937';

interface Pintura {
  /** Color de la ocupación o de la avería. */
  color: string;
  /** Atributos del cuerpo: relleno, o hueco si va vacía. */
  cuerpo: string;
  /** Color de lo que se dibuja sobre el cuerpo (lunas, casco). */
  detalle: string;
}

const DIBUJOS: Record<TipoUnidad, { medioAncho: number; trazos: (p: Pintura) => string }> = {
  AUTO: {
    medioAncho: 12,
    trazos: ({ cuerpo, detalle }) =>
      `<rect x="-12" y="-7" width="24" height="14" rx="5" fill="#FFFFFF"/>` +
      `<g fill="${RUEDA}"><rect x="-8" y="-7" width="4.5" height="2" rx="1"/><rect x="3.5" y="-7" width="4.5" height="2" rx="1"/>` +
      `<rect x="-8" y="5" width="4.5" height="2" rx="1"/><rect x="3.5" y="5" width="4.5" height="2" rx="1"/></g>` +
      `<rect x="-11" y="-5.8" width="22" height="11.6" rx="4.2" ${cuerpo}/>` +
      // Parabrisas (adelante) y luna trasera.
      `<path d="M2.5 -4L5.8 -3.2Q6.8 0 5.8 3.2L2.5 4Z" fill="${detalle}"/>` +
      `<path d="M-6.8 -3.4L-4.6 -4V4L-6.8 3.4Z" fill="${detalle}"/>`,
  },
  MOTO: {
    medioAncho: 11.5,
    trazos: ({ color, cuerpo }) =>
      `<g stroke="#FFFFFF" stroke-width="3.6" fill="#FFFFFF" stroke-linejoin="round">` +
      `<rect x="-11" y="-2" width="22" height="4" rx="2"/><rect x="-10" y="-5" width="8" height="10" rx="1.5"/><path d="M5 -6V6"/></g>` +
      `<g fill="${RUEDA}"><rect x="6" y="-1.8" width="5.5" height="3.6" rx="1.6"/><rect x="-11.5" y="-1.8" width="4" height="3.6" rx="1.6"/></g>` +
      // Carenado y, atrás, el cajón de reparto, que la distingue de la bicicleta.
      `<path d="M-4 -2.6L4 -3L7 0L4 3L-4 2.6Z" ${cuerpo}/>` +
      `<rect x="-9.5" y="-4.6" width="7.4" height="9.2" rx="1.4" ${cuerpo}/>` +
      `<path d="M5.2 -6V6" stroke="${cuerpo.includes('stroke') ? color : RUEDA}" stroke-width="1.7" stroke-linecap="round"/>`,
  },
  BICICLETA: {
    medioAncho: 11,
    trazos: ({ color, cuerpo, detalle }) =>
      `<g stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" fill="none"><path d="M-11 0H11M5.5 -5.5V5.5"/></g>` +
      `<path d="M-11 0H-4.5M4.5 0H11" stroke="${RUEDA}" stroke-width="1.8" stroke-linecap="round"/>` +
      `<path d="M-6 0H6" stroke="${color}" stroke-width="1.8"/>` +
      `<path d="M5.5 -5.5V5.5" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>` +
      // Ciclista: hombros y casco.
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

/** `hueco`: cuerpo blanco con contorno del color, para la unidad vacía. */
export function iconoVehiculo(tipo: TipoUnidad, color: string, hueco = false): IconoVehiculoMapa {
  const clave = `${tipo}${color}${hueco ? 'hueco' : ''}`;
  const enCache = cache.get(clave);
  if (enCache) return enCache;
  const { medioAncho, trazos } = DIBUJOS[tipo];
  const cuerpo = hueco ? `fill="#FFFFFF" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"` : `fill="${color}"`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}" viewBox="${-ANCHO / 2} ${-ALTO / 2} ${ANCHO} ${ALTO}">` +
    `${trazos({ color, cuerpo, detalle: hueco ? color : '#FFFFFF' })}</svg>`;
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
