import type { DestinoMapa } from '../components/map/GridMap';
import { ALMACENES, UNIDADES } from '../config/dominio';
import { SITUACION_UNIDAD } from '../config/glosario';
import type { Coordenada } from '../types/domain';
import type { UnidadOperacion } from '../types/operacion';
import { capitalizar, minutosDeHolgura, textoMargen } from './formato';

/** Algo que el buscador del mapa puede encontrar y centrar: un pedido, una unidad o un almacén. */
export interface OpcionBusqueda {
  tipo: 'pedido' | 'vehiculo' | 'almacen';
  /** Identificador con el que se selecciona: "#1001", "A-01" o el id del almacén ("CENTRAL"). */
  codigo: string;
  /** Lo que se lee primero en la sugerencia: el código, o el nombre del almacén. */
  etiqueta: string;
  detalle: string;
  /** Dónde se centra el mapa al elegirla. */
  punto: Coordenada;
}

/** Una opción por pedido distinto (un pedido fraccionado trae varios destinos), por unidad y por almacén. */
export function opcionesBusqueda(destinos: DestinoMapa[], unidades: UnidadOperacion[]): OpcionBusqueda[] {
  const pedidos = new Map<string, OpcionBusqueda>();
  for (const d of destinos) {
    if (pedidos.has(d.pedido)) continue;
    pedidos.set(d.pedido, {
      tipo: 'pedido',
      codigo: d.pedido,
      etiqueta: d.pedido,
      detalle: `Pedido · ${tiempoRestanteCorto(d.holgura)} · ${d.unidad}`,
      punto: d.destino,
    });
  }
  return [
    ...pedidos.values(),
    ...unidades.map<OpcionBusqueda>((u) => ({
      tipo: 'vehiculo',
      codigo: u.codigo,
      etiqueta: u.codigo,
      detalle: `${capitalizar(UNIDADES[u.tipo].nombre)} · ${SITUACION_UNIDAD[u.situacion]} · ${u.carga}/${u.capacidad}`,
      punto: u.posicion,
    })),
    ...ALMACENES.map<OpcionBusqueda>((a) => ({
      tipo: 'almacen',
      codigo: a.id,
      etiqueta: a.nombre,
      detalle: 'Almacén',
      punto: a.ubicacion,
    })),
  ];
}

/** Minúsculas y sin tildes: "Árbol" y "arbol" se comparan igual. */
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Textos por los que se encuentra una opción: su código, su etiqueta y, en un almacén, su nombre corto. */
const textosDe = (o: OpcionBusqueda) => {
  const textos = [o.codigo, o.etiqueta];
  if (o.tipo === 'almacen') {
    const corto = ALMACENES.find((a) => a.id === o.codigo)?.nombreCorto;
    if (corto) textos.push(corto);
  }
  return textos.map(normalizar);
};

/**
 * Sugerencias para lo que se escribe: las que contienen el término, con las que empiezan con él primero.
 * Un término vacío no sugiere nada.
 */
export function filtrarOpciones(opciones: OpcionBusqueda[], termino: string, limite = 8): OpcionBusqueda[] {
  const buscado = normalizar(termino);
  if (!buscado) return [];
  const coincidencias = opciones
    .map((opcion) => ({ opcion, textos: textosDe(opcion) }))
    .filter(({ textos }) => textos.some((t) => t.includes(buscado)));
  const empiezan = coincidencias.filter(({ textos }) => textos.some((t) => t.startsWith(buscado)));
  const resto = coincidencias.filter((c) => !empiezan.includes(c));
  return [...empiezan, ...resto].slice(0, limite).map((c) => c.opcion);
}

/**
 * La opción que el término nombra tal cual: un pedido (con o sin "#"), una unidad por su código, o un
 * almacén por su id, su nombre o su nombre corto. Es lo que busca Enter sin sugerencia activa.
 */
export function coincidenciaExacta(opciones: OpcionBusqueda[], termino: string): OpcionBusqueda | undefined {
  const codigo = termino.trim().toUpperCase().replace(/^#?(\d+)$/, '#$1');
  const nombre = termino.trim().toLowerCase();
  return (
    opciones.find((o) => o.tipo === 'pedido' && o.codigo === codigo) ??
    opciones.find((o) => o.tipo === 'vehiculo' && o.codigo === codigo) ??
    opciones.find((o) => {
      if (o.tipo !== 'almacen') return false;
      const almacen = ALMACENES.find((a) => a.id === o.codigo);
      return !!almacen && [almacen.id, almacen.nombre, almacen.nombreCorto].some((n) => n.toLowerCase() === nombre);
    })
  );
}

/**
 * "llega 2 h 25 min antes" / "llega 36 min tarde", para el detalle corto del buscador. Los destinos del mapa
 * son paradas de una unidad: su holgura es el margen con el que llega, no lo que falta para la hora límite.
 */
function tiempoRestanteCorto(holgura: string) {
  const minutos = minutosDeHolgura(holgura);
  if (minutos === null) return `margen ${holgura}`;
  return `llega ${textoMargen(minutos)}`;
}
