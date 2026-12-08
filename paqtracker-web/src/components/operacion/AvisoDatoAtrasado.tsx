import React from 'react';
import { WifiOff } from 'lucide-react';
import { useAnuncio } from '../../hooks/useAnuncio';
import { useDescartable } from '../../hooks/useDescartable';
import { formatearAntiguedad } from '../../lib/formato';
import { Aviso } from '../ui';

// Que el dato esté atrasado debe notarse sin abrir ningún panel (visibilidad del estado del sistema). Se puede
// cerrar con la ✕; vuelve a aparecer si el dato se atrasa otra vez.

/** Desde cuántos segundos sin instantáneas se avisa. */
const ATRASO_S = 10;

export const AvisoDatoAtrasado: React.FC<{ conectado: boolean; segundos?: number }> = ({ conectado, segundos }) => {
  const { visible, cerrar } = useDescartable(!conectado || (segundos ?? 0) >= ATRASO_S);
  const titulo = conectado ? 'Sin actualizaciones' : 'Sin conexión';
  // Se anuncia el hecho, no el contador, que cambia cada segundo y no debe leerse cada vez.
  useAnuncio('dato', visible ? (conectado ? 'Los datos del mapa no se están actualizando' : 'Sin conexión con el servidor, reintentando') : null);
  if (!visible) return null;
  const antiguedad = segundos === undefined ? null : formatearAntiguedad(segundos);
  return (
    <Aviso
      data-aviso="dato"
      flotante
      tono="warn"
      icono={WifiOff}
      className="items-center font-medium"
      onCerrar={cerrar}
      etiquetaCerrar="Cerrar aviso de conexión"
    >
      <span>
        <span>{titulo}</span>
        {antiguedad && <span>{conectado ? ` hace ${antiguedad}` : ` · último dato hace ${antiguedad}`}</span>}
        {/* El cliente reintenta solo (STOMP): se dice, para que no parezca que hay que hacer algo. */}
        {!conectado && <span> · reintentando</span>}
      </span>
    </Aviso>
  );
};
