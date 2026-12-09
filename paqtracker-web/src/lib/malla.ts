import { MALLA_ALTO_KM, MALLA_ANCHO_KM } from '../config/dominio';
import type { Coordenada } from '../types/domain';

// Proyección de la malla de la ciudad (km) a la pantalla (px), al estilo de un visor de mapas:
// la extensión completa se encuadra en el contenedor sin deformarse, no se puede alejar más allá
// de esa vista y el desplazamiento nunca deja ver espacio vacío fuera de la malla.

/** Vista de la malla: escala en px por km y posición en pantalla del nodo (0,0). */
export interface Vista {
  escala: number;
  x: number;
  y: number;
}

export interface Lienzo {
  ancho: number;
  alto: number;
  margen: number; // px reservados alrededor de la malla (rótulos de ejes, bordes)
  /** px reservados arriba, si los controles flotantes del mapa necesitan más que `margen`. */
  margenSuperior?: number;
  /** px reservados a la derecha, si un panel lateral está abierto. */
  margenDerecho?: number;
  /** px reservados abajo, si los controles del mapa ocupan una franja (celular). */
  margenInferior?: number;
  /** px reservados a la izquierda, si los controles del mapa ocupan un carril. */
  margenIzquierdo?: number;
  /**
   * 'contener' (por defecto): la escala mínima muestra la malla completa, con franjas libres si sobra espacio.
   * 'cubrir': la escala mínima llena todo el lienzo; la malla sobresale en un eje y se recorre arrastrando.
   */
  ajuste?: 'contener' | 'cubrir';
  /**
   * true: no se aleja más que la vista completa y la malla siempre cubre el área útil; con zoom se puede arrastrar
   * HOLGURA_ARRASTRE_PX más allá, para sacar un objeto de debajo de un control. Sin valor, desplazamiento libre.
   */
  acotada?: boolean;
}

/** Acercamiento máximo, en px por km. */
export const ESCALA_MAXIMA = 80;
/** Arrastre extra, en px, por cada lado de una malla acotada con zoom. */
export const HOLGURA_ARRASTRE_PX = 72;

const superior = (lienzo: Lienzo) => lienzo.margenSuperior ?? lienzo.margen;
const derecho = (lienzo: Lienzo) => lienzo.margenDerecho ?? lienzo.margen;
const inferior = (lienzo: Lienzo) => lienzo.margenInferior ?? lienzo.margen;
const izquierdo = (lienzo: Lienzo) => lienzo.margenIzquierdo ?? lienzo.margen;

/** Escala mínima permitida para encuadrar la malla completa (70 × 50 km) dentro del área visible. */
export const escalaDeEncuadre = (lienzo: Lienzo) => {
  const d = derecho(lienzo);
  const porAncho = Math.max(10, lienzo.ancho - izquierdo(lienzo) - d) / MALLA_ANCHO_KM;
  const porAlto = Math.max(10, lienzo.alto - superior(lienzo) - inferior(lienzo)) / MALLA_ALTO_KM;
  return Math.max(0.01, lienzo.ajuste === 'cubrir' ? Math.max(porAncho, porAlto) : Math.min(porAncho, porAlto));
};

/** Escala mínima permitida para zoom out: permite alejarse hasta un 40% más para una vista panorámica amplia del plano extendido. */
export const escalaMinimaPermitida = (lienzo: Lienzo) => {
  return Math.max(0.01, escalaDeEncuadre(lienzo) * (lienzo.acotada ? 1 : 0.6));
};

const limitarEje = (inicio: number, extension: number, disponible: number, margenInicio: number, margenFin: number) => {
  // Permite desplazar libremente el plano manteniendo visible al menos un margen del territorio operativo
  const minInicio = margenInicio + 60 - extension;
  const maxInicio = disponible - margenFin - 60;
  return Math.min(maxInicio, Math.max(minInicio, inicio));
};

/** Si la malla cabe en el área útil queda centrada; si es más grande, solo se mueve cubriéndola (con la holgura). */
const limitarEjeAcotado = (inicio: number, extension: number, disponible: number, margenInicio: number, margenFin: number) => {
  const util = disponible - margenInicio - margenFin;
  // La tolerancia evita que un redondeo de la escala de encuadre cuente como zoom.
  if (extension <= util + 0.5) return margenInicio + (util - extension) / 2;
  const minimo = disponible - margenFin - extension - HOLGURA_ARRASTRE_PX;
  return Math.min(margenInicio + HOLGURA_ARRASTRE_PX, Math.max(minimo, inicio));
};

