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

/**
 * Grupo de dibujo de una ruta: las del mismo tipo y el mismo color se ven iguales, así que en el mapa se
 * unen en una sola línea. Los regresos al almacén (gris y finos para todos los tipos) forman un solo grupo.
 */
export function grupoDeRuta(unidad: Pick<UnidadOperacion, 'paradas' | 'tipo'>): string {
  const nivel = nivelDeRuta(unidad);
  return nivel === null ? 'RETORNO' : `${unidad.tipo}|${nivel}`;
}

/** Desplazamientos (px) que se prueban en orden para separar rutas que comparten calle. */
const CARRILES = [0, -3.5, 3.5, -7, 7];

/** Tramos de 1 km de una polilínea ortogonal, como claves "x,y|x,y" sin sentido. */
export function tramosUnitarios(puntos: Coordenada[]): Set<string> {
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

/** Sentido en que se recorre un tramo: 1 hacia x/y crecientes, -1 al revés. */
export type Sentido = 1 | -1;

/**
 * Tramos de 1 km de una polilínea ortogonal con el sentido en que se recorren. La clave es la misma que en
 * {@link tramosUnitarios}; si la polilínea pasa dos veces por un tramo, queda el primer sentido.
 */
export function tramosDirigidos(puntos: Coordenada[]): Map<string, Sentido> {
  const tramos = new Map<string, Sentido>();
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
      const creciente = x < nx || y < ny;
      const clave = creciente ? `${x},${y}|${nx},${ny}` : `${nx},${ny}|${x},${y}`;
      if (!tramos.has(clave)) tramos.set(clave, creciente ? 1 : -1);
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
export function carrilesDeRutas(
  rutas: ({ codigo: string; puntos: Coordenada[] } | { codigo: string; tramos: Set<string> | Map<string, Sentido> })[],
): Map<string, number> {
  const ordenadas = [...rutas].sort((a, b) => a.codigo.localeCompare(b.codigo));
  // Por cada tramo, los carriles que ya ocupan las rutas asignadas antes.
  const ocupados = new Map<string, Set<number>>();
  const asignado = new Map<string, number>();
  for (const r of ordenadas) {
    const tramos = 'tramos' in r ? [...r.tramos.keys()] : [...tramosUnitarios(r.puntos)];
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

/**
 * Tramos de 1 km de lo que le falta recorrer a una unidad, con su sentido de avance. Si está a mitad de
 * cuadra, el pedazo desde su posición hasta el siguiente cruce va aparte como `punta`, para no redondearlo.
 */
export function tramosPendientes(pendiente: Coordenada[]): { tramos: Map<string, Sentido>; punta?: [Coordenada, Coordenada] } {
  const p = pendiente[0];
  if (!p || (Number.isInteger(p.x) && Number.isInteger(p.y))) return { tramos: tramosDirigidos(pendiente) };
  const siguiente = pendiente.find((q) => q.x !== p.x || q.y !== p.y);
  if (!siguiente) return { tramos: new Map() };
  const cruce = {
    x: siguiente.x > p.x ? Math.ceil(p.x) : siguiente.x < p.x ? Math.floor(p.x) : p.x,
    y: siguiente.y > p.y ? Math.ceil(p.y) : siguiente.y < p.y ? Math.floor(p.y) : p.y,
  };
  const resto = pendiente.slice(pendiente.indexOf(siguiente));
  return { tramos: tramosDirigidos([cruce, ...resto]), punta: [p, cruce] };
}

/**
 * Une tramos de 1 km en segmentos rectos lo más largos posible. Sirve para dibujar la unión de varias rutas
 * como un solo trazo, sin punteados desfasados donde se superponen. Con sentidos (un `Map`), cada segmento
 * se emite en el sentido de avance para que el punteado animado avance hacia donde va la unidad; sin ellos
 * (un `Set`), todos van de x o y creciente.
 */
export function segmentosDeTramos(tramos: Set<string> | Map<string, Sentido>, cortes: Coordenada[] = []): [Coordenada, Coordenada][] {
  // Clave "fija|sentido" → inicios (x o y menor) de cada tramo de esa fila o columna.
  const horizontales = new Map<string, number[]>();
  const verticales = new Map<string, number[]>();
  const entradas: [string, Sentido][] = tramos instanceof Map ? [...tramos] : [...tramos].map((t) => [t, 1]);
  for (const [t, sentido] of entradas) {
    const [a, b] = t.split('|').map((p) => p.split(',').map(Number));
    if (a[1] === b[1]) {
      const clave = `${a[1]}|${sentido}`;
      horizontales.set(clave, [...(horizontales.get(clave) ?? []), a[0]]);
    } else {
      const clave = `${a[0]}|${sentido}`;
      verticales.set(clave, [...(verticales.get(clave) ?? []), a[1]]);
    }
  }
  const segmentos: [Coordenada, Coordenada][] = [];
  // Cada segmento se corta en los `cortes` que caen dentro (p. ej. donde empieza la ruta de una unidad),
  // así un sub-trazo arranca justo ahí.
  const unir = (lineas: Map<string, number[]>, punto: (fija: number, v: number) => Coordenada, cortesEn: (fija: number) => number[]) => {
    const emitir = (clave: string, desde: number, hasta: number) => {
      const [fija, sentido] = clave.split('|').map(Number);
      const agregar = (u: number, v: number) =>
        segmentos.push(sentido < 0 ? [punto(fija, v), punto(fija, u)] : [punto(fija, u), punto(fija, v)]);
      let inicio = desde;
      for (const c of cortesEn(fija)) {
        if (c > inicio && c < hasta) {
          agregar(inicio, c);
          inicio = c;
        }
      }
      agregar(inicio, hasta);
    };
    for (const [clave, inicios] of lineas) {
      inicios.sort((p, q) => p - q);
      let desde = inicios[0];
      let hasta = desde + 1;
      for (const v of inicios.slice(1)) {
        if (v === hasta) hasta = v + 1;
        else {
          emitir(clave, desde, hasta);
          desde = v;
          hasta = v + 1;
        }
      }
      emitir(clave, desde, hasta);
    }
  };
  const ordenar = (vs: number[]) => [...new Set(vs)].sort((p, q) => p - q);
  unir(horizontales, (y, x) => ({ x, y }), (y) => ordenar(cortes.filter((c) => c.y === y).map((c) => c.x)));
  unir(verticales, (x, y) => ({ x, y }), (x) => ordenar(cortes.filter((c) => c.x === x).map((c) => c.y)));
  return segmentos;
}
