import { useEffect, useRef } from 'react';

/** Una capa abierta (modal o panel) que se cierra con Escape. `cerrar` siempre apunta al último `onCerrar`. */
interface CapaAbierta {
  cerrar: () => void;
}

/** Capas abiertas en el orden en que se abrieron: la última es la de arriba. */
const capas: CapaAbierta[] = [];

/** Un campo con su lista desplegable abierta (combobox): el primer Escape es de la lista, no del panel. */
const esListaAbierta = (objetivo: EventTarget | null) => objetivo instanceof Element && objetivo.matches('[role="combobox"][aria-expanded="true"]');

/**
 * Un solo oyente en captura para todas las capas: cierra únicamente la de arriba y consume el evento, de modo
 * que un mismo Escape no cierre también la de abajo ni haga otra cosa. Cede el Escape a quien ya lo consumió
 * (defaultPrevented) y al campo con una lista desplegable abierta, que la cierra primero.
 */
const alPresionarTecla = (evento: KeyboardEvent) => {
  if (evento.key !== 'Escape' || evento.defaultPrevented || esListaAbierta(evento.target)) return;
  const arriba = capas[capas.length - 1];
  if (!arriba) return;
  evento.preventDefault();
  arriba.cerrar();
};

const abrirCapa = (capa: CapaAbierta) => {
  if (capas.length === 0) window.addEventListener('keydown', alPresionarTecla, true);
  capas.push(capa);
  return () => {
    capas.splice(capas.indexOf(capa), 1);
    if (capas.length === 0) window.removeEventListener('keydown', alPresionarTecla, true);
  };
};

/**
 * Cierra un modal o panel al presionar Escape mientras está abierto. Con varias capas abiertas, Escape cierra
 * solo la que se abrió última. La posición en la pila no cambia aunque el dueño pase un `onCerrar` nuevo en
 * cada render.
 */
export function useCerrarConEscape(abierto: boolean, onCerrar: () => void) {
  const ultimoOnCerrar = useRef(onCerrar);
  useEffect(() => {
    ultimoOnCerrar.current = onCerrar;
  });

  useEffect(() => {
    if (!abierto) return;
    return abrirCapa({ cerrar: () => ultimoOnCerrar.current() });
  }, [abierto]);
}
