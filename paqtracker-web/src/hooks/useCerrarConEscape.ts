import { useEffect } from 'react';

/** Un campo con su lista desplegable abierta (combobox): el primer Escape es de la lista, no del panel. */
const esListaAbierta = (objetivo: EventTarget | null) => objetivo instanceof Element && objetivo.matches('[role="combobox"][aria-expanded="true"]');

/**
 * Cierra un modal o panel al presionar Escape mientras está abierto. Escucha en la fase de captura para
 * adelantarse a los atajos de la pantalla y consume el evento al cerrar, de modo que un mismo Escape no
 * haga también otra cosa. Cede el Escape a quien ya lo consumió (defaultPrevented) y al campo con una lista
 * desplegable abierta, que la cierra primero; el siguiente Escape cierra el panel.
 */
export function useCerrarConEscape(abierto: boolean, onCerrar: () => void) {
  useEffect(() => {
    if (!abierto) return;

    const alPresionarTecla = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape' || evento.defaultPrevented || esListaAbierta(evento.target)) return;
      evento.preventDefault();
      onCerrar();
    };

    window.addEventListener('keydown', alPresionarTecla, true);
    return () => window.removeEventListener('keydown', alPresionarTecla, true);
  }, [abierto, onCerrar]);
}
