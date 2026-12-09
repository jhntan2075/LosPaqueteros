import { ALMACENES, UNIDADES, type TipoUnidad } from '../config/dominio';
import { distanciaManhattan } from './factibilidad';
import { capitalizar, formatearMomento, fraseTiempoRestante, textoMargen } from './formato';
import { nivelDeOcupacion, nivelDeStock, type NivelCarga } from './semaforo';
import type { AlmacenOperacion, DatosOperacion, PedidoOperacion, RescateUnidad, UnidadOperacion } from '../types/operacion';

// Derivados puros del estado de operación (antes vivían en los datos de ejemplo).

/** Distancia (km) por debajo de la cual una posición se considera sobre el nodo de un almacén. */
const TOLERANCIA_NODO_KM = 0.01;

/** Almacén sobre cuyo nodo está la posición, si lo hay. */
export const almacenEn = (posicion: { x: number; y: number }) =>
  ALMACENES.find(
    (a) => Math.abs(a.ubicacion.x - posicion.x) < TOLERANCIA_NODO_KM && Math.abs(a.ubicacion.y - posicion.y) < TOLERANCIA_NODO_KM,
  );

/** Estados de una unidad detenida que, sobre el nodo de un almacén, la dejan dentro de él. */
const DETENIDA_EN_ALMACEN: ReadonlySet<UnidadOperacion['estado']> = new Set(['EN_REFRIGERIO', 'EN_MANTENIMIENTO']);

/**
 * Unidad fuera del almacén (en ruta, averiada, o en refrigerio o mantenimiento lejos de un almacén): se dibuja
 * en el mapa y puede llevar carga. En refrigerio o mantenimiento sobre el nodo de un almacén cuenta como dentro,
 * igual que las disponibles: si no, en las horas de refrigerio decenas de unidades se apilan sobre el central.
 */
export const fueraDelAlmacen = (u: Pick<UnidadOperacion, 'estado' | 'posicion'>) => {
  if (u.estado === 'DISPONIBLE' || u.estado === 'FUERA_DE_TURNO') return false;
  return !(DETENIDA_EN_ALMACEN.has(u.estado) && almacenEn(u.posicion) !== undefined);
};

/** Pedidos que se nombran al explicar un rescate; el resto se resume como "+N". */
const MAX_PEDIDOS_RESCATE = 3;

/** Qué hace la unidad que rescata, en palabras del operador: "Va a recoger la carga de B-03". */
export function textoRescate(rescate: RescateUnidad): string {
  const de = rescate.unidadAveriada ?? 'una unidad averiada';
  return rescate.recibiendo ? `Recibiendo la carga de ${de}` : `Va a recoger la carga de ${de}`;
}

/** Por qué se desvía: "B-03 tiene una avería tipo 3 · así se entregan #1023, #1024". */
export function motivoRescate(rescate: RescateUnidad): string {
  const quien = rescate.unidadAveriada ?? 'La unidad';
  const averia = rescate.tipoAveria ? `${quien} tiene una avería tipo ${rescate.tipoAveria}` : `${quien} está averiada`;
  if (rescate.pedidos.length === 0) return `${averia} · así sus pedidos se entregan a tiempo`;
  const resto = rescate.pedidos.length - MAX_PEDIDOS_RESCATE;
  return `${averia} · así se ${rescate.pedidos.length === 1 ? 'entrega' : 'entregan'} ${rescate.pedidos.slice(0, MAX_PEDIDOS_RESCATE).join(', ')}${resto > 0 ? ` +${resto}` : ''}`;
}

const listaPedidos = (pedidos: string[]) => {
  const unicos = [...new Set(pedidos)];
  const resto = unicos.length - MAX_PEDIDOS_RESCATE;
  return `${unicos.slice(0, MAX_PEDIDOS_RESCATE).join(', ')}${resto > 0 ? ` +${resto}` : ''}`;
};

/**
 * Qué pasa con los pedidos de una averiada, en palabras del operador: los recoge otra unidad (trasbordo), salen
 * en una de respaldo, o (tipo 1 con carga) la misma unidad espera la reparación y los entrega ella. null si no
 * está averiada o no lleva pedidos de los que avisar.
 */
