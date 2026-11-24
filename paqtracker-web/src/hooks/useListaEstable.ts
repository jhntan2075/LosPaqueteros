import { useState, type FocusEvent } from 'react';

export interface PropsContenedorEstable {
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onFocus: () => void;
  onBlur: (e: FocusEvent) => void;
}

/**
 * Evita que una lista se reordene bajo el cursor: mientras el puntero está sobre el contenedor o el foco está
 * dentro, entrega los ítems actualizados (objetos frescos) en el orden de claves que ya se veía; los que
 * desaparecieron se quitan y los nuevos van al final. Al salir, vuelve a `items` tal cual.
 */
export function useListaEstable<T>(items: T[], clave: (t: T) => string): { items: T[]; propsContenedor: PropsContenedorEstable } {
  const [puntero, setPuntero] = useState(false);
  const [foco, setFoco] = useState(false);
  const [ordenVisible, setOrdenVisible] = useState<string[]>(() => items.map(clave));
  const congelada = puntero || foco;

  let visibles = items;
  if (congelada) {
    const porClave = new Map(items.map((t) => [clave(t), t]));
    const conservados = ordenVisible.filter((k) => porClave.has(k));
    const vistos = new Set(conservados);
    const nuevos = items.filter((t) => !vistos.has(clave(t))).map(clave);
    visibles = [...conservados, ...nuevos].map((k) => porClave.get(k) as T);
  }
  // Recuerda el orden que se ve (ajuste de estado durante el render, solo si cambió).
  const claves = visibles.map(clave);
  if (claves.length !== ordenVisible.length || claves.some((k, i) => k !== ordenVisible[i])) setOrdenVisible(claves);

  return {
    items: visibles,
    propsContenedor: {
      onPointerEnter: () => setPuntero(true),
      onPointerLeave: () => setPuntero(false),
      onFocus: () => setFoco(true),
      onBlur: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFoco(false);
      },
    },
  };
}
