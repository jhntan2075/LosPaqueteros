import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Download, Printer, RefreshCw, Search, SearchX } from 'lucide-react';
import { UNIDADES } from '../../config/dominio';
import { usePlanEstable } from '../../hooks/usePlanEstable';
import { formatearDiaMes, formatearMiles } from '../../lib/formato';
import { cn } from '../../lib/clases';
import { proyectar, tramoOrtogonal, trazado } from '../../lib/malla';
import { COLOR_SEMAFORO, nivelDeOcupacion } from '../../lib/semaforo';
import type { PlanEstableApi, RutaPlanificadaApi } from '../../types/api';
import { MiniMapaMalla } from '../map/MiniMapaMalla';
import { COLOR_RUTA_PENDIENTE } from '../map/simbolos';
import { SimboloAlmacen, SimboloDestino } from '../pedidos/iconos';
import { BandaVeredicto } from '../simulacion/Tablero';
import { Aviso, Boton, EstadoVacio, Indicador, Insignia, Selector, TEXTO_TONO, Tarjeta, type Tono } from '../ui';
import {
  coincide,
  ejeTiempoPlan,
  etiquetaMargen,
  fecha,
  fraseRuta,
  hora,
  margenMinutos,
  nombreAlmacen,
  nombreUnidad,
  ocupacion,
  ORDENES_PLAN,
  ordenarRutas,
  peorMargen,
  resumirPlan,
  saleConEstePlan,
  textoMargenPlan,
  tonoMargen,
  ubicacionAlmacen,
  veredictoPlan,
  type OrdenPlan,
} from './lecturaPlan';

// Reporte de la última planificación estable (rúbrica 91.EvaSw G08 simulación del periodo, G09 cierre del día a
// día, G10 colapso): el plan vigente tras la última planificación que terminó sin colapso. Primero el veredicto
// (¿llegan a tiempo?), luego cuándo está cada unidad en la calle, a dónde va y, por unidad, sus entregas contadas
// en una frase. Es una foto: se pide al abrir y con "Actualizar", no con cada instantánea.

