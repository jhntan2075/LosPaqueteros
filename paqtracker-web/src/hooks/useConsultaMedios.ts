import { useCallback, useSyncExternalStore } from 'react';

/** Consulta de medios del celular: por debajo del breakpoint `sm` de Tailwind (640 px). */
export const CONSULTA_CELULAR = '(max-width: 639px)';

/** Tableta: por debajo del breakpoint `lg` de Tailwind (1024 px). */
export const CONSULTA_TABLETA = '(max-width: 1023px)';

/** Consulta de medios de los paneles flotantes de Operación: por debajo de `xl` (1280 px) se superponen al mapa. */
export const CONSULTA_PANELES_FLOTANTES = '(max-width: 1279px)';

/** Pantalla baja (celular apaisado): la barra cerrada de Operación se compacta. */
export const CONSULTA_PANTALLA_BAJA = '(max-height: 560px)';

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
