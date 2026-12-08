import { useCallback, useEffect, useState, type RefObject } from 'react';
import { useCerrarConEscape } from './useCerrarConEscape';

// Pantalla completa de un módulo (el contenedor de un mapa con su panel y sus avisos). Pide al navegador la pantalla
// completa real sobre ese contenedor y sigue sus cambios: el navegador puede salir por su cuenta (Esc, F11). Si no
// hay API (iPhone) o la petición se rechaza, el contenedor se amplía por CSS (`ampliadaPorCss`: el dueño le pone
// `fixed inset-0`). Lo que flota fuera del contenedor (diálogos, avisos) se monta con useRaizDeVentanas.

export interface PantallaCompleta {
  /** El contenedor está ampliado, por el navegador o por CSS. */
  activa: boolean;
  /** Ampliado por CSS: el dueño del contenedor debe cubrir la ventana. */
  ampliadaPorCss: boolean;
  alternar: () => void;
}

export function usePantallaCompleta(ref: RefObject<HTMLElement | null>): PantallaCompleta {
  const [nativa, setNativa] = useState(false);
  const [ampliadaPorCss, setAmpliadaPorCss] = useState(false);

  useEffect(() => {
    const sincronizar = () => setNativa(ref.current !== null && document.fullscreenElement === ref.current);
    document.addEventListener('fullscreenchange', sincronizar);
    return () => document.removeEventListener('fullscreenchange', sincronizar);
  }, [ref]);

  // Con el ampliado por CSS, Esc lo cierra como cualquier capa: una capa abierta encima lo recibe primero.
  useCerrarConEscape(ampliadaPorCss, () => setAmpliadaPorCss(false), ref);

  const alternar = useCallback(() => {
    if (document.fullscreenElement && document.fullscreenElement === ref.current) {
      void document.exitFullscreen();
      return;
    }
    if (ampliadaPorCss) {
      setAmpliadaPorCss(false);
      return;
    }
    const elemento = ref.current;
    if (!elemento || typeof elemento.requestFullscreen !== 'function') {
      setAmpliadaPorCss(true);
      return;
    }
    // Rechazada (permisos, iframe): se amplía por CSS en vez de dejar el botón sin efecto.
    elemento.requestFullscreen().catch(() => setAmpliadaPorCss(true));
  }, [ref, ampliadaPorCss]);

  return { activa: nativa || ampliadaPorCss, ampliadaPorCss, alternar };
}