function exportarCsv(plan: PlanEstableApi) {
  const encabezado = ['Unidad', 'Tipo', 'Origen', 'Salida', 'Regreso', 'Km de la ruta', 'Carga', 'Capacidad', 'Orden', 'Pedido', 'Destino', 'Paquetes', 'Llegada estimada', 'Entregar antes de', 'Margen al llegar (min)'];
  const filas = plan.rutas.flatMap((ruta) =>
    ruta.paradas.map((p, i) => [
      ruta.unidad,
      UNIDADES[ruta.tipo].nombre,
      nombreAlmacen(ruta.almacenOrigen),
      fecha(ruta.salidaMs),
      fecha(ruta.regresoMs),
      ruta.distanciaKm,
      ruta.carga,
      ruta.capacidad,
      i + 1,
      p.pedido,
      `(${p.destino.x}; ${p.destino.y})`,
      p.cantidad,
      fecha(p.llegadaMs),
      fecha(p.horaLimiteMs),
      margenMinutos(p),
    ]),
  );
  const sinAsignar = plan.pedidosSinAsignar.map((codigo) => ['', '', '', '', '', '', '', '', '', codigo, '', '', 'Sin unidad asignada', '', '']);
  const csv = [encabezado, ...filas, ...sinAsignar].map((fila) => fila.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  enlace.download = `planificacion-${plan.ejecucionId}-${new Date(plan.instanteMs).toISOString().slice(0, 16).replace(':', '')}.csv`;
  enlace.click();
  URL.revokeObjectURL(enlace.href);
  return { nombre: enlace.download, filas: filas.length };
}

const FONDO_PARADA: Record<Tono, string> = {
  neutral: 'bg-neutral-500',
  primary: 'bg-primary-600',
  info: 'bg-info-600',
  ok: 'bg-ok-600',
  warn: 'bg-warn-500',
  critical: 'bg-critical-600',
};

const PIN: Record<Tono, string> = {
  neutral: COLOR_SEMAFORO.VACIO,
  primary: COLOR_SEMAFORO.VACIO,
  info: COLOR_SEMAFORO.VACIO,
  ok: COLOR_SEMAFORO.VERDE,
  warn: COLOR_SEMAFORO.AMBAR,
  critical: COLOR_SEMAFORO.ROJO,
};

/** ¿Cuándo está cada unidad en la calle? Mismo diagrama que el PDF: cada barra va de la salida al regreso, partida
 *  en el momento del plan (gris lo ya recorrido, azul lo que falta, como en el mapa) con las entregas numeradas. */
const LineaTiempoPlan: React.FC<{ plan: PlanEstableApi; rutas: RutaPlanificadaApi[]; onElegir: (unidad: string) => void }> = ({ plan, rutas, onElegir }) => {
  const { inicio, fin, marcas } = ejeTiempoPlan(plan);
  const total = Math.max(1, fin - inicio);
  const pct = (ms: number) => ((ms - inicio) / total) * 100;
  const pos = (ms: number) => `${pct(ms).toFixed(2)}%`;
  const alinear = (i: number) => (i === 0 ? 'translate-x-0' : i === marcas.length - 1 ? '-translate-x-full' : '-translate-x-1/2');
  const rejilla = (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {marcas.map((ms) => (
        <span key={ms} className="absolute inset-y-0 w-px bg-neutral-200" style={{ left: pos(ms) }} />
      ))}
      <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-neutral-900" style={{ left: pos(plan.instanteMs) }} />
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[4.5rem_1fr] gap-x-3">
        {/* Eje: momento del plan, fechas y horas. */}
        <span />
        <div className="relative h-11 text-caption tabular-nums">
          <span
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-control bg-inverso px-1.5 py-0.5 font-semibold text-sobre-inverso"
            style={{ left: `clamp(2.5rem, ${pos(plan.instanteMs)}, calc(100% - 2.5rem))` }}
          >
            Plan {hora(plan.instanteMs)}
          </span>
          {marcas.map((ms, i) => {
            const d = new Date(ms);
            const conFecha = i === 0 || (d.getHours() === 0 && d.getMinutes() === 0);
            return (
              <span key={ms} className={cn('absolute bottom-0 flex flex-col whitespace-nowrap leading-tight', alinear(i))} style={{ left: pos(ms) }}>
                <span className={cn('font-semibold text-neutral-900', !conFecha && 'invisible')}>{formatearDiaMes(d)}</span>
                <span className="text-neutral-600">{hora(ms)}</span>
              </span>
            );
          })}
        </div>
        {rutas.map((r, fila) => {
          const corte = Math.min(Math.max(plan.instanteMs, r.salidaMs), r.regresoMs);
          return (
            <React.Fragment key={r.unidad}>
              <button
                type="button"
                onClick={() => onElegir(r.unidad)}
                title={`Ver el detalle de ${r.unidad}`}
                className={cn('flex items-center px-1 text-left text-body-sm font-semibold tabular-nums text-primary-700 hover:underline', fila % 2 === 0 && 'bg-neutral-50')}
              >
                {r.unidad}
              </button>
              <div className={cn('relative h-8', fila % 2 === 0 && 'bg-neutral-50')} title={`${r.unidad}: sale ${fecha(r.salidaMs)}, regresa ${fecha(r.regresoMs)}`}>
                {rejilla}
                {corte > r.salidaMs && (
                  <div className="absolute top-2.5 h-3 bg-neutral-300" style={{ left: pos(r.salidaMs), width: `${(pct(corte) - pct(r.salidaMs)).toFixed(2)}%` }} />
                )}
                {r.regresoMs > corte && (
                  <div className="absolute top-2.5 h-3 bg-primary-600/35" style={{ left: pos(corte), width: `${Math.max(0.4, pct(r.regresoMs) - pct(corte)).toFixed(2)}%` }} />
                )}
                {r.paradas.map((p, i) => (
                  <span
                    key={`${p.pedido}-${i}`}
                    title={`Entrega ${i + 1}: ${p.pedido} a las ${fecha(p.llegadaMs)} · ${textoMargenPlan(margenMinutos(p))}`}
                    className={cn(
                      'absolute top-1.5 flex size-5 -translate-x-1/2 items-center justify-center rounded-full border-2 border-superficie text-caption font-semibold leading-none text-sobre-color',
                      FONDO_PARADA[tonoMargen(margenMinutos(p))],
                    )}
                    style={{ left: pos(p.llegadaMs) }}
                  >
                    {i + 1}
                  </span>
                ))}
              </div>
            </React.Fragment>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-neutral-700">
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-4 bg-neutral-300" /> Recorrido
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-4 bg-primary-600/35" /> Por recorrer
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-ok-600" /> A tiempo
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-warn-500" /> Justo (menos de 2 h)
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-critical-600" /> Tarde
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 w-0.5 bg-neutral-900" /> Momento del plan
        </li>
      </ul>
    </div>
  );
};

/** ¿A dónde van? Los destinos con el símbolo del mapa (color por margen) y la ruta de la unidad elegida. */
const MapaPlan: React.FC<{ rutas: RutaPlanificadaApi[]; elegida: string | null; onElegir: (unidad: string) => void }> = ({ rutas, elegida, onElegir }) => {
  const recorrido = (r: RutaPlanificadaApi) => {
    const origen = ubicacionAlmacen(r.almacenOrigen);
    const nodos = [...(origen ? [origen] : []), ...r.paradas.map((p) => p.destino)];
    return nodos.slice(1).flatMap((n, i) => tramoOrtogonal(nodos[i], n));
  };
  const origenes = [...new Set(rutas.map((r) => r.almacenOrigen))];
  return (
    <div className="my-auto flex w-full justify-center">
      <div className="w-full max-w-[520px] overflow-hidden rounded-card border border-neutral-200 bg-neutral-100">
        <MiniMapaMalla margen={22} etiqueta={`Mapa con los destinos de ${rutas.length} unidades`}>
          {(vista) => (
            <svg className="absolute inset-0 h-full w-full overflow-visible">
              {rutas.map((r) => {
                const activa = r.unidad === elegida;
                return (
                  <path
                    key={r.unidad}
                    d={trazado(vista, recorrido(r))}
                    fill="none"
                    stroke={activa ? undefined : COLOR_RUTA_PENDIENTE}
                    strokeWidth={activa ? 3 : 1.5}
                    strokeDasharray={activa ? undefined : '4 4'}
                    opacity={elegida && !activa ? 0.35 : 0.9}
                    className={activa ? 'stroke-primary-600' : undefined}
                  />
                );
              })}
              {origenes.map((id) => {
                const u = ubicacionAlmacen(id);
                if (!u) return null;
                const p = proyectar(vista, u);
                return <SimboloAlmacen key={id} almacen={id} x={p.x} y={p.y} escala={0.8} />;
              })}
              {rutas.flatMap((r) =>
                r.paradas.map((parada, i) => {
                  const p = proyectar(vista, parada.destino);
                  const tono = tonoMargen(margenMinutos(parada));
                  return (
                    <g
                      key={`${r.unidad}-${parada.pedido}-${i}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${r.unidad}, entrega ${i + 1}: ${parada.pedido} en (${parada.destino.x}, ${parada.destino.y})`}
                      className="cursor-pointer focus:outline-none"
                      opacity={elegida && r.unidad !== elegida ? 0.45 : 1}
                      onClick={() => onElegir(r.unidad)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onElegir(r.unidad);
                        }
                      }}
                    >
                      <title>{`${r.unidad} · entrega ${i + 1}: ${parada.pedido} en (${parada.destino.x}, ${parada.destino.y}) · ${textoMargenPlan(margenMinutos(parada))}`}</title>
                      <SimboloDestino color={PIN[tono]} critico={tono === 'critical'} x={p.x} y={p.y} />
                    </g>
                  );
                }),
              )}
            </svg>
          )}
        </MiniMapaMalla>
      </div>
    </div>
  );
};

/** Una unidad: resumen siempre visible y, al abrirla, la frase y la tabla de sus entregas. */
const TarjetaUnidad: React.FC<{ ruta: RutaPlanificadaApi; plan: PlanEstableApi; abierta: boolean; resaltada: boolean; onAlternar: () => void }> = ({
  ruta,
  plan,
  abierta,
  resaltada,
  onAlternar,
}) => {
  const idDetalle = `detalle-${ruta.unidad}`;
  const porcentaje = ocupacion(ruta);
  const peor = peorMargen(ruta);
  return (
    <article
      id={`unidad-${ruta.unidad}`}
      className={cn(
        'scroll-mt-4 overflow-hidden rounded-card border bg-superficie transition-shadow',
        abierta ? 'border-primary-100' : 'border-neutral-200',
        resaltada && 'ring-2 ring-primary-600/50',
      )}
    >
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={abierta}
        aria-controls={idDetalle}
        className="grid w-full grid-cols-[1rem_1fr_auto] items-center gap-x-3 gap-y-1.5 px-4 py-3 text-left hover:bg-neutral-50 md:grid-cols-[1rem_12rem_1fr_11rem_4rem]"
      >
        <ChevronRight aria-hidden="true" className={cn('size-4 text-neutral-500 motion-safe:transition-transform', abierta && 'rotate-90')} />
        <span className="flex flex-col">
          <span className="text-body font-semibold text-neutral-900">{nombreUnidad(ruta)}</span>
          <span className="flex items-center gap-1.5 text-caption text-neutral-600">
            {ruta.paradas.length} {ruta.paradas.length === 1 ? 'entrega' : 'entregas'}
            <Insignia tono={tonoMargen(peor)}>{etiquetaMargen(peor)}</Insignia>
          </span>
        </span>
        <span className="col-span-2 col-start-2 text-body-sm text-neutral-700 md:col-span-1 md:col-start-auto">
          {nombreAlmacen(ruta.almacenOrigen)} · sale {hora(ruta.salidaMs)} → regresa {hora(ruta.regresoMs)}
          {!saleConEstePlan(ruta, plan) && <span className="text-neutral-600"> (ya en camino)</span>}
        </span>
        <span className="col-span-2 col-start-2 flex flex-col gap-1 text-caption text-neutral-700 md:col-span-1 md:col-start-auto" aria-label={`Carga ${ruta.carga} de ${ruta.capacidad} paquetes, ${porcentaje} %`}>
          <span className="tabular-nums">
            Carga <b className="font-semibold">{ruta.carga}/{ruta.capacidad}</b> · {porcentaje} %
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
            <span className="block h-full rounded-full" style={{ width: `${porcentaje}%`, background: COLOR_SEMAFORO[nivelDeOcupacion(ruta.carga, ruta.capacidad)] }} />
          </span>
        </span>
        <span className="row-start-1 col-start-3 text-right text-body font-semibold tabular-nums text-neutral-900 md:col-start-auto md:row-start-auto">{ruta.distanciaKm} km</span>
      </button>
      {abierta && (
        <div id={idDetalle} className="border-t border-neutral-200 bg-neutral-50 px-4 pb-4 pt-3">
          <p className="mb-3 rounded-card border border-dashed border-neutral-300 bg-superficie px-3 py-2.5 text-body-sm text-neutral-900 text-pretty">{fraseRuta(ruta, plan)}</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-body-sm tabular-nums text-neutral-900">
              <caption className="sr-only">Paradas de {ruta.unidad}</caption>
              <thead className="text-overline uppercase text-neutral-600">
                <tr className="border-b border-neutral-200">
                  <th className="px-2 py-1.5 font-semibold">N.º</th>
                  <th className="px-2 py-1.5 font-semibold">Pedido</th>
                  <th className="px-2 py-1.5 font-semibold">Destino</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Paq.</th>
                  <th className="px-2 py-1.5 font-semibold">Llega</th>
                  <th className="px-2 py-1.5 font-semibold">Entregar antes de</th>
                  <th className="px-2 py-1.5 font-semibold">Margen</th>
                </tr>
              </thead>
              <tbody>
                {ruta.paradas.map((p, i) => {
                  const margen = margenMinutos(p);
                  return (
                    <tr key={`${p.pedido}-${i}`} className="border-b border-neutral-100 last:border-0">
                      <td className="px-2 py-2">{i + 1}</td>
                      <td className="px-2 py-2 font-semibold">{p.pedido}</td>
                      <td className="px-2 py-2">
                        ({p.destino.x}, {p.destino.y})
                      </td>
                      <td className="px-2 py-2 text-right">{p.cantidad}</td>
                      <td className="px-2 py-2">{fecha(p.llegadaMs)}</td>
                      <td className="px-2 py-2">{fecha(p.horaLimiteMs)}</td>
                      <td className="px-2 py-2">
                        <Insignia tono={tonoMargen(margen)}>{textoMargenPlan(margen)}</Insignia>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </article>
  );
};

/** Desplaza solo el contenedor con scroll más cercano lo mínimo necesario para hacer visible la unidad elegida. */
function desplazarUnidadAVista(elemento: HTMLElement) {
  const margen = 16;
  const behavior: ScrollBehavior =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  let padre = elemento.parentElement;
  while (padre) {
    const estilo = window.getComputedStyle(padre);
    const esDesplazable = (estilo.overflowY === 'auto' || estilo.overflowY === 'scroll') && padre.scrollHeight > padre.clientHeight;
    if (esDesplazable) {
      const cajaEl = elemento.getBoundingClientRect();
      const cajaPadre = padre.getBoundingClientRect();
      if (cajaEl.top < cajaPadre.top + margen) {
        padre.scrollBy?.({ top: cajaEl.top - cajaPadre.top - margen, behavior });
      } else if (cajaEl.bottom > cajaPadre.bottom - margen) {
        const ajuste =
          cajaEl.height > cajaPadre.height - margen * 2 ? cajaEl.top - cajaPadre.top - margen : cajaEl.bottom - cajaPadre.bottom + margen;
        padre.scrollBy?.({ top: ajuste, behavior });
      }
      return;
    }
    padre = padre.parentElement;
  }
  elemento.scrollIntoView?.({ behavior, block: 'nearest' });
}

interface ReportePlanificacionProps {
  ejecucionId: string;
  /** Muestra "Actualizar": en el día a día el plan cambia con cada salto Sa. */
  actualizable?: boolean;
  /** false cuando el contenedor (diálogo o pestaña) ya muestra el título "Última planificación estable". */
  conTitulo?: boolean;
}

export const ReportePlanificacion: React.FC<ReportePlanificacionProps> = ({ ejecucionId, actualizable = false, conTitulo = true }) => {
  const { plan, cargando, error, sinPlan, recargar } = usePlanEstable(ejecucionId);
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState<OrdenPlan>('salida');
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  const [resaltada, setResaltada] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const refBuscar = useRef<HTMLInputElement>(null);

  // Atajo «/» para buscar (heurística 7: aceleradores para quien ya conoce la pantalla).
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const escribiendo = e.target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName);
      if (e.key === '/' && !escribiendo && refBuscar.current) {
        e.preventDefault();
        refBuscar.current.focus();
      }
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, []);

  const rutasVisibles = useMemo(() => (plan ? ordenarRutas(plan.rutas, orden).filter((r) => coincide(r, busqueda)) : []), [plan, orden, busqueda]);

  if (cargando && !plan) return <p className="p-6 text-body text-neutral-600">Cargando la última planificación…</p>;
  if (sinPlan)
    return (
      <p className="p-6 text-body text-neutral-600">
        Esta ejecución todavía no planificó: el primer plan se genera en el primer salto del planificador (Sa).
      </p>
    );
  if (error || !plan)
    return (
      <div className="p-6">
        <Aviso
          tono="critical"
          role="alert"
          accion={
            <Boton variante="secundario" tamano="sm" icono={RefreshCw} onClick={recargar}>
              Reintentar
            </Boton>
          }
        >
          No se pudo obtener la planificación: {error ?? 'sin respuesta'}
        </Aviso>
      </div>
    );

  const resumen = resumirPlan(plan);
  const veredicto = veredictoPlan(resumen);
  const todasAbiertas = plan.rutas.length > 0 && plan.rutas.every((r) => abiertas.has(r.unidad));

  const alternar = (unidad: string) =>
    setAbiertas((previo) => {
      const siguiente = new Set(previo);
      if (siguiente.has(unidad)) siguiente.delete(unidad);
      else siguiente.add(unidad);
      return siguiente;
    });

  /** Desde la línea de tiempo o el mapa: abre la unidad, la lleva a la vista sin mover el marco exterior y la resalta un momento. */
  const elegir = (unidad: string) => {
    setBusqueda('');
    setAbiertas((previo) => new Set(previo).add(unidad));
    setResaltada(unidad);
    window.setTimeout(() => {
      const el = document.getElementById(`unidad-${unidad}`);
      if (el) desplazarUnidadAVista(el);
    }, 0);
    window.setTimeout(() => setResaltada((actual) => (actual === unidad ? null : actual)), 1600);
  };

  const exportar = () => {
    const { nombre, filas } = exportarCsv(plan);
    setAviso(`Se descargó ${nombre} (${filas} ${filas === 1 ? 'entrega' : 'entregas'}).`);
  };

  return (
    <section aria-label="Última planificación estable" data-imprimible className="flex flex-col gap-5 p-4 sm:p-6 print:block print:space-y-5 print:p-0">
      <header className={cn('flex flex-wrap gap-3', conTitulo ? 'items-start' : 'items-center')}>
        <div className="flex flex-col gap-1">
          <h2 className={cn('text-title-sm text-neutral-900', !conTitulo && 'hidden print:block')}>Última planificación estable</h2>
          <p className="text-body-sm tabular-nums text-neutral-600">
            Planificada el {fecha(plan.instanteMs)} (reloj simulado) · Ta {formatearMiles(plan.tiempoComputoMs)} ms
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2" data-no-imprimir>
          {actualizable && (
            <Boton variante="secundario" tamano="sm" icono={RefreshCw} onClick={recargar} disabled={cargando}>
              Actualizar
            </Boton>
          )}
          <Boton variante="secundario" tamano="sm" icono={Download} onClick={exportar}>
            Exportar CSV
          </Boton>
          <Boton variante="secundario" tamano="sm" icono={Printer} onClick={() => window.print()}>
            Imprimir
          </Boton>
        </div>
      </header>

      {aviso && (
        <Aviso tono="ok" role="status" onCerrar={() => setAviso(null)} etiquetaCerrar="Cerrar aviso de descarga">
          {aviso}
        </Aviso>
      )}

      {plan.colapso && (
        <Aviso tono="critical" role="status">
          <span className="text-neutral-900">
            <strong className="font-semibold text-critical-600">Plan anterior al colapso.</strong> La operación colapsó el {fecha(plan.colapso.instanteMs)}: el
            pedido <strong className="font-semibold">{plan.colapso.pedido}</strong> no se podía entregar a tiempo. Este es el último plan que se cumplía.
          </span>
        </Aviso>
      )}

      <BandaVeredicto tono={veredicto.tono} frase={veredicto.frase} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador
          className="bg-superficie"
          etiqueta="Unidades en ruta"
          valor={plan.rutas.length}
          detalle={`${resumen.salenConEstePlan} salen con este plan · ${resumen.paradas} ${resumen.paradas === 1 ? 'entrega' : 'entregas'}`}
        />
        <Indicador className="bg-superficie" etiqueta="Paquetes en camino" valor={formatearMiles(resumen.paquetes)} detalle={`entre ${plan.rutas.length} unidades`} />
        <Indicador className="bg-superficie" etiqueta="Km por recorrer" valor={`${formatearMiles(resumen.km)} km`} detalle="suma de las rutas, ida y vuelta" />
        <Indicador
          className="bg-superficie"
          etiqueta="Pedidos sin unidad"
          valor={plan.pedidosSinAsignar.length}
          tono={plan.pedidosSinAsignar.length ? 'critical' : 'ok'}
          detalle={plan.pedidosSinAsignar.length === 0 ? 'Todos tienen quién los lleve' : 'Entran en la próxima planificación'}
        />
      </div>

      {plan.rutas.length > 0 && (
        <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] print:grid-cols-1">
          <Tarjeta className="h-full" cuerpoClassName="flex flex-1 flex-col gap-3 p-4">
            <div>
              <h3 className="text-title-sm text-neutral-900">¿Cuándo está cada unidad en la calle?</h3>
              <p className="text-body-sm text-neutral-600">
                De la salida al regreso de cada unidad; los números son sus entregas, en el orden de su tabla de paradas.
              </p>
            </div>
            <LineaTiempoPlan plan={plan} rutas={ordenarRutas(plan.rutas, 'salida')} onElegir={elegir} />
          </Tarjeta>
          <Tarjeta className="h-full" cuerpoClassName="flex flex-1 flex-col gap-3 p-4">
            <div>
              <h3 className="text-title-sm text-neutral-900">¿A dónde van?</h3>
              <p className="text-body-sm text-neutral-600">Destinos en la ciudad con los símbolos del mapa. Elige un destino para ver la ruta de su unidad.</p>
            </div>
            <MapaPlan rutas={plan.rutas} elegida={resaltada ?? (abiertas.size === 1 ? [...abiertas][0] : null)} onElegir={elegir} />
          </Tarjeta>
        </div>
      )}

      {plan.rutas.length === 0 ? (
        <p className="text-body text-neutral-600">El plan no deja entregas pendientes: todas las unidades terminaron sus rutas.</p>
      ) : (
        <section aria-labelledby="titulo-unidades" className="flex flex-col gap-3">
          <h3 id="titulo-unidades" className="text-title-sm text-neutral-900">
            Detalle por unidad
          </h3>
          <div className="flex flex-wrap items-center gap-2" data-no-imprimir>
            <label className="relative min-w-[220px] flex-1">
              <span className="sr-only">Buscar unidad o pedido</span>
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-neutral-500" />
              <input
                ref={refBuscar}
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setBusqueda('');
                }}
                placeholder="Buscar unidad (A-05) o pedido (P-3006789) · atajo /"
                className="h-9 w-full rounded-control border border-neutral-200 bg-superficie pl-8 pr-3 text-body-sm text-neutral-900 placeholder:text-neutral-500"
              />
            </label>
            <label className="flex items-center gap-2 text-body-sm text-neutral-600">
              Ordenar por
              <Selector value={orden} onChange={(e) => setOrden(e.target.value as OrdenPlan)} className="h-9 w-auto">
                {ORDENES_PLAN.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.etiqueta}
                  </option>
                ))}
              </Selector>
            </label>
            <Boton variante="secundario" tamano="sm" onClick={() => setAbiertas(todasAbiertas ? new Set() : new Set(plan.rutas.map((r) => r.unidad)))}>
              {todasAbiertas ? 'Cerrar todas' : 'Abrir todas'}
            </Boton>
          </div>
          <p aria-live="polite" className="text-body-sm text-neutral-600">
            {busqueda.trim() ? `Mostrando ${rutasVisibles.length} de ${plan.rutas.length} unidades` : ''}
          </p>
          {rutasVisibles.length === 0 ? (
            <EstadoVacio
              icono={SearchX}
              titulo={`Ninguna unidad ni pedido coincide con «${busqueda.trim()}»`}
              descripcion="Revisa el código, por ejemplo A-05 o P-3006789."
              accion={
                <Boton variante="secundario" tamano="sm" onClick={() => setBusqueda('')}>
                  Limpiar búsqueda
                </Boton>
              }
              className="rounded-card border border-dashed border-neutral-300"
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              {rutasVisibles.map((ruta) => (
                <TarjetaUnidad
                  key={ruta.unidad}
                  ruta={ruta}
                  plan={plan}
                  abierta={abiertas.has(ruta.unidad)}
                  resaltada={resaltada === ruta.unidad}
                  onAlternar={() => alternar(ruta.unidad)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {plan.pedidosSinAsignar.length > 0 && (
        <p className="text-body-sm text-neutral-600">
          <span className="font-medium text-neutral-900">Sin unidad asignada:</span> {plan.pedidosSinAsignar.join(', ')}
        </p>
      )}

      <Tarjeta cuerpoClassName="grid grid-cols-1 gap-3 p-4 text-body-sm sm:grid-cols-2">
        <div>
          <p className="font-semibold text-neutral-900">Carga de la unidad</p>
          <p className="text-neutral-700">
            <b className={TEXTO_TONO.ok}>Verde</b> por debajo del umbral ámbar · <b className={TEXTO_TONO.warn}>ámbar</b> se va llenando ·{' '}
            <b className={TEXTO_TONO.critical}>rojo</b> va casi lleno (los mismos rangos de la corrida).
          </p>
        </div>
        <div>
          <p className="font-semibold text-neutral-900">Margen de la entrega</p>
          <p className="text-neutral-700">
            <b className={TEXTO_TONO.ok}>Verde</b> llega con holgura · <b className={TEXTO_TONO.warn}>ámbar</b> llega justo (&lt; 2 h de margen; en el mapa sigue los umbrales de la corrida) ·{' '}
            <b className={TEXTO_TONO.critical}>rojo</b> llegaría después de su plazo.
          </p>
        </div>
      </Tarjeta>
    </section>
  );
};
