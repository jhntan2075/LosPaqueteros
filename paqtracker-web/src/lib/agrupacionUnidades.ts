// Unidades que quedan juntas en pantalla: nunca se encimarían, así que cada una se ve y se puede pulsar.
//  - De 2 a 4: se abren una al costado de otra.
//  - Desde 5: un solo marcador con el número (y el peor estado), que al pulsarlo abre las unidades en abanico.
// La cercanía decide el grupo; el sentido de marcha solo decide cómo se abre.

/** Distancia (px) a la que dos unidades se consideran juntas y se abren una al lado de la otra. */
export const JUNTAS_PX = 14;
/** Ya juntas, se separan solo al alejarse más que esto: así el grupo no se arma y desarma con cada tic. */
export const SEPARADAS_PX = 24;
/** Separación (px) entre los centros de las unidades de un grupo. */
export const PASO_GRUPO_PX = 18;
/** Alto (px) de cada rótulo en la columna de un grupo que se abre en horizontal. */
export const ALTO_ROTULO_GRUPO_PX = 14;
/** Desde cuántas unidades juntas se dibuja un marcador con el número en lugar de cada unidad. */
export const UMBRAL_MARCADOR = 5;
/** Radio mínimo (px) del abanico de un marcador abierto, y separación entre sus unidades sobre el arco. */
export const RADIO_ABANICO_MIN_PX = 34;
export const PASO_ABANICO_PX = 26;
/** Lo que un rótulo del abanico necesita a cada lado de su ícono para no salirse del lienzo. */
export const RESERVA_ROTULO_PX = 44;
/** Margen (px) que se deja al borde del lienzo. */
const MARGEN_LIENZO_PX = 4;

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
  /** En un abanico, el lado del rótulo (1 a la derecha, -1 a la izquierda), siempre pegado a su ícono. */
  lado?: 1 | -1;
}

/** Grupo de al menos `UMBRAL_MARCADOR` unidades: se dibuja como un marcador. */
export interface Marcador {
  /** Código de la primera unidad del grupo. */
  id: string;
  codigos: string[];
  abierto: boolean;
  /** Centro del grupo en pantalla (px). */
  centro: { x: number; y: number };
  /** Abierto: dónde queda cada unidad respecto del centro, para trazar su línea guía. */
  anillo: { codigo: string; dx: number; dy: number }[];
}

export interface Agrupacion {
  lugares: Map<string, LugarEnGrupo>;
  marcadores: Marcador[];
}

export const SIN_AGRUPACION: Agrupacion = { lugares: new Map(), marcadores: [] };

export interface OpcionesAgrupacion {
  /** Marcador que el usuario abrió (su `id`). */
  abierto?: string | null;
  /** Unidad seleccionada: si está en un marcador, ese marcador se muestra abierto para que se vea. */
  seleccionada?: string | null;
  /** Ancho del lienzo (px): el rótulo de cada unidad del abanico va hacia donde hay lugar. */
  anchoLienzo?: number;
}

/** Un grupo avanza en vertical (íconos lado a lado, códigos en columna) si todos sus miembros suben o bajan. */
const esVertical = (sentido: string) => sentido.startsWith('rotate');

/** Reparte las unidades de un marcador abierto sobre un círculo alrededor de su centro, desde arriba. */
function abanico(grupo: UnidadParaAgrupar[], centro: { x: number; y: number }, anchoLienzo: number) {
  const radio = Math.max(RADIO_ABANICO_MIN_PX, (grupo.length * PASO_ABANICO_PX) / (2 * Math.PI));
  return grupo.map((u, i) => {
    const angulo = -Math.PI / 2 + (2 * Math.PI * i) / grupo.length;
    const rx = Math.cos(angulo) * radio;
    const ry = Math.sin(angulo) * radio;
    // Hacia afuera del círculo, salvo que ahí no quepa el rótulo: entonces hacia el lado que tenga lugar.
    const x = centro.x + rx;
    const haciaAfuera: 1 | -1 = rx >= -0.5 ? 1 : -1;
    const lado: 1 | -1 =
      haciaAfuera === 1 && x + RESERVA_ROTULO_PX > anchoLienzo - MARGEN_LIENZO_PX
        ? -1
        : haciaAfuera === -1 && x - RESERVA_ROTULO_PX < MARGEN_LIENZO_PX
          ? 1
          : haciaAfuera;
    return { codigo: u.codigo, rx, ry, dx: x - u.p.x, dy: centro.y + ry - u.p.y, lado };
  });
}

/**
 * Agrupa por cercanía a las unidades que coinciden en pantalla, vayan o no hacia el mismo lado. `previos`
 * recuerda el grupo de cada unidad en el render anterior (código → código del primero del grupo) y se
 * actualiza: con ese recuerdo el grupo se deshace recién cuando se alejan de verdad.
 *
 * Cómo se abre un grupo chico: si todas van en horizontal con el mismo sentido, una bajo otra; si alguna sube
 * o baja, o van en sentidos distintos, lado a lado con sus códigos en columna. Un grupo de `UMBRAL_MARCADOR`
 * o más devuelve un marcador; abierto, además reparte sus unidades en abanico.
 */
export function agruparUnidades(
  unidades: UnidadParaAgrupar[],
  previos: Map<string, string>,
  { abierto = null, seleccionada = null, anchoLienzo = Infinity }: OpcionesAgrupacion = {},
): Agrupacion {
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
  const marcadores: Marcador[] = [];
  for (const grupo of grupos) {
    if (grupo.length < 2) continue;
    for (const { codigo } of grupo) previos.set(codigo, grupo[0].codigo);
    if (grupo.length >= UMBRAL_MARCADOR) {
      const id = grupo[0].codigo;
      const centro = {
        x: grupo.reduce((suma, u) => suma + u.p.x, 0) / grupo.length,
        y: grupo.reduce((suma, u) => suma + u.p.y, 0) / grupo.length,
      };
      const abre = id === abierto || (seleccionada !== null && grupo.some((u) => u.codigo === seleccionada));
      const puestos = abre ? abanico(grupo, centro, anchoLienzo) : [];
      for (const { codigo, dx, dy, lado } of puestos) lugares.set(codigo, { dx, dy, rotuloDx: 0, rotuloDy: 0, lado });
      marcadores.push({
        id,
        codigos: grupo.map((u) => u.codigo),
        abierto: abre,
        centro,
        anillo: puestos.map(({ codigo, rx, ry }) => ({ codigo, dx: rx, dy: ry })),
      });
      continue;
    }
    const mismoSentido = grupo.every((u) => u.sentido === grupo[0].sentido);
    // Una bajo otra solo si es seguro: misma marcha horizontal. Si no, lado a lado.
    const enColumna = mismoSentido && !esVertical(grupo[0].sentido);
    const medio = (grupo.length - 1) / 2;
    grupo.forEach(({ codigo }, i) => {
      const corrimiento = (i - medio) * PASO_GRUPO_PX;
      lugares.set(
        codigo,
        enColumna
          ? { dx: 0, dy: corrimiento, rotuloDx: 0, rotuloDy: 0 }
          : { dx: corrimiento, dy: 0, rotuloDx: medio * PASO_GRUPO_PX - corrimiento, rotuloDy: (i - medio) * ALTO_ROTULO_GRUPO_PX },
      );
    });
  }
  return { lugares, marcadores };
}
