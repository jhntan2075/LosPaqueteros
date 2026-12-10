import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { admisionDeAverias } from '../../hooks/useAverias';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useListaEstable } from '../../hooks/useListaEstable';
import type { AbrirRegistroAveria } from '../../hooks/useRegistroAveria';
import { useRegistroBloqueo } from '../../hooks/useRegistroBloqueo';
import { alertasOperacion, bloqueosActivos, type AlertaOperacion } from '../../lib/atencion';
import { admisionDeBloqueos } from '../../lib/bloqueos';
import { COLOR_SEMAFORO, COLOR_STOCK } from '../../lib/semaforo';
import type { Coordenada } from '../../types/domain';
import type { SeleccionPanel } from '../../types/operacion';
import { AlmacenIntermedio, InsigniaAveria, LineaBloqueo, MarcaBloqueo, MarcadorDestino } from '../map/simbolos';
import { TituloGrupo } from '../ui';

// "Requiere atención": las alertas de la ejecución por tema y con lo urgente primero. El stock bajo va antes de
// los pedidos porque son pocas filas y así no queda fuera de la vista. Los avisos van plegados. Cada fila lleva
// el mismo símbolo que su objeto en el mapa.

const GRAVEDAD = { critica: 'Crítica', aviso: 'Aviso' } as const;

const SimboloBloqueo: React.FC = () => (
  <svg width="24" height="20" viewBox="-14 -11 28 22" className="block overflow-visible">
    <LineaBloqueo />
    <MarcaBloqueo />
  </svg>
);

interface ListaAtencionProps {
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCentrar: (punto: Coordenada) => void;
  onRegistrarAveria: AbrirRegistroAveria;
  /** 'urgente': averías, stock bajo y pedidos críticos; 'resto': bloqueos y avisos. Sin valor, todo. */
  parte?: 'urgente' | 'resto';
}