export function destinoCargaAveriada(u: UnidadOperacion, reloj: Date): string | null {
  if (u.estado !== 'AVERIADA') return null;
  if (u.rescatadaPor) return `Su carga la recoge ${u.rescatadaPor.join(', ')} para cumplir los pedidos`;
  if (u.respaldadaPor) return `Sus pedidos salieron en ${u.respaldadaPor.join(', ')} desde el almacén`;
  if (u.averia?.tipo === 1 && u.paradas.length > 0) {
    const pedidos = listaPedidos(u.paradas.map((p) => p.pedido));
    return `Espera la reparación (vuelve ${formatearMomento(u.averia.vuelve, reloj)}) y luego entrega ella misma ${pedidos}`;
  }
  return null;
}

/** Rótulo corto junto a la unidad que rescata: "rescata B-03" o "recibe de B-03". */
export const rotuloRescate = (rescate: RescateUnidad) =>
  `${rescate.recibiendo ? 'recibe de' : 'rescata'} ${rescate.unidadAveriada ?? 'averiada'}`;

/** Nombre de una unidad para las listas y los detalles: "Moto M01". */
export const nombreUnidad = (u: Pick<UnidadOperacion, 'tipo' | 'codigo'>) => `${capitalizar(UNIDADES[u.tipo].nombre)} ${u.codigo}`;

export const unidadPorCodigo = (datos: DatosOperacion, codigo: string): UnidadOperacion | undefined =>
  datos.flota.find((u) => u.codigo === codigo);

/** Pedidos activos con holgura en rojo o ámbar, de menor a mayor holgura. */
export const pedidosEnRiesgo = (datos: DatosOperacion): PedidoOperacion[] =>
  Object.values(datos.pedidos)
    .filter((p) => p.nivel === 'ROJO' || p.nivel === 'AMBAR')
    .sort((a, b) => a.holguraMinutos - b.holguraMinutos);

/**
 * Detalle corto de la holgura en las listas: "llega 04/03 09:55 · 16 min antes" si tiene llegada estimada
 * (la holgura es el margen al llegar) o "quedan 40 min" / "venció hace 5 min" si aún no la tiene.
 */
export const detalleHolgura = (p: PedidoOperacion): string =>
  p.margenAlLlegar
    ? `llega ${p.eta} · ${textoMargen(p.holguraMinutos)}`
    : fraseTiempoRestante(p.holguraMinutos).replace(' para la hora límite', '').replace(/^./, (c) => c.toLowerCase());

/** Distancia de Manhattan desde el almacén de la unidad asignada; null si el pedido aún no tiene unidad. */
export function distanciaDesdeOrigen(datos: DatosOperacion, pedido: PedidoOperacion): number | null {
  const unidad = unidadPorCodigo(datos, pedido.unidad);
  if (!unidad) return null;
  const origen = ALMACENES.find((a) => a.id === unidad.origen);
  return origen ? distanciaManhattan(origen.ubicacion, pedido.destino) : null;
}

/** Ocupación de un conjunto: cantidad sobre capacidad, con su semáforo; null si no hay capacidad. */
export interface OcupacionGlobal {
  cantidad: number;
  capacidad: number;
  fraccion: number | null;
  nivel: NivelCarga | null;
}

const ocupacion = (cantidad: number, capacidad: number, nivelDe: (c: number, cap: number) => NivelCarga): OcupacionGlobal => ({
  cantidad,
  capacidad,
  fraccion: capacidad === 0 ? null : cantidad / capacidad,
  nivel: capacidad === 0 ? null : nivelDe(cantidad, capacidad),
});

/** Flota en conjunto (G01): paquetes a bordo sobre la capacidad de las unidades fuera del almacén. */
export function ocupacionFlota(flota: Pick<UnidadOperacion, 'estado' | 'posicion' | 'carga' | 'capacidad'>[]): OcupacionGlobal {
  const fuera = flota.filter(fueraDelAlmacen);
  return ocupacion(
    fuera.reduce((s, u) => s + u.carga, 0),
    fuera.reduce((s, u) => s + u.capacidad, 0),
    nivelDeOcupacion,
  );
}

