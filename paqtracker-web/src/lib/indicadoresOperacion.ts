import type { NivelApi } from '../types/api';
import type { DatosOperacion, PedidoOperacion } from '../types/operacion';

// Totales de la pantalla de Operación (panel de estado). Funciones puras sobre la instantánea.

export interface ConteoHolgura {
  rojo: number;
  ambar: number;
  verde: number;
  activos: number;
  /** Semáforo global de la API: el peor nivel activo, y rojo tras un colapso. */
  nivel: NivelApi;
}

export interface ConteoEstados {
  enEspera: number;
  enTransito: number;
  entregados: number;
}

export interface Cumplimiento {
  /** Acumulado desde el inicio; null si aún no hay entregas. */
  porcentaje: number | null;
  aTiempo: number;
  conRetraso: number;
}

export function conteoHolgura(datos: DatosOperacion): ConteoHolgura {
  const activos = Object.values(datos.pedidos).filter((p) => p.estado !== 'Entregado');
  const de = (nivel: PedidoOperacion['nivel']) => activos.filter((p) => p.nivel === nivel).length;
  const [rojo, ambar, verde] = [de('ROJO'), de('AMBAR'), de('VERDE')];
  return { rojo, ambar, verde, activos: rojo + ambar + verde, nivel: datos.indicadores.estadoSemaforoGlobal };
}

export function conteoEstados({ indicadores }: DatosOperacion): ConteoEstados {
  return {
    enEspera: indicadores.pedidosPendientes,
    enTransito: indicadores.pedidosEnTransito,
    entregados: indicadores.pedidosEntregadosATiempo + indicadores.pedidosEntregadosConRetraso,
  };
}

export function cumplimiento({ indicadores }: DatosOperacion): Cumplimiento {
  const { pedidosEntregadosATiempo: aTiempo, pedidosEntregadosConRetraso: conRetraso } = indicadores;
  // Sin entregas la API manda 100 %: no se muestra un porcentaje que no significa nada.
  return { porcentaje: aTiempo + conRetraso === 0 ? null : indicadores.porcentajeCumplimiento, aTiempo, conRetraso };
}
