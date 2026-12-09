import { clienteApi, ErrorDeApi } from '../../services/clienteApi';
import type { PlanEstableApi } from '../../types/api';

/**
 * Pide el plan estable para el PDF. Un 404 es "todavía no planificó" (o, en una corrida guardada, que el plan ya
 * no está en memoria): el informe se genera igual, sin esa sección. Otro error se avisa dentro del informe.
 */
export async function planParaPdf(id: string): Promise<{ plan: PlanEstableApi | null; errorPlan?: string }> {
  try {
    return { plan: await clienteApi.planEstable(id) };
  } catch (e) {
    if (e instanceof ErrorDeApi && e.estado === 404) return { plan: null };
    return { plan: null, errorPlan: 'No se pudo obtener la última planificación estable al generar el informe.' };
  }
}
