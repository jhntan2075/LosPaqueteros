// Colocación de los rótulos del mapa (C22, C28): cada cifra elige, entre sus posiciones posibles, la primera
// que no se encima con nada. Si ninguna queda libre se usa la menos encimada: un rótulo nunca se oculta.

/** Rectángulo en px del lienzo. */
export interface Caja {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Rotulo<T> {
  id: string;
  /** Posiciones posibles, de la preferida a la menos deseable. */
  candidatos: { valor: T; caja: Caja }[];
}

/** Algo que un rótulo no debe tapar; `de` es el objeto al que pertenece (su propio rótulo lo ignora). */
export type Estorbo = Caja & { de?: string };

/** Salirse del marco recorta el texto: pesa más que encimarse. */
const PESO_FUERA = 100;

const area = (c: Caja) => Math.max(0, c.x1 - c.x0) * Math.max(0, c.y1 - c.y0);
const cruce = (a: Caja, b: Caja) =>
  area({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });

/** Elige en orden la posición de cada rótulo; los ya colocados estorban a los siguientes. */
export function colocarRotulos<T>(rotulos: Rotulo<T>[], estorbos: Estorbo[], marco?: Caja): Map<string, T> {
  const ocupado: Estorbo[] = [...estorbos];
  const elegidos = new Map<string, T>();
  for (const { id, candidatos } of rotulos) {
    let mejor = candidatos[0];
    let menor = Infinity;
    for (const candidato of candidatos) {
      const fuera = marco ? area(candidato.caja) - cruce(candidato.caja, marco) : 0;
      const costo = ocupado.reduce((suma, e) => (e.de === id ? suma : suma + cruce(candidato.caja, e)), fuera * PESO_FUERA);
      if (costo < menor) {
        mejor = candidato;
        menor = costo;
      }
      if (costo === 0) break;
    }
    elegidos.set(id, mejor.valor);
    ocupado.push(mejor.caja);
  }
  return elegidos;
}
