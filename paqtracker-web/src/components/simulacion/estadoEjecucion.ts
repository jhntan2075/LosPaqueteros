import type { EstadoEjecucionApi, EjecucionApi } from '../../types/api';
import type { Tono } from '../ui';

// Cómo se nombra y se colorea el estado de una simulación en la lista de simulaciones y en los avisos.

export const ESTADO_EJECUCION: Record<EstadoEjecucionApi, { texto: string; tono: Tono; contorno?: boolean }> = {
  CONFIGURADA: { texto: 'Configurada', tono: 'neutral' },
  EN_CURSO: { texto: 'En curso', tono: 'primary' },
  PAUSADA: { texto: 'Pausada', tono: 'warn' },
  FINALIZADA: { texto: 'Finalizada', tono: 'ok' },
  COLAPSADA: { texto: 'Colapsada', tono: 'critical', contorno: true },
};

/**
 * Cómo se muestra el estado de una simulación. Una guardada que figura "en curso" o "pausada" ya no corre (se
 * cortó con un reinicio del servidor): se lee como interrumpida, igual que en su resultado.
 */
export const estadoVisible = (ejecucion: EjecucionApi): { texto: string; tono: Tono; contorno?: boolean } =>
  ejecucion.historica && (ejecucion.estado === 'EN_CURSO' || ejecucion.estado === 'PAUSADA')
    ? { texto: 'Interrumpida', tono: 'neutral' }
    : ESTADO_EJECUCION[ejecucion.estado];

/** Una simulación que sigue viva en el servidor y se puede retomar: no terminó ni se guardó solo su resultado. */
export const estaActiva = (ejecucion: EjecucionApi): boolean =>
  !ejecucion.historica && (ejecucion.estado === 'EN_CURSO' || ejecucion.estado === 'PAUSADA' || ejecucion.estado === 'CONFIGURADA');

export const nombreEscenario = (ejecucion: EjecucionApi): string =>
  ejecucion.tipoEscenario === 'COLAPSO_LOGISTICO' ? 'Hasta el colapso' : `Simulación ${ejecucion.dias} días`;
