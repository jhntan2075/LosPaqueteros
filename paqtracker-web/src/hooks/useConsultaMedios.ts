import { useCallback, useSyncExternalStore } from 'react';

/** Consulta de medios del celular: por debajo del breakpoint `sm` de Tailwind (640 px). */
export const CONSULTA_CELULAR = '(max-width: 639px)';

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
