import { useEffect, useRef, useState, type FocusEvent } from 'react';

export interface PropsContenedorEstable {
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onFocus: (e?: FocusEvent) => void;
  onBlur: (e: FocusEvent) => void;
}

/**
 * Evita que una lista se reordene bajo el cursor: mientras el puntero está sobre el contenedor o el foco está
 * dentro, entrega los ítems actualizados (objetos frescos) en el orden de claves que ya se veía; los que
 * desaparecieron se quitan y los nuevos van al final. Al salir, vuelve a `items` tal cual. Si la fila enfocada se
 * quita no hay `blur`: tras cada render se comprueba que el foco siga dentro y, si no, se libera.
 */
export function useListaEstable<T>(items: T[], clave: (t: T) => string): { items: T[]; propsContenedor: PropsContenedorEstable } {
  const [puntero, setPuntero] = useState(false);
  const [foco, setFoco] = useState(false);
  const [ordenVisible, setOrdenVisible] = useState<string[]>(() => items.map(clave));
  const congelada = puntero || foco;
  // Contenedor que recibió el foco (se toma del evento: así no choca con el ref propio de quien usa el hook).
  const contenedor = useRef<Element | null>(null);
  useEffect(() => {
    if (foco && contenedor.current && !contenedor.current.contains(document.activeElement)) {
      // oxlint-disable-next-line react/set-state-in-effect
      setFoco(false);
    }
  }, [foco, items]);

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
      onFocus: (e) => {
        if (e) contenedor.current = e.currentTarget;
        setFoco(true);
      },
      onBlur: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFoco(false);
      },
    },
  };
}
