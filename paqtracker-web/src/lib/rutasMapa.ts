import type { TipoUnidad } from '../config/dominio';
import type { Coordenada } from '../types/domain';
import type { UnidadOperacion } from '../types/operacion';
import type { NivelHolgura } from '../types/pedidos';
import { COLOR_SEMAFORO } from './semaforo';

// Trazo de la ruta pendiente de cada unidad (revisión con el profesor): el color dice la holgura de la parada
// más ajustada que le queda y el grosor, el tipo de vehículo. Así las rutas se distinguen sin hacer clic, aun
// cuando varias unidades llevan el mismo pedido o comparten calle.

/** Grosor (px) del tramo pendiente según el tipo: auto grueso, moto medio, bicicleta fino (C31: 2–4 px). */
export const GROSOR_RUTA: Record<TipoUnidad, number> = { AUTO: 3.5, MOTO: 2.75, BICICLETA: 2 };

/** Gris del regreso al almacén: la unidad ya no lleva entregas. */
export const COLOR_RUTA_RETORNO = '#5B6B84';
export const PUNTEADO_RUTA = '8 5';
export const PUNTEADO_RETORNO = '6 4';

const GRAVEDAD: Record<NivelHolgura, number> = { CERRADO: 0, VERDE: 1, AMBAR: 2, ROJO: 3 };

/** Nivel de holgura más ajustado entre las paradas que le quedan; null si solo regresa al almacén. */
export function nivelDeRuta(unidad: Pick<UnidadOperacion, 'paradas'>): Exclude<NivelHolgura, 'CERRADO'> | null {
  let peor: NivelHolgura = 'CERRADO';
  for (const p of unidad.paradas) if (GRAVEDAD[p.nivel] > GRAVEDAD[peor]) peor = p.nivel;
  return peor === 'CERRADO' ? null : peor;
}

/** Color, grosor y punteado del tramo pendiente de una unidad. */
export function trazoDeRuta(unidad: Pick<UnidadOperacion, 'paradas' | 'tipo'>) {
  const nivel = nivelDeRuta(unidad);
  return nivel === null
    ? { nivel, color: COLOR_RUTA_RETORNO, grosor: 2, punteado: PUNTEADO_RETORNO }
    : { nivel, color: COLOR_SEMAFORO[nivel], grosor: GROSOR_RUTA[unidad.tipo], punteado: PUNTEADO_RUTA };
}

/** Desplazamientos (px) que se prueban en orden para separar rutas que comparten calle. */
const CARRILES = [0, -3.5, 3.5, -7, 7];

/** Tramos de 1 km de una polilínea ortogonal, como claves "x,y|x,y" sin sentido. */
function tramosUnitarios(puntos: Coordenada[]): Set<string> {
  const tramos = new Set<string>();
  for (let i = 0; i < puntos.length - 1; i++) {
    const a = puntos[i];
    const b = puntos[i + 1];
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    let x = Math.round(a.x);
    let y = Math.round(a.y);
    const pasos = Math.round(Math.abs(b.x - a.x) + Math.abs(b.y - a.y));
    for (let k = 0; k < pasos; k++) {
      const nx = x + dx;
      const ny = y + dy;
      tramos.add(x < nx || y < ny ? `${x},${y}|${nx},${ny}` : `${nx},${ny}|${x},${y}`);
      x = nx;
      y = ny;
    }
  }
  return tramos;
}

/**
 * Desplazamiento (px) de cada ruta para que dos unidades que comparten un tramo no queden una encima de
 * otra: cada unidad toma el primer carril que no use ninguna con la que comparte calle. Las que no
 * comparten nada quedan en 0. Se aplica como translate(d, d): las horizontales bajan y las verticales se
 * corren a la derecha en la misma medida.
 */
export function carrilesDeRutas(rutas: { codigo: string; puntos: Coordenada[] }[]): Map<string, number> {
  const ordenadas = [...rutas].sort((a, b) => a.codigo.localeCompare(b.codigo));
  // Por cada tramo, los carriles que ya ocupan las unidades asignadas antes.
  const ocupados = new Map<string, Set<number>>();
  const asignado = new Map<string, number>();
  for (const r of ordenadas) {
    const tramos = tramosUnitarios(r.puntos);
    const usados = new Set<number>();
    for (const t of tramos) ocupados.get(t)?.forEach((c) => usados.add(c));
    const carril = CARRILES.find((c) => !usados.has(c)) ?? 0;
    asignado.set(r.codigo, carril);
    for (const t of tramos) {
      const enTramo = ocupados.get(t) ?? new Set<number>();
      enTramo.add(carril);
      ocupados.set(t, enTramo);
    }
  }
  return asignado;
}
