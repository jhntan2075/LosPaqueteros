import { useEffect, useRef, type RefObject } from 'react';

/** Una capa abierta (modal o panel) que se cierra con Escape. `cerrar` siempre apunta al último `onCerrar`. */
interface CapaAbierta {
  cerrar: () => void;
  /** Elemento de la capa: si no se ve (su módulo está oculto), Escape no es suyo. */
  elemento?: RefObject<HTMLElement | null>;
}

/** Capas abiertas en el orden en que se abrieron: la última es la de arriba. */
const capas: CapaAbierta[] = [];

/** Un campo con su lista desplegable abierta (combobox): el primer Escape es de la lista, no del panel. */
const esListaAbierta = (objetivo: EventTarget | null) => objetivo instanceof Element && objetivo.matches('[role="combobox"][aria-expanded="true"]');

/**
 * Un solo oyente en captura para todas las capas: cierra únicamente la de arriba (entre las que se ven) y consume
 * el evento, de modo que un mismo Escape no cierre también la de abajo ni haga otra cosa. Cede el Escape a quien ya lo consumió
 * (defaultPrevented) y al campo con una lista desplegable abierta, que la cierra primero.
 */
/** ¿El elemento o alguno de sus ancestros está en `display: none`? (no se renderiza: su módulo está oculto). */
const estaOculto = (el: Element | null): boolean => el !== null && (getComputedStyle(el).display === 'none' || estaOculto(el.parentElement));

/**
 * Una capa sin elemento asociado siempre cuenta; con él, solo si se renderiza. Se recorren los ancestros en lugar
 * de `getClientRects()` porque no depende del diseño calculado (jsdom no lo calcula) y da el mismo resultado en el
 * navegador: lo único que oculta un módulo es `display: none` (clase `hidden`).
 */
const esVisible = (capa: CapaAbierta) => !capa.elemento?.current || !estaOculto(capa.elemento.current);

const alPresionarTecla = (evento: KeyboardEvent) => {
  if (evento.key !== 'Escape' || evento.defaultPrevented || esListaAbierta(evento.target)) return;
  const arriba = [...capas].reverse().find(esVisible);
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
 * cada render. Con `elemento`, la capa de un módulo que está oculto (montado pero en `display: none`, como
 * Operación y Simulación en App) no recibe el Escape: lo recibe la capa visible más alta.
 */
export function useCerrarConEscape(abierto: boolean, onCerrar: () => void, elemento?: RefObject<HTMLElement | null>) {
  const ultimoOnCerrar = useRef(onCerrar);
  useEffect(() => {
    ultimoOnCerrar.current = onCerrar;
  });

  useEffect(() => {
    if (!abierto) return;
    return abrirCapa({ cerrar: () => ultimoOnCerrar.current(), elemento });
  }, [abierto, elemento]);
}
