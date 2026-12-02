import React from 'react';
import { ChevronsLeft, ChevronsRight, Pause, Play, Radio, StepBack, StepForward } from 'lucide-react';
import { cn } from '../../lib/clases';
import { formatearDiaMesHora } from '../../lib/formato';
import type { RevisionCorrida } from '../../hooks/useRevisionCorrida';

// Controles para revisar la corrida (revisión 5D): retroceder y adelantar sobre lo ya grabado, reproducir lo
// revisado y volver al vivo. La corrida sigue en el servidor mientras tanto; esto solo cambia lo que se ve aquí.

const MINUTO_MS = 60_000;
const HORA_MS = 60 * MINUTO_MS;

const BOTON =
  'grid size-7 shrink-0 place-items-center rounded-control hover:bg-sobre-color/15 disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-sobre-color';

export const ControlesRevision: React.FC<{ revision: RevisionCorrida }> = ({ revision }) => {
  const { instanteMs, desdeMs, hastaMs, reproduciendo } = revision;
  if (desdeMs === null || hastaMs === null) return null;
  const actual = instanteMs ?? hastaMs;
  const revisando = instanteMs !== null;
  const puedeRetroceder = actual > desdeMs;
  const boton = (etiqueta: string, Icono: React.ElementType, alHacer: () => void, habilitado: boolean) => (
    <button type="button" aria-label={etiqueta} title={etiqueta} disabled={!habilitado} onClick={alHacer} className={BOTON}>
      <Icono className="size-3.5" aria-hidden="true" />
    </button>
  );
  return (
    <span role="group" aria-label="Revisar la corrida" className="flex shrink-0 items-center gap-0.5">
      {boton('Retroceder 1 hora', ChevronsLeft, () => revision.mover(-HORA_MS), puedeRetroceder)}
      {boton('Retroceder 10 minutos', StepBack, () => revision.mover(-10 * MINUTO_MS), puedeRetroceder)}
      {revisando &&
        boton(reproduciendo ? 'Pausar la revisión' : 'Reproducir desde aquí', reproduciendo ? Pause : Play, revision.alternarReproduccion, true)}
      {boton('Adelantar 10 minutos', StepForward, () => revision.mover(10 * MINUTO_MS), revisando)}
      {boton('Adelantar 1 hora', ChevronsRight, () => revision.mover(HORA_MS), revisando)}
      {revisando && (
        <button
          type="button"
          onClick={revision.volverAlVivo}
          title="Volver a lo que ocurre ahora en la simulación"
          className={cn('ml-1 inline-flex h-7 items-center gap-1 rounded-full border border-sobre-color/60 px-2.5 font-semibold hover:bg-sobre-color/15', 'focus-visible:outline-sobre-color')}
        >
          <Radio className="size-3.5" aria-hidden="true" />
          En vivo
        </button>
      )}
    </span>
  );
};

/** Franja que avisa que se está viendo el pasado: el mapa y el panel muestran ese momento, no el vivo. */
export const FranjaRevision: React.FC<{ revision: RevisionCorrida }> = ({ revision }) => {
  if (revision.instanteMs === null || revision.hastaMs === null) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warn-500 bg-warn-50 px-4 py-1 text-body-sm text-neutral-900 max-sm:px-2">
      <span>
        <span className="font-semibold text-warn-700">Revisando el {formatearDiaMesHora(new Date(revision.instanteMs))}</span>
        <span className="tabular-nums"> · la simulación sigue en vivo ({formatearDiaMesHora(new Date(revision.hastaMs))})</span>
      </span>
      <span className="text-neutral-600 max-md:hidden">Se puede revisar lo que esta pantalla recibió desde que se abrió.</span>
      <button type="button" onClick={revision.volverAlVivo} className="ml-auto min-h-6 rounded-full px-2 font-medium text-primary-700 hover:bg-primary-50">
        Volver al vivo
      </button>
    </div>
  );
};
