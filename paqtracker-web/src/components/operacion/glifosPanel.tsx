import React from 'react';

// Íconos de la barra de Operación: rellenos, centrados en (0, 0) y de unas 22 unidades. Nombran la categoría
// (pedidos, flota, almacenes, eventos); el mapa y las filas conservan sus propios símbolos. Los calados usan el
// color de la superficie.

/** Pedidos: una caja con su cinta. */
export const GlifoCaja: React.FC = () => (
  <>
    <path d="M0-11 10-6 0-1-10-6zM-10-4.2-.8.4V11L-10 6.4zM10-4.2.8.4V11L10 6.4z" fill="currentColor" />
    <path d="M-5-8.5 5-3.5" className="stroke-superficie" strokeWidth="2" />
  </>
);

/** Flota: moto de reparto con su cajón. */
export const GlifoMoto: React.FC = () => (
  <>
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="-6.8" cy="6" r="3.4" />
      <circle cx="7.6" cy="6" r="3.4" />
      <path d="M5-6 7.6 6M3-6.5H7.5" />
    </g>
    <g fill="currentColor">
      <rect x="-11" y="-8" width="8.4" height="7.6" rx="1.4" />
      <path d="M-8 3.4-7 .8H.2L1.8 3.2H3.2L4.6-2.4 6.6-2 5.4 3.8Q5 5.6 3 5.6H-2.2Q-3 2.6-5.4 2.6Z" />
    </g>
  </>
);

/** Almacenes: bodega con cajas apiladas. */
export const GlifoBodega: React.FC = () => (
  <>
    <path d="M-11 10V-3.5L0-10.5 11-3.5V10z" fill="currentColor" />
    <path d="M-7.6 10V-2H7.6V10z" className="fill-superficie" />
    <g fill="currentColor">
      <rect x="-6.4" y="4.6" width="5.8" height="5.4" />
      <rect x=".6" y="4.6" width="5.8" height="5.4" />
      <rect x="-2.9" y="-.6" width="5.8" height="4.4" />
    </g>
  </>
);

/** Eventos: línea de tiempo. */
export const GlifoEventos: React.FC = () => (
  <>
    <path d="M-6-9V9" stroke="currentColor" strokeWidth="2" />
    <g fill="currentColor">
      <circle cx="-6" cy="-7" r="3" />
      <circle cx="-6" cy="1" r="3" />
      <circle cx="-6" cy="8" r="2" />
      <rect x="0" y="-9" width="10" height="4" rx="2" />
      <rect x="0" y="-1" width="7" height="4" rx="2" />
      <rect x="0" y="6" width="9" height="4" rx="2" />
    </g>
  </>
);

export interface Arco {
  /** Parte del anillo que ocupa, de 0 a 1. */
  fraccion: number;
  clase?: string;
  /** Color del dominio (semáforo), si no hay clase. */
  color?: string;
}

const RADIO = 19;
const PERIMETRO = 2 * Math.PI * RADIO;

/** Anillo que dibuja el dato de una pestaña, con su símbolo o su cifra al centro. Sin arcos no mide nada. */
export const Anillo: React.FC<{ tam: number; arcos?: Arco[]; children: React.ReactNode }> = ({ tam, arcos, children }) => {
  const visibles = (arcos ?? []).filter((a) => a.fraccion > 0);
  const separacion = visibles.length > 1 ? 2.5 : 0;
  return (
    <svg width={tam} height={tam} viewBox="-22 -22 44 44" aria-hidden="true" className="shrink-0 text-neutral-900">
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