/** Escala dentro del mínimo y el máximo permitidos. */
const limitarEscala = (escala: number, lienzo: Lienzo) => {
  const minima = escalaMinimaPermitida(lienzo);
  return Math.min(Math.max(escala, minima), Math.max(minima, ESCALA_MAXIMA));
};

/** Ajusta una vista para que respete la escala mínima, máxima y los bordes de la malla. */
export function limitarVista(vista: Vista, lienzo: Lienzo): Vista {
  const escala = limitarEscala(vista.escala, lienzo);
  const limitar = lienzo.acotada ? limitarEjeAcotado : limitarEje;
  return {
    escala,
    x: limitar(vista.x, MALLA_ANCHO_KM * escala, lienzo.ancho, izquierdo(lienzo), derecho(lienzo)),
    y: limitar(vista.y, MALLA_ALTO_KM * escala, lienzo.alto, superior(lienzo), inferior(lienzo)),
  };
}

/** Vista inicial que encuadra la malla completa (70 × 50 km) de forma centrada y sin recortes. */
export const vistaCompleta = (lienzo: Lienzo): Vista => {
  const d = derecho(lienzo);
  const escala = escalaDeEncuadre(lienzo);
  const anchoUtil = lienzo.ancho - izquierdo(lienzo) - d;
  const altoUtil = lienzo.alto - superior(lienzo) - inferior(lienzo);
  return limitarVista(
    {
      escala,
      x: izquierdo(lienzo) + (anchoUtil - MALLA_ANCHO_KM * escala) / 2,
      y: superior(lienzo) + (altoUtil - MALLA_ALTO_KM * escala) / 2,
    },
    lienzo,
  );
};

/**
 * Vista que encuadra un conjunto de nodos (como "fit bounds" en un visor de mapas). La extensión
 * mínima evita acercarse demasiado cuando los puntos están juntos; nunca muestra espacio fuera de la malla.
 */
export function vistaDeLimites(puntos: Coordenada[], lienzo: Lienzo, extensionMinimaKm = 16): Vista {
  const d = derecho(lienzo);
  const anchoUtil = lienzo.ancho - izquierdo(lienzo) - d;
  const altoUtil = lienzo.alto - superior(lienzo) - inferior(lienzo);
  const xs = puntos.map((p) => p.x);
  const ys = puntos.map((p) => p.y);
  const anchoKm = Math.max(Math.max(...xs) - Math.min(...xs), extensionMinimaKm);
  const altoKm = Math.max(Math.max(...ys) - Math.min(...ys), extensionMinimaKm * (MALLA_ALTO_KM / MALLA_ANCHO_KM));
  const escala = Math.min(anchoUtil / anchoKm, altoUtil / altoKm);
  const centroX = (Math.max(...xs) + Math.min(...xs)) / 2;
  const centroY = (Math.max(...ys) + Math.min(...ys)) / 2;
  return limitarVista(
    {
      escala,
      x: izquierdo(lienzo) + anchoUtil / 2 - centroX * escala,
      y: superior(lienzo) + altoUtil / 2 - filaEnPantalla(centroY) * escala,
    },
    lienzo,
  );
}

/**
 * Cambia la escala manteniendo fijo el punto de pantalla (px, py), como la rueda del mouse en un mapa. El
 * desplazamiento se calcula con la escala que de verdad queda (tras el tope y el mínimo): si se calculara con la
 * pedida, al llegar al límite la vista saltaría lejos del cursor.
 */
export function acercarEn(vista: Vista, factor: number, px: number, py: number, lienzo: Lienzo): Vista {
  const escala = limitarEscala(vista.escala * factor, lienzo);
  const razon = escala / vista.escala;
  return limitarVista({ escala, x: px - (px - vista.x) * razon, y: py - (py - vista.y) * razon }, lienzo);
}

