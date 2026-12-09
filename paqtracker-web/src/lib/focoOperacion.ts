import { ALMACENES, type IdAlmacen } from '../config/dominio';
import type { NivelApi } from '../types/api';
import type { DatosOperacion, EstadoUnidad, ListaEnvios, PedidoOperacion } from '../types/operacion';
import { enviosDeAlmacen, listarPedidos, pedidosConocidos, VENTANA_PANEL_HORAS, type FiltroPedidos } from './envios';
import { fueraDelAlmacen } from './operacion';

// "Foco": lo que cuenta un total del panel de estado. Define qué resalta el mapa y qué lista se abre.

export type FocoOperacion =
  | { tipo: 'holgura'; nivel: NivelApi }
  | { tipo: 'pedidos'; estado: PedidoOperacion['estado'] }
  | { tipo: 'unidades'; estado: EstadoUnidad }
  /** Una de las tres listas de envíos de un almacén (la que abre un contador de su tarjeta en Almacenes). */
  | { tipo: 'envios'; almacen: IdAlmacen; lista: ListaEnvios };

/** Los totales de Estado: los que abren una lista filtrada de Pedidos o de Flota. */
export type TotalDeEstado = Exclude<FocoOperacion, { tipo: 'envios' }>;

export interface ObjetosFoco {
  unidades: Set<string>;
  pedidos: Set<string>;
  /** Cuántos de los contados están en el mapa. */
  dibujados: number;
  etiqueta: string;
}

type ListaDelFoco = { pestana: 'pedidos'; filtro: FiltroPedidos } | { pestana: 'flota'; filtro: EstadoUnidad };

const FILTRO_HOLGURA: Record<NivelApi, FiltroPedidos> = { ROJO: 'CRITICOS', AMBAR: 'AJUSTADOS', VERDE: 'HOLGADOS' };
const FILTRO_ESTADO: Record<PedidoOperacion['estado'], FiltroPedidos> = {
  'En espera': 'EN_ESPERA',
  'En tránsito': 'EN_CAMINO',
  Entregado: 'ENTREGADOS_4H',
};

/** [singular, plural] de lo que se cuenta. */
const NOMBRE_HOLGURA_FOCO: Record<NivelApi, [string, string]> = {
  ROJO: ['pedido urgente', 'pedidos urgentes'],
  AMBAR: ['pedido justo de tiempo', 'pedidos justos de tiempo'],
  VERDE: ['pedido a tiempo', 'pedidos a tiempo'],
};
const VENTANA = `en las últimas ${VENTANA_PANEL_HORAS} h`;
const NOMBRE_ESTADO_FOCO: Record<PedidoOperacion['estado'], [string, string]> = {
  'En espera': ['pedido en espera', 'pedidos en espera'],
  'En tránsito': ['pedido en tránsito', 'pedidos en tránsito'],
  Entregado: [`pedido entregado ${VENTANA}`, `pedidos entregados ${VENTANA}`],
};
const NOMBRE_UNIDADES_FOCO: Record<EstadoUnidad, [string, string]> = {
  EN_RUTA: ['unidad en ruta', 'unidades en ruta'],
  EN_REFRIGERIO: ['unidad en refrigerio', 'unidades en refrigerio'],
  DISPONIBLE: ['unidad disponible', 'unidades disponibles'],
  FUERA_DE_TURNO: ['unidad fuera de turno', 'unidades fuera de turno'],
  AVERIADA: ['unidad averiada', 'unidades averiadas'],
  EN_MANTENIMIENTO: ['unidad en mantenimiento', 'unidades en mantenimiento'],
};

/** [singular, plural] de lo que cuenta cada lista de envíos de un almacén. */
const NOMBRE_ENVIOS_FOCO: Record<ListaEnvios, (almacen: string) => [string, string]> = {
  enCamino: (a) => [`envío en camino desde ${a}`, `envíos en camino desde ${a}`],
  porSalir: (a) => [`envío por salir de ${a} en las próximas ${VENTANA_PANEL_HORAS} h`, `envíos por salir de ${a} en las próximas ${VENTANA_PANEL_HORAS} h`],
  entregadas: (a) => [`envío entregado desde ${a} ${VENTANA}`, `envíos entregados desde ${a} ${VENTANA}`],
};

