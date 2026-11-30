import React from 'react';

export interface Arco {
  /** Parte del anillo que ocupa, de 0 a 1. */
  fraccion: number;
  clase?: string;
  /** Color del dominio (semáforo), si no hay clase. */
  color?: string;
}

const RADIO = 19;
const PERIMETRO = 2 * Math.PI * RADIO;

/**
 * Anillo que dibuja el dato de una pestaña de Operación, con el ícono de su categoría al centro. Sin `arcos` no
 * mide nada (Eventos) y queda solo el ícono. En la pestaña activa el ícono toma el azul de la selección.
 */
export const Anillo: React.FC<{ tam: number; arcos?: Arco[]; children: React.ReactNode }> = ({ tam, arcos, children }) => {
  const visibles = (arcos ?? []).filter((a) => a.fraccion > 0);
  const separacion = visibles.length > 1 ? 2.5 : 0;
  return (
    <svg width={tam} height={tam} viewBox="-22 -22 44 44" aria-hidden="true" className="shrink-0 text-neutral-900 group-aria-selected:text-primary-700">
      {arcos && <circle r={RADIO} fill="none" strokeWidth="4.5" className="stroke-neutral-200" />}
      {visibles.map((arco, i) => {
        const previo = visibles.slice(0, i).reduce((suma, a) => suma + a.fraccion, 0) * PERIMETRO;
        const largo = Math.max(0, Math.min(1, arco.fraccion) * PERIMETRO - separacion);
        return (
          <circle
            key={i}
            r={RADIO}
            fill="none"
            strokeWidth="4.5"
            className={arco.clase}
            style={arco.color ? { stroke: arco.color } : undefined}
            strokeDasharray={`${largo} ${PERIMETRO - largo}`}
            strokeDashoffset={-previo}
            transform="rotate(-90)"
          />
        );
      })}
      {children}
    </svg>
  );
};
