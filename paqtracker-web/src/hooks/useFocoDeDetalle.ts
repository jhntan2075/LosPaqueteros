import { useEffect, useRef, type FocusEvent, type RefObject } from 'react';

// Abrir o cerrar un detalle quita del documento el control pulsado y el foco cae en <body> (WCAG 2.4.3). Al
// abrir va al título del detalle; al volver, al control que lo abrió.

const comillas = (valor: string) => valor.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

/** Cómo volver a encontrar un control tras redibujar la lista: su nombre o la fila a la que pertenece. */
function selectorDe(elemento: HTMLElement): string | null {
  const nombre = elemento.getAttribute('aria-label');
  if (nombre) return `[aria-label="${comillas(nombre)}"]`;
  if (elemento.dataset.unidad) return `[data-unidad="${comillas(elemento.dataset.unidad)}"]`;
  for (const atributo of ['data-pedido', 'data-almacen']) {
    const valor = elemento.closest(`[${atributo}]`)?.getAttribute(atributo);
    if (valor) return `[${atributo}="${comillas(valor)}"] button`;
  }
  return null;
}

/**
 * @param panel     contenedor de las listas y los detalles
 * @param clave     qué se está mostrando; cambia al abrir, cerrar o cambiar de lista
 * @param esDetalle si lo que se muestra es un detalle (tiene un título marcado con data-titulo-detalle)
 */
export function useFocoDeDetalle(panel: RefObject<HTMLElement | null>, clave: string, esDetalle: boolean) {
  // Último control del panel con el foco; null si el foco se fue a otra parte de la pantalla.
  const ultimo = useRef<string | null>(null);
  const anterior = useRef(clave);
  // Vistas que quedaron atrás, cada una con el control que tenía el foco al salir de ella.
  const pila = useRef<{ clave: string; foco: string }[]>([]);

  useEffect(() => {
    const previa = anterior.current;
    anterior.current = clave;
    if (previa === clave) return;
    const indice = pila.current.map((v) => v.clave).lastIndexOf(clave);
    const regreso = indice >= 0 ? pila.current[indice].foco : null;
    if (indice >= 0) pila.current.length = indice;
    else if (ultimo.current) pila.current.push({ clave: previa, foco: ultimo.current });
    // Solo si el foco se perdió: los cambios hechos desde el mapa o las pestañas no lo mueven.
    if (ultimo.current === null || document.activeElement !== document.body) return;
    const destino =
      (regreso && panel.current?.querySelector<HTMLElement>(regreso)) ||
      (esDetalle ? panel.current?.querySelector<HTMLElement>('[data-titulo-detalle]') : null);
    destino?.focus();
  }, [panel, clave, esDetalle]);

  return {
    onFocus: (evento: FocusEvent<HTMLElement>) => {
      ultimo.current = selectorDe(evento.target as HTMLElement) ?? '';
    },
    onBlur: (evento: FocusEvent<HTMLElement>) => {
      const siguiente = evento.relatedTarget as Node | null;
      // Sin destino (el control se quitó del documento) se conserva la memoria.
      if (siguiente && !evento.currentTarget.contains(siguiente)) ultimo.current = null;
    },
  };
}