/**
 * Fila de pantalla (km desde el borde superior) de una coordenada y de la malla. El origen (0,0) de la ciudad
 * está en el extremo inferior izquierdo y la y crece hacia el norte; en pantalla crece hacia abajo. La vista
 * guarda en `y` el borde superior de la malla, así zoom, arrastre y límites no dependen del sentido del eje.
 */
export const filaEnPantalla = (y: number) => MALLA_ALTO_KM - y;

export const proyectar = (vista: Vista, { x, y }: Coordenada) => ({
  x: vista.x + x * vista.escala,
  y: vista.y + filaEnPantalla(y) * vista.escala,
});

/** Esquina superior izquierda de la malla en pantalla: el nodo (0, MALLA_ALTO_KM). */
export const esquinaSuperiorIzquierda = (vista: Vista) => ({ x: vista.x, y: vista.y });

/** Nodo de la malla más cercano a un punto de pantalla, o null si cae fuera de la malla. */
export function nodoEn(vista: Vista, px: number, py: number): Coordenada | null {
  const x = Math.round((px - vista.x) / vista.escala);
  const y = filaEnPantalla(Math.round((py - vista.y) / vista.escala));
  return x >= 0 && x <= MALLA_ANCHO_KM && y >= 0 && y <= MALLA_ALTO_KM ? { x, y } : null;
}

/** Paso de la cuadrícula en km según la escala, para que las líneas no se amontonen. */
export const pasoCuadricula = (escala: number) => (escala >= 8 ? 1 : escala >= 2.5 ? 5 : 10);

/** Recorrido ortogonal entre dos nodos: primero en x, luego en y (calles de la malla). */
export const tramoOrtogonal = (desde: Coordenada, hasta: Coordenada): Coordenada[] => [desde, { x: hasta.x, y: desde.y }, hasta];

/** Punto a una fracción [0, 1] de la longitud de un recorrido ortogonal. */
/** Longitud en km de una polilínea de la malla (Manhattan: cada segmento suma |dx| + |dy|). */
export function longitudRecorrido(puntos: Coordenada[]): number {
  let total = 0;
  for (let i = 1; i < puntos.length; i++) {
    total += Math.abs(puntos[i].x - puntos[i - 1].x) + Math.abs(puntos[i].y - puntos[i - 1].y);
  }
  return total;
}

export function puntoEnRecorrido(puntos: Coordenada[], fraccion: number): { punto: Coordenada; tramo: number } {
  const largos = puntos.slice(1).map((p, i) => Math.abs(p.x - puntos[i].x) + Math.abs(p.y - puntos[i].y));
  let restante = largos.reduce((a, b) => a + b, 0) * Math.min(1, Math.max(0, fraccion));
  for (let i = 0; i < largos.length; i++) {
    if (restante <= largos[i] || i === largos.length - 1) {
      const t = largos[i] === 0 ? 0 : restante / largos[i];
      const a = puntos[i];
      const b = puntos[i + 1];
      return { punto: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, tramo: i };
    }
    restante -= largos[i];
  }
  return { punto: puntos[0], tramo: 0 };
}

/** "d" de un trazado SVG que une nodos de la malla, en px de pantalla. */
export const trazado = (vista: Vista, puntos: Coordenada[]) =>
  puntos
    .map((punto, i) => {
      const { x, y } = proyectar(vista, punto);
      return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
    })
    .join(' ');

/** Tope del crecimiento de los marcadores (unidades) al acercar. */
export const ESCALA_MARCADOR_MAXIMA = 1.6;
/** Zoom (veces la vista completa) al que los marcadores llegan a su tope. */
const ZOOM_TOPE_MARCADOR = 4;

/**
 * Cuánto crecen los marcadores al acercar, para que no se vean diminutos sobre calles que se agrandan: 1 en la
 * vista completa (o más lejos), sube suave (logarítmico) y se detiene en ESCALA_MARCADOR_MAXIMA a 4× de zoom.
 */
export const escalaMarcador = (escala: number, escalaBase: number) => {
  const zoom = escala / escalaBase;
  if (!(zoom > 1)) return 1;
  return 1 + (ESCALA_MARCADOR_MAXIMA - 1) * Math.min(1, Math.log(zoom) / Math.log(ZOOM_TOPE_MARCADOR));
};
