import React from 'react';
import { WifiOff } from 'lucide-react';
import { formatearAntiguedad } from '../../lib/formato';

// Que el dato esté atrasado debe notarse sin abrir ningún panel (visibilidad del estado del sistema).

/** Desde cuántos segundos sin instantáneas se avisa. */
const ATRASO_S = 10;

export const AvisoDatoAtrasado: React.FC<{ conectado: boolean; segundos?: number }> = ({ conectado, segundos }) => {
  if (conectado && (segundos ?? 0) < ATRASO_S) return null;
  const antiguedad = segundos === undefined ? null : formatearAntiguedad(segundos);
  return (
    <div
      data-aviso="dato"
      className="pointer-events-auto flex items-center gap-2 rounded-card border border-warn-500 bg-warn-50 px-3 py-1 text-body-sm font-medium text-warn-700 shadow-overlay"
    >
      <WifiOff aria-hidden="true" className="size-3.5 shrink-0" />
      <span>
        {/* El contador queda fuera de la región anunciada: cambiaría cada segundo. */}
        <span role="status">{conectado ? 'Sin actualizaciones' : 'Sin conexión'}</span>
        {antiguedad && <span>{conectado ? ` hace ${antiguedad}` : ` · último dato hace ${antiguedad}`}</span>}
      </span>
    </div>
  );
};
