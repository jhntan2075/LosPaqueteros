import React, { useState } from 'react';
import { Check, Clock, OctagonX, Warehouse, XCircle, type LucideIcon } from 'lucide-react';
import { admisionDeAverias } from '../../hooks/useAverias';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useListaEstable } from '../../hooks/useListaEstable';
import type { AbrirRegistroAveria } from '../../hooks/useRegistroAveria';
import { alertasOperacion, type AlertaOperacion, type GrupoAlerta } from '../../lib/atencion';
import type { Coordenada } from '../../types/domain';
import type { SeleccionPanel } from '../../types/operacion';
import { TituloGrupo } from '../ui';

// "Requiere atención" del panel: las alertas de la ejecución por gravedad, con filtro por tipo.

const GRUPOS: { grupo: GrupoAlerta; etiqueta: string; icono: LucideIcon }[] = [
  { grupo: 'pedidos', etiqueta: 'Pedidos', icono: Clock },
  { grupo: 'flota', etiqueta: 'Flota', icono: XCircle },
  { grupo: 'almacenes', etiqueta: 'Almacenes', icono: Warehouse },
  { grupo: 'vias', etiqueta: 'Vías', icono: OctagonX },
];

const FRANJA = { critica: 'bg-critical-600', aviso: 'bg-warn-500' } as const;
const GRAVEDAD = { critica: 'Crítica', aviso: 'Aviso' } as const;

/** Avisos que se muestran antes de ofrecer "ver más": las críticas se muestran todas. */
const LIMITE_AVISOS = 6;

const claseChip = (activo: boolean) =>
  `px-2 py-1 rounded text-body-sm font-sans ${
    activo ? 'bg-primary-100 text-primary-700 font-medium' : 'bg-superficie border border-neutral-200 text-neutral-600 hover:border-neutral-300'
  }`;

export const ListaAtencion: React.FC<{
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCentrar: (punto: Coordenada) => void;
  onRegistrarAveria: AbrirRegistroAveria;
}> = ({ onSeleccionar, onCentrar, onRegistrarAveria }) => {
  const datos = useDatosOperacion();
  const admision = admisionDeAverias(datos);
  const alertas = alertasOperacion(datos);
  const [filtro, setFiltro] = useState<GrupoAlerta | null>(null);
  const gruposConAlertas = GRUPOS.filter(({ grupo }) => alertas.some((a) => a.grupo === grupo));
  // Si el grupo elegido se quedó sin alertas, se vuelve a mostrar todo.
  const filtroVigente = filtro && gruposConAlertas.some(({ grupo }) => grupo === filtro) ? filtro : null;
  const { items, propsContenedor } = useListaEstable(
    alertas.filter((a) => !filtroVigente || a.grupo === filtroVigente),
    (a) => a.id,
  );
  const abrir = (a: AlertaOperacion) => (a.accion.tipo === 'seleccionar' ? onSeleccionar(a.accion.seleccion) : onCentrar(a.accion.punto));
  const [todosLosAvisos, setTodosLosAvisos] = useState(false);
  const criticas = items.filter((a) => a.gravedad === 'critica');
  const avisos = items.filter((a) => a.gravedad === 'aviso');

  const fila = (a: AlertaOperacion) => {
    const Icono = GRUPOS.find(({ grupo }) => grupo === a.grupo)?.icono ?? XCircle;
    return (
      <li key={a.id}>
        <button type="button" onClick={() => abrir(a)} className="w-full min-h-6 flex items-stretch gap-2.5 py-1.5 rounded text-left hover:bg-neutral-50 transition">
          <span aria-hidden="true" className={`w-1 self-stretch rounded-full shrink-0 ${FRANJA[a.gravedad]}`} />
          <span className="flex-1 min-w-0 flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5">
              <Icono aria-hidden="true" className="size-3 shrink-0 text-neutral-600" />
              <span className="sr-only">{`${GRAVEDAD[a.gravedad]}: `}</span>
              <span className="font-sans text-body-sm font-medium text-neutral-900 truncate">{a.titulo}</span>
            </span>
            <span className="font-sans text-caption text-neutral-600 truncate">{a.detalle}</span>
          </span>
          {a.momento && <span className="text-caption text-neutral-600 tabular-nums shrink-0">{a.momento}</span>}
        </button>
      </li>
    );
  };
  const seccion = (titulo: string, lista: AlertaOperacion[], mostradas = lista) => (
    <section aria-label={titulo} className="flex flex-col gap-1">
      <TituloGrupo derecha={lista.length}>{titulo}</TituloGrupo>
      <ul className="flex flex-col gap-1">{mostradas.map(fila)}</ul>
    </section>
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="px-3 py-2.5 flex items-start justify-between gap-2.5 border-b border-neutral-200">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Tipo de alerta">
          <button type="button" aria-pressed={filtroVigente === null} onClick={() => setFiltro(null)} className={claseChip(filtroVigente === null)}>
            Todas
          </button>
          {gruposConAlertas.map(({ grupo, etiqueta }) => (
            <button key={grupo} type="button" aria-pressed={filtroVigente === grupo} onClick={() => setFiltro(grupo)} className={claseChip(filtroVigente === grupo)}>
              {etiqueta}
            </button>
          ))}
        </div>
        {admision.admite ? (
          <button type="button" onClick={() => onRegistrarAveria()} className="shrink-0 min-h-6 font-sans text-body-sm font-medium text-critical-600 hover:underline">
            + Registrar avería
          </button>
        ) : (
          <p className="text-caption text-neutral-600 text-right">{admision.motivo}</p>
        )}
      </div>
      {items.length === 0 ? (
        <p className="px-3 py-3 flex items-center gap-2 text-body-sm text-neutral-600">
          <Check aria-hidden="true" className="size-3 shrink-0" />
          Nada requiere atención ahora.
        </p>
      ) : (
        <div className="px-3 py-2 flex flex-col gap-3" {...propsContenedor}>
          {criticas.length > 0 && seccion('Crítico', criticas)}
          {avisos.length > 0 && (
            <div className="flex flex-col gap-1">
              {seccion('Aviso', avisos, todosLosAvisos ? avisos : avisos.slice(0, LIMITE_AVISOS))}
              {avisos.length > LIMITE_AVISOS && (
                <button
                  type="button"
                  onClick={() => setTodosLosAvisos(!todosLosAvisos)}
                  className="self-start min-h-6 font-sans text-body-sm font-medium text-primary-600 hover:underline"
                >
                  {todosLosAvisos ? 'Mostrar menos' : `Mostrar ${avisos.length - LIMITE_AVISOS} más`}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
