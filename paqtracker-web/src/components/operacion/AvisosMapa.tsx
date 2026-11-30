import React from 'react';

// Lo que flota sobre un mapa, en Operación y en la corrida: una sola columna centrada bajo el buscador, para que
// los avisos y las píldoras nunca se superpongan.

const CLASE_PILDORA =
  'pointer-events-auto flex h-7 items-center gap-1.5 rounded-full border border-neutral-200 bg-superficie pl-3 pr-1 text-body-sm text-neutral-900 shadow-xs whitespace-nowrap';
const CLASE_CERRAR = 'size-6 rounded-full text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900';

/** `solape`: ancho que tapa el panel flotante; la columna se centra en lo que queda libre. */
export const ColumnaAvisos: React.FC<{ solape: number; children: React.ReactNode }> = ({ solape, children }) => (
  <div
    className="pointer-events-none absolute left-1/2 top-14 z-10 flex max-w-[calc(100%-96px)] -translate-x-1/2 flex-col items-center gap-1.5"
    style={solape > 0 ? { left: `calc(50% - ${solape / 2}px)` } : undefined}
  >
    {children}
  </div>
);

export const Pildora: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className={CLASE_PILDORA}>{children}</div>;

/** Total de Estado que el mapa está resaltando. */
export const PildoraResaltado: React.FC<{ etiqueta: string; onQuitar: () => void; conEsc?: boolean }> = ({ etiqueta, onQuitar, conEsc = true }) => (
  <Pildora>
    <span role="status">Resaltado: {etiqueta}</span>
    <button type="button" onClick={onQuitar} aria-label="Quitar resaltado" title={conEsc ? 'Quitar (Esc)' : 'Quitar'} className={CLASE_CERRAR}>
      ✕
    </button>
  </Pildora>
);

/** Unidad que la cámara sigue. */
export const PildoraSiguiendo: React.FC<{ codigo: string; onDejar: () => void }> = ({ codigo, onDejar }) => (
  <Pildora>
    <span role="status" aria-label={`Siguiendo ${codigo}`}>
      Siguiendo {codigo}
    </span>
    <button type="button" onClick={onDejar} aria-label="Dejar de seguir" className={CLASE_CERRAR}>
      ✕
    </button>
  </Pildora>
);
