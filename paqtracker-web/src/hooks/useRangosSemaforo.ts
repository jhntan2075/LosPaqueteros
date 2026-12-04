import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { fijarRangosPropios, hayRangosPropios, obtenerRangos, obtenerRangosGlobales, suscribirRangos } from '../config/rangosSemaforo';
import { ErrorDeApi } from '../services/clienteApi';
import { cargarRangosSemaforo, guardarRangosSemaforo } from '../services/servicioSemaforo';
import type { RangosSemaforoApi } from '../types/api';

/**
 * Rangos con los que se pinta ahora (los de la simulación abierta o, si no hay, los globales); el componente se
 * vuelve a dibujar cuando cambian.
 */
export function useRangosSemaforo(): RangosSemaforoApi {
  return useSyncExternalStore(suscribirRangos, obtenerRangos);
}

/** Rangos globales guardados en la API, aunque se esté viendo una simulación con los suyos. */
export function useRangosGlobales(): RangosSemaforoApi {
  return useSyncExternalStore(suscribirRangos, obtenerRangosGlobales);
}

/** Verdadero mientras se ve una simulación con rangos propios: editar los globales no la cambiaría. */
export function useHayRangosPropios(): boolean {
  return useSyncExternalStore(suscribirRangos, hayRangosPropios);
}

/**
 * Pinta con los rangos de la simulación que se ve mientras `activa`. Operación y Simulación están montadas a
 * la vez: por eso rigen solo cuando la pestaña de Simulación está a la vista y se sueltan al salir, para que
 * el día a día siga con los globales. Se aplica antes del primer dibujo para no mostrar un cuadro con otros colores.
 */
export function useRangosDeSimulacion(rangos: RangosSemaforoApi | null | undefined, activa: boolean): void {
  useLayoutEffect(() => {
    if (!activa || !rangos) return;
    fijarRangosPropios(rangos);
    return () => fijarRangosPropios(null);
  }, [rangos, activa]);
}

/**
 * Carga una vez los rangos guardados en la API y suscribe al componente a sus cambios. Va en la raíz de
 * la aplicación: al cambiar los rangos se vuelve a dibujar todo, y el semáforo y la leyenda los toman.
 */
export function useRangosSemaforoGlobales(): RangosSemaforoApi {
  useEffect(() => {
    void cargarRangosSemaforo();
  }, []);
  return useRangosSemaforo();
}

export interface GuardadoRangos {
  /** Devuelve verdadero si la API aceptó los rangos. */
  guardar: (rangos: RangosSemaforoApi) => Promise<boolean>;
  enCurso: boolean;
  error: string | null;
}

/** Guarda rangos nuevos en la API; si los acepta, rigen de inmediato. */
export function useGuardarRangosSemaforo(): GuardadoRangos {
  const [enCurso, setEnCurso] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guardar = useCallback(async (rangos: RangosSemaforoApi) => {
    setEnCurso(true);
    setError(null);
    try {
      await guardarRangosSemaforo(rangos);
      return true;
    } catch (causa) {
      setError(causa instanceof ErrorDeApi ? causa.message : 'No se pudieron guardar los rangos');
      return false;
    } finally {
      setEnCurso(false);
    }
  }, []);
  return { guardar, enCurso, error };
}
