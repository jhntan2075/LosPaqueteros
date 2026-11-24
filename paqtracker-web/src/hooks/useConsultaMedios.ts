import { useCallback, useSyncExternalStore } from 'react';

/** Consulta de medios del celular: por debajo del breakpoint `sm` de Tailwind (640 px). */
export const CONSULTA_CELULAR = '(max-width: 639px)';

/** Consulta de medios de la barra superior angosta: bajo xl (1280 px) el pulso de la operación no cabe en ella y va en el panel de estado. */
export const CONSULTA_BARRA_ANGOSTA = '(max-width: 1279px)';

/** Consulta de medios de los paneles flotantes de Operación: por debajo de `lg` (1024 px) se superponen al mapa. */
export const CONSULTA_PANELES_FLOTANTES = '(max-width: 1023px)';

/** Si una consulta de medios (`matchMedia`) se cumple ahora; se actualiza al cambiar. Sin `matchMedia`, false. */
export function useConsultaMedios(consulta: string): boolean {
  const suscribir = useCallback(
    (alCambiar: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => {};
      const lista = window.matchMedia(consulta);
      // Un matchMedia de prueba puede devolver solo `matches`, sin suscripción.
      if (typeof lista.addEventListener !== 'function') return () => {};
      lista.addEventListener('change', alCambiar);
      return () => lista.removeEventListener('change', alCambiar);
    },
    [consulta],
  );
  const leer = () => typeof window.matchMedia === 'function' && window.matchMedia(consulta).matches;
  return useSyncExternalStore(suscribir, leer, () => false);
}
