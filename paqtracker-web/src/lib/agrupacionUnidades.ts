// Unidades que quedan juntas en pantalla: se abren una al costado de otra en lugar de encimarse, de modo que
// cada una se vea y se pueda pulsar. La cercanía decide el grupo; el sentido de marcha solo decide cómo se abre.

/** Distancia (px) a la que dos unidades se consideran juntas y se abren una al lado de la otra. */
export const JUNTAS_PX = 14;
/** Ya juntas, se separan solo al alejarse más que esto: así el grupo no se arma y desarma con cada tic. */
export const SEPARADAS_PX = 24;
/** Separación (px) entre los centros de las unidades de un grupo. */
export const PASO_GRUPO_PX = 18;
/** Alto (px) de cada rótulo en la columna de un grupo que se abre en horizontal. */
export const ALTO_ROTULO_GRUPO_PX = 14;

/** Una unidad tal como la ve el agrupamiento: su código, su punto en pantalla y su sentido de marcha. */
export interface UnidadParaAgrupar {
  codigo: string;
  /** Punto en pantalla (px). */
  p: { x: number; y: number };
  /** Transform del ícono según su sentido ('' hacia el este); es solo una clave: iguales = mismo sentido. */
  sentido: string;
}

/** Lugar de una unidad dentro de su grupo: corrimiento del ícono y de su rótulo, en px. */
export interface LugarEnGrupo {
  dx: number;
  dy: number;
  rotuloDx: number;
  rotuloDy: number;
}

/** Un grupo avanza en vertical (íconos lado a lado, códigos en columna) si todos sus miembros suben o bajan. */
const esVertical = (sentido: string) => sentido.startsWith('rotate');

/**
 * Agrupa por cercanía a las unidades que coinciden en pantalla, vayan o no hacia el mismo lado: dos unidades
 * que salen juntas de un almacén en direcciones distintas también se encimarían. `previos` recuerda el grupo
 * de cada unidad en el render anterior (código → código del primero del grupo) y se actualiza: con ese
 * recuerdo el grupo se deshace recién cuando se alejan de verdad.
 *
 * Cómo se abre el grupo: si todas van en horizontal con el mismo sentido, una bajo otra; si alguna sube o baja,
 * o van en sentidos distintos, lado a lado con sus códigos en columna.
 */
export function agruparUnidades(unidades: UnidadParaAgrupar[], previos: Map<string, string>): Map<string, LugarEnGrupo> {
  const items = [...unidades].sort((a, b) => a.codigo.localeCompare(b.codigo));
  const grupos: UnidadParaAgrupar[][] = [];
  for (const item of items) {
    const anterior = previos.get(item.codigo);
    const cabe = (grupo: UnidadParaAgrupar[]) => {
      const primero = grupo[0];
      const umbral = anterior === primero.codigo ? SEPARADAS_PX : JUNTAS_PX;
      return Math.hypot(primero.p.x - item.p.x, primero.p.y - item.p.y) < umbral;
    };
    const grupo = grupos.find((g) => g[0].codigo === anterior && cabe(g)) ?? grupos.find(cabe);
    if (grupo) grupo.push(item);
    else grupos.push([item]);
  }
  previos.clear();
  const lugares = new Map<string, LugarEnGrupo>();
  for (const grupo of grupos) {
    if (grupo.length < 2) continue;
    const mismoSentido = grupo.every((u) => u.sentido === grupo[0].sentido);
    // Una bajo otra solo si es seguro: misma marcha horizontal. Si no, lado a lado.
    const enColumna = mismoSentido && !esVertical(grupo[0].sentido);
    const medio = (grupo.length - 1) / 2;
    grupo.forEach(({ codigo }, i) => {
      previos.set(codigo, grupo[0].codigo);
      const corrimiento = (i - medio) * PASO_GRUPO_PX;
      lugares.set(
        codigo,
        enColumna
          ? { dx: 0, dy: corrimiento, rotuloDx: 0, rotuloDy: 0 }
          : { dx: corrimiento, dy: 0, rotuloDx: medio * PASO_GRUPO_PX - corrimiento, rotuloDy: (i - medio) * ALTO_ROTULO_GRUPO_PX },
      );
    });
  }
  return lugares;
}
