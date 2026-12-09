import { useSyncExternalStore } from 'react';
import { temaActual, type TemaIcono } from '../components/map/iconosVehiculo';

// Los íconos de unidad son imágenes: no ven el CSS del tema, se dibujan ya con sus colores. Quien los muestra
// llama a este hook para redibujarlos cuando cambia la clase `oscuro` de <html> (hooks/useTema.ts).

function suscribir(avisar: () => void) {
  if (typeof MutationObserver === 'undefined') return () => {};
  const observador = new MutationObserver(avisar);
  observador.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observador.disconnect();
}

/** Tema vigente de los íconos; el componente se redibuja cuando cambia. */
export const useTemaOscuro = (): TemaIcono => useSyncExternalStore(suscribir, temaActual, () => 'claro');