/** Almacenes en conjunto (G03): stock total de los intermedios sobre su capacidad total; el central no tiene tope. */
export function ocupacionAlmacenes(almacenes: AlmacenOperacion[]): OcupacionGlobal {
  const conTope = almacenes.filter((a) => a.stock !== null && a.capacidad);
  return ocupacion(
    conTope.reduce((s, a) => s + (a.stock as number), 0),
    conTope.reduce((s, a) => s + (a.capacidad as number), 0),
    nivelDeStock,
  );
}

/**
 * El almacén intermedio en peor estado, cuando está peor que el conjunto: el total puede verse en ámbar
 * mientras uno ya está casi vacío. null si ninguno desentona.
 */
export function peorAlmacen(almacenes: AlmacenOperacion[]): { id: AlmacenOperacion['id']; porcentaje: number; nivel: NivelCarga } | null {
  const global = ocupacionAlmacenes(almacenes).nivel;
  const conTope = almacenes.filter((a) => a.stock !== null && a.capacidad);
  if (!global || conTope.length === 0) return null;
  const fraccion = (a: AlmacenOperacion) => (a.stock as number) / (a.capacidad as number);
  const peor = conTope.reduce((p, a) => (fraccion(a) < fraccion(p) ? a : p));
  const nivel = nivelDeStock(peor.stock as number, peor.capacidad as number);
  const gravedad: Record<NivelCarga, number> = { VERDE: 0, AMBAR: 1, ROJO: 2, VACIO: 3 };
  return gravedad[nivel] > gravedad[global] ? { id: peor.id, porcentaje: Math.round(fraccion(peor) * 100), nivel } : null;
}

export function estadoFlota(datos: DatosOperacion) {
  const { flota } = datos;
  const porEstado = (estado: UnidadOperacion['estado']) => flota.filter((u) => u.estado === estado);
  const enRuta = porEstado('EN_RUTA');
  const porTipo = (Object.keys(UNIDADES) as TipoUnidad[]).map((tipo) => {
    const delTipo = flota.filter((u) => u.tipo === tipo);
    // Carga a bordo: paquetes sin entregar sobre la capacidad de las unidades fuera del almacén. Baja a
    // medida que entregan; null si ninguna unidad del tipo está fuera.
    const fuera = delTipo.filter(fueraDelAlmacen);
    const capacidadFuera = fuera.reduce((s, u) => s + u.capacidad, 0);
    const cargaFuera = fuera.reduce((s, u) => s + u.carga, 0);
    return {
      tipo,
      enRuta: delTipo.filter((u) => u.estado === 'EN_RUTA').length,
      total: delTipo.length,
      carga: cargaFuera,
      capacidad: capacidadFuera,
      cargaABordo: capacidadFuera === 0 ? null : cargaFuera / capacidadFuera,
    };
  });
  return {
    total: flota.length,
    enRuta: enRuta.length,
    disponibles: porEstado('DISPONIBLE').length,
    enRefrigerio: porEstado('EN_REFRIGERIO'),
    fueraDeTurno: porEstado('FUERA_DE_TURNO').length,
    averiadas: porEstado('AVERIADA'),
    enMantenimiento: porEstado('EN_MANTENIMIENTO'),
    porTipo,
    llenas: enRuta.filter((u) => u.carga >= u.capacidad),
  };
}

/**
 * Cantidad de bloqueos distintos activos: un bloqueo con una polilínea de varios puntos se parte en
 * varios tramos (`datos.bloqueos`, uno por segmento) pero sigue siendo un solo bloqueo para el usuario.
 */
export const cantidadBloqueos = (datos: DatosOperacion) => new Set(datos.bloqueos.map((b) => b.idOriginal)).size;

/** Riesgo agregado para la fila de KPIs. */
export function resumenRiesgo(datos: DatosOperacion) {
  const riesgo = pedidosEnRiesgo(datos);
  return {
    rojo: riesgo.filter((p) => p.nivel === 'ROJO').length,
    ambar: riesgo.filter((p) => p.nivel === 'AMBAR').length,
    holguraMinima: riesgo[0]?.holgura ?? '—',
  };
}