export const ListaAtencion: React.FC<ListaAtencionProps> = ({ onSeleccionar, onCentrar, onRegistrarAveria, parte }) => {
  const datos = useDatosOperacion();
  const admision = admisionDeAverias(datos);
  const { items, propsContenedor } = useListaEstable(alertasOperacion(datos), (a) => a.id);
  const [verAvisos, setVerAvisos] = useState(false);
  // Si no hay alertas urgentes y hay pocos bloqueos (1–2), nacen visibles para evitar un clic innecesario.
  const [bloqueosManual, setBloqueosManual] = useState<boolean | null>(null);
  const cortes = bloqueosActivos(datos);
  const admiteBloqueos = admisionDeBloqueos(datos).admite;
  const registroBloqueo = useRegistroBloqueo();
  const abrir = (a: AlertaOperacion) => (a.accion.tipo === 'seleccionar' ? onSeleccionar(a.accion.seleccion) : onCentrar(a.accion.punto));

  const averias = items.filter((a) => a.grupo === 'flota');
  const stock = items.filter((a) => a.grupo === 'almacenes');
  const criticos = items.filter((a) => a.grupo === 'pedidos' && a.gravedad === 'critica');
  const avisos = items.filter((a) => a.gravedad === 'aviso');
  const hayUrgentes = averias.length > 0 || stock.length > 0 || criticos.length > 0;
  const verBloqueos = bloqueosManual ?? (!hayUrgentes && cortes.length <= 2);

  const simbolo = (a: AlertaOperacion) => {
    const codigo = a.accion.tipo === 'seleccionar' ? a.accion.seleccion.codigo : '';
    if (a.grupo === 'flota') {
      const tipo = datos.flota.find((u) => u.codigo === codigo)?.averia?.tipo ?? 1;
      return (
        <svg width="22" height="22" viewBox="-11 -11 22 22">
          <InsigniaAveria tipo={tipo} />
        </svg>
      );
    }
    if (a.grupo === 'almacenes') {
      return (
        <svg width="22" height="20" viewBox="-13 -12 26 24">
          <AlmacenIntermedio color={COLOR_STOCK.ROJO} />
        </svg>
      );
    }
    if (a.grupo === 'vias') return <SimboloBloqueo />;
    // Pedido: rojo si es crítico, ámbar si va ajustado y gris si espera unidad.
    const color = a.gravedad === 'critica' ? COLOR_SEMAFORO.ROJO : a.id.startsWith('espera-') ? COLOR_SEMAFORO.VACIO : COLOR_SEMAFORO.AMBAR;
    return (
      <svg width="16" height="16" viewBox="-11 -11 22 22">
        <MarcadorDestino color={color} critico={a.gravedad === 'critica'} />
      </svg>
    );
  };

  const fila = (a: AlertaOperacion) => (
    <li key={a.id} className="border-t border-neutral-100 first:border-t-0">
      <button type="button" onClick={() => abrir(a)} className="flex min-h-10 w-full items-center gap-2 rounded-control py-1 text-left transition hover:bg-neutral-50">
        <span aria-hidden="true" className="flex w-6 shrink-0 justify-center">
          {simbolo(a)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="sr-only">{`${GRAVEDAD[a.gravedad]}: `}</span>
          <span className="font-sans text-body-sm font-semibold text-neutral-900">{a.titulo}</span>
          <span className="font-sans text-body-sm text-neutral-600">{a.detalle}</span>
        </span>
        {a.momento && <span className="shrink-0 text-body-sm font-semibold tabular-nums text-critical-600">{a.momento}</span>}
        <ChevronRight className="size-4 shrink-0 text-neutral-500" aria-hidden="true" />
      </button>
    </li>
  );

  const seccion = (titulo: string, cuerpo: React.ReactNode, derecha?: React.ReactNode) => (
    // Como parte urgente le siguen los totales: la última sección conserva su separación.
    <section aria-label={titulo} className={`border-b border-neutral-200 px-3 py-2.5 ${parte === 'urgente' ? '' : 'last:border-b-0'}`}>
      <TituloGrupo derecha={derecha} className="min-h-6">
        {titulo}
      </TituloGrupo>
      <div className="mt-1">{cuerpo}</div>
    </section>
  );

  // Qué hay plegado, por clase de aviso.
  const enEspera = avisos.filter((a) => a.id.startsWith('espera-')).length;
  const ajustados = avisos.filter((a) => a.grupo === 'pedidos').length - enEspera;
  const bloqueos = avisos.filter((a) => a.grupo === 'vias').length;
  const detalleAvisos = [
    enEspera > 0 && `${enEspera} en espera de unidad`,
    ajustados > 0 && `${ajustados} ${ajustados === 1 ? 'justo de tiempo' : 'justos de tiempo'}`,
    bloqueos > 0 && `${bloqueos} ${bloqueos === 1 ? 'bloqueo' : 'bloqueos'}`,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div {...propsContenedor}>
      {parte !== 'resto' && (
        <>
      {seccion(
        'Averías activas',
        <>
          {!admision.admite && <p className="text-body-sm text-neutral-600">{admision.motivo}</p>}
          {averias.length === 0 ? (
            <p className="flex items-center gap-1.5 rounded-control bg-neutral-50 px-2.5 py-1.5 text-body-sm text-neutral-600">
              <Check aria-hidden="true" className="size-3.5 shrink-0 text-ok-700" />
              <span>{hayUrgentes ? 'Ninguna unidad averiada.' : 'Sin averías, stock bajo ni pedidos urgentes.'}</span>
            </p>
          ) : (
            <ul>{averias.map(fila)}</ul>
          )}
        </>,
        admision.admite && (
          <button type="button" onClick={() => onRegistrarAveria()} className="min-h-6 shrink-0 font-sans text-body-sm font-medium text-critical-600 hover:underline">
            + Registrar avería
          </button>
        ),
      )}
      {stock.length > 0 && seccion('Stock bajo', <ul>{stock.map(fila)}</ul>)}
      {criticos.length > 0 && seccion('Pedidos urgentes', <ul>{criticos.map(fila)}</ul>, <span className="text-body-sm text-neutral-600">tiempo restante</span>)}
        </>
      )}
      {parte !== 'urgente' && (
        <>
      {(cortes.length > 0 || admiteBloqueos) && (
        <section
          aria-label="Bloqueos activos"
          className={`border-b border-neutral-200 px-3 py-2.5 last:border-b-0 ${parte === 'resto' ? 'first:border-t' : ''}`}
        >
          <div className="flex min-h-6 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setBloqueosManual(!verBloqueos)}
              aria-expanded={verBloqueos}
              disabled={cortes.length === 0}
              className="flex min-h-6 flex-1 items-center justify-between gap-2 text-left disabled:cursor-default"
            >
              <span className="text-overline uppercase text-neutral-600">Bloqueos activos</span>
              <span className="flex items-center gap-1 text-body-sm tabular-nums text-neutral-600">
                {cortes.length}
                {cortes.length > 0 && (
                  <ChevronDown className={`size-3.5 transition-transform ${verBloqueos ? 'rotate-180' : ''}`} aria-hidden="true" />
                )}
              </span>
            </button>
            {admiteBloqueos && (
              <button type="button" onClick={registroBloqueo.abrir} className="min-h-6 shrink-0 font-sans text-body-sm font-medium text-critical-600 hover:underline">
                + Registrar bloqueo
              </button>
            )}
          </div>
          {cortes.length === 0 && <p className="mt-1 text-body-sm text-neutral-600">Ninguna vía bloqueada.</p>}
          {verBloqueos && cortes.length > 0 && (
            <ul className="mt-1">
              {cortes.map((b) => (
                <li key={b.id} className="border-t border-neutral-100 first:border-t-0">
                  <button type="button" onClick={() => onCentrar(b.punto)} title="Centrar en el mapa" className="flex min-h-10 w-full items-center gap-2 rounded-control py-1 text-left hover:bg-neutral-50">
                    <span aria-hidden="true" className="flex w-6 shrink-0 justify-center">
                      <SimboloBloqueo />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-body-sm font-semibold tabular-nums text-neutral-900">{b.titulo}</span>
                      <span className="text-body-sm tabular-nums text-neutral-600">{b.detalle}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {registroBloqueo.dialogo}
        </section>
      )}
      {avisos.length > 0 && (
        <section aria-label="Avisos" className={`px-3 py-2.5 ${parte === 'resto' ? 'first:border-t first:border-neutral-200' : ''}`}>
          <button type="button" onClick={() => setVerAvisos((v) => !v)} aria-expanded={verAvisos} className="flex min-h-6 w-full items-center justify-between gap-2 text-left">
            <span className="text-overline uppercase text-neutral-600">Avisos</span>
            <span className="flex items-center gap-1 text-body-sm tabular-nums text-neutral-600">
              {avisos.length}
              <ChevronDown className={`size-3.5 transition-transform ${verAvisos ? 'rotate-180' : ''}`} aria-hidden="true" />
            </span>
          </button>
          {verAvisos ? (
            <ul className="mt-1">{avisos.map(fila)}</ul>
          ) : (
            <p className="mt-1 text-body-sm text-neutral-600">{detalleAvisos}</p>
          )}
        </section>
      )}
        </>
      )}
    </div>
  );
};