const etiqueta = (nombre: [string, string], total: number, dibujados: number) => {
  const fuera = total - dibujados;
  const base = `${total} ${nombre[total === 1 ? 0 : 1]}`;
  return fuera === 0 ? base : `${base} · ${fuera} no ${fuera === 1 ? 'está' : 'están'} en el mapa`;
};

export function mismoFoco(a: FocoOperacion | null, b: FocoOperacion): boolean {
  if (a === null || a.tipo !== b.tipo) return false;
  if (a.tipo === 'envios') return a.almacen === (b as typeof a).almacen && a.lista === (b as typeof a).lista;
  return a.tipo === 'holgura' ? a.nivel === (b as typeof a).nivel : a.estado === (b as typeof a).estado;
}

export function listaDelFoco(foco: TotalDeEstado): ListaDelFoco {
  if (foco.tipo === 'unidades') return { pestana: 'flota', filtro: foco.estado };
  return { pestana: 'pedidos', filtro: foco.tipo === 'holgura' ? FILTRO_HOLGURA[foco.nivel] : FILTRO_ESTADO[foco.estado] };
}

export function objetosDelFoco(datos: DatosOperacion, foco: FocoOperacion): ObjetosFoco {
  if (foco.tipo === 'envios') {
    const envios = enviosDeAlmacen(datos, foco.almacen, datos.reloj)[foco.lista];
    // El mapa dibuja los pedidos activos (su destino y la unidad que los lleva); los ya entregados ya no están.
    const dibujados = envios.filter((f) => datos.pedidos[f.pedido] !== undefined).length;
    const nombreAlmacen = ALMACENES.find((a) => a.id === foco.almacen)?.nombre ?? foco.almacen;
    return {
      unidades: new Set(envios.map((f) => f.unidad)),
      pedidos: new Set(envios.map((f) => f.pedido)),
      dibujados,
      etiqueta: etiqueta(NOMBRE_ENVIOS_FOCO[foco.lista](nombreAlmacen), envios.length, dibujados),
    };
  }
  if (foco.tipo === 'unidades') {
    const contadas = datos.flota.filter((u) => u.estado === foco.estado);
    const dibujados = contadas.filter(fueraDelAlmacen).length;
    return {
      unidades: new Set(contadas.map((u) => u.codigo)),
      pedidos: new Set(),
      dibujados,
      etiqueta: etiqueta(NOMBRE_UNIDADES_FOCO[foco.estado], contadas.length, dibujados),
    };
  }

  // Los mismos pedidos que muestra la lista que abre el total.
  const filtro = foco.tipo === 'holgura' ? FILTRO_HOLGURA[foco.nivel] : FILTRO_ESTADO[foco.estado];
  const contados = listarPedidos(pedidosConocidos(datos), filtro, '', 'HORA_LIMITE', datos.reloj);
  const pedidos = new Set(contados.map((p) => p.codigo));
  const unidades = new Set<string>();
  // El mapa dibuja un pedido por su parada pendiente, o en la unidad que lo está entregando.
  const enMapa = new Set<string>();
  for (const u of datos.flota) {
    const lleva = [...u.paradas.map((p) => p.pedido), ...(u.pedidoEnEntrega ? [u.pedidoEnEntrega] : [])].filter((c) => pedidos.has(c));
    lleva.forEach((c) => enMapa.add(c));
    if (lleva.length > 0) unidades.add(u.codigo);
  }
  for (const p of contados) {
    p.fracciones.filter((f) => f.estado === 'EN_CAMINO' || f.estado === 'PROGRAMADA').forEach((f) => unidades.add(f.unidad));
  }
  const nombre = foco.tipo === 'holgura' ? NOMBRE_HOLGURA_FOCO[foco.nivel] : NOMBRE_ESTADO_FOCO[foco.estado];
  return { unidades, pedidos, dibujados: enMapa.size, etiqueta: etiqueta(nombre, contados.length, enMapa.size) };
}
