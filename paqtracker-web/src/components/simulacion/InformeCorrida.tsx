import React, { useEffect, useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  Clock,
  FileDown,
  LineChart,
  Package,
  PackageCheck,
  Route,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { ReportePlanificacion } from '../reporte/ReportePlanificacion';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { descargarInformePdf } from '../../lib/informePdf';
import { formatearMiles, formatearPorcentaje } from '../../lib/formato';
import { clienteApi } from '../../services/clienteApi';
import type { DatosOperacion } from '../../types/operacion';
import type { AlmacenCierreApi, EjecucionApi, InformeEjecucionApi, PuntoPlanificacionApi } from '../../types/api';
import type { EstadoCorrida } from '../../types/simulacion';
import { DialogoConfirmacion } from '../modals/DialogoConfirmacion';
import { Boton, EncabezadoPagina, EstadoVacio, Insignia, Pestanas, Tarjeta } from '../ui';
import { ESTADO_CORRIDA } from './estadoCorrida';
import { DonaPedidos, GraficoBarras, GraficoLineas, MarcaLeyenda } from './Graficos';
import { planParaPdf } from './planParaPdf';
import { extrasInformeBackend } from './datosInformeBackend';
import {
  construirSeccionesInforme,
  contextoInforme,
  esFilaSemaforo,
  textoEscenario,
  tramosPedidos,
  veredictoInforme,
  type FilaInforme,
} from './seccionesInforme';
import { AvisoErrorPdf, BandaVeredicto, BarrasSemaforos, CifrasTablero, FilasTablero, SeccionTablero } from './Tablero';
import { barraHolgura, barrasRangos } from './textoRangos';
import { cn } from '../../lib/clases';

/** Historial por planificación para los gráficos y el PDF: [] si la corrida ya no está en memoria (guardada). */
async function pedirPlanificaciones(id: string): Promise<PuntoPlanificacionApi[]> {
  try {
    const puntos = await clienteApi.planificaciones(id);
    return Array.isArray(puntos) ? puntos : [];
  } catch {
    return [];
  }
}

/** Métricas operativas agregadas del backend (tiempo medio, costo, flota y almacenes al cierre). */
async function pedirInformeBackend(id: string): Promise<InformeEjecucionApi | null> {
  try {
    const fn = (clienteApi as { informe?: (ejecucionId: string) => Promise<InformeEjecucionApi> }).informe;
    if (typeof fn !== 'function') return null;
    return await fn(id);
  } catch {
    return null;
  }
}

const duracionMin = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`;

const TONO_ALMACEN: Record<NonNullable<AlmacenCierreApi['nivel']>, string> = {
  VERDE: 'bg-ok-600',
  AMBAR: 'bg-warn-500',
  ROJO: 'bg-critical-600',
};

/** Mismas filas que el informe en pantalla, para que el PDF audite exactamente lo que se ve. */
function rotuloDeEstado(estado: EstadoCorrida, fueraDePlazo: number): string {
  if (estado === 'COLAPSO') return 'COLAPSO';
  if (estado === 'COMPLETADA') return fueraDePlazo > 0 ? 'CON ATRASOS' : 'CUMPLIDA';
  if (estado === 'DETENIDA') return 'DETENIDA';
  return 'EN CURSO';
}

async function exportarPdf(ejecucion: EjecucionApi, estado: EstadoCorrida, datos: DatosOperacion, planificaciones: PuntoPlanificacionApi[]) {
  const secciones = construirSeccionesInforme(ejecucion, estado, datos);
  const aPdf = (filas: FilaInforme[]) => filas.map((f) => ({ etiqueta: f.etiqueta, valor: f.valor, critico: f.tono === 'critical' }));
  const indicador = (etiqueta: string) => ({ etiqueta, valor: secciones.indicadores.find((f) => f.etiqueta === etiqueta)?.valor ?? '-' });
  const veredicto = veredictoInforme(ejecucion, estado, datos);
  const { plan, errorPlan } = await planParaPdf(ejecucion.id);
  const extras = await extrasInformeBackend(ejecucion.id, plan?.pedidosSinAsignar.length ?? 0);
  await descargarInformePdf({
    ejecucionId: ejecucion.id,
    escenario: textoEscenario(ejecucion),
    estado: ESTADO_CORRIDA[estado].texto,
    parcial: estado === 'EJECUCION' || estado === 'PAUSADA',
    rotuloVeredicto: rotuloDeEstado(estado, datos.resumen.fueraDePlazo),
    titular: veredicto.frase,
    tonoTitular: veredicto.tono,
    contexto: Object.values(contextoInforme(ejecucion, datos)).join(' · '),
    kpis: [indicador('Pedidos'), indicador('Entregados'), indicador('Cumplimiento en plazo'), indicador('Distancia recorrida')],
    reparto: tramosPedidos(datos).map((t) => ({ nombre: t.nombre, cantidad: t.cantidad, tono: t.tono })),
    planificaciones,
    resultado: aPdf([{ etiqueta: 'Cómo terminó', valor: veredicto.frase, tono: veredicto.tono }, ...secciones.resultado]),
    indicadores: aPdf(secciones.indicadores),
    parametros: aPdf(secciones.parametros),
    semaforos: ejecucion.rangosSemaforo
      ? barrasRangos(ejecucion.rangosSemaforo)
      : ejecucion.parametros
        ? [barraHolgura(ejecucion.parametros.fraccionSemaforoRojo, ejecucion.parametros.fraccionSemaforoAmbar)]
        : undefined,
    plan,
    errorPlan,
    colapso: estado === 'COLAPSO',
    ...extras,
  });
}

// Informe de la corrida (SI-05). Pestaña Resumen: primero cómo terminó, en una frase; luego los indicadores y el
// reparto de los pedidos; después cómo se comportó la operación en el tiempo y cuánto tardó el planificador; abajo,
// el resultado y los parámetros, con los semáforos como barras. Pestaña Última planificación estable: el plan con
// el que cerró. Las dos pestañas viven en la URL (#resumen / #planificacion), así "atrás" las recorre (H3).

const ICONO_INDICADOR: Record<string, LucideIcon> = {
  Pedidos: Package,
  Entregados: PackageCheck,
  'Cumplimiento en plazo': CheckCircle2,
  'Fuera de plazo': TriangleAlert,
  'En espera al cierre': Clock,
  'Distancia recorrida': Route,
};

const DETALLE_REPARTO: Record<string, string> = {
  'entregados a tiempo': 'llegaron antes de que venciera su plazo',
  'fuera de plazo': 'llegaron después de que venciera su plazo',
  'en ruta': 'iban en una unidad cuando terminó la corrida',
  'en espera': 'aún no tenían unidad asignada',
};

interface InformeCorridaProps {
  ejecucion: EjecucionApi;
  estado: EstadoCorrida;
  onVolverACorrida: () => void;
  onNuevaCorrida: () => void;
}

type VistaInforme = 'resumen' | 'planificacion';

const HASH: Record<VistaInforme, string> = { resumen: '#resumen', planificacion: '#planificacion' };
const vistaDelHash = (): VistaInforme => (typeof window !== 'undefined' && window.location.hash === HASH.planificacion ? 'planificacion' : 'resumen');

export const InformeCorrida: React.FC<InformeCorridaProps> = ({ ejecucion, estado, onVolverACorrida, onNuevaCorrida }) => {
  const datos = useDatosOperacion();
  const [vista, setVistaEstado] = useState<VistaInforme>(vistaDelHash);
  const [exportando, setExportando] = useState(false);
  const [errorExportar, setErrorExportar] = useState<unknown>(null);
  const [confirmandoNueva, setConfirmandoNueva] = useState(false);
  const [planificaciones, setPlanificaciones] = useState<PuntoPlanificacionApi[] | null>(null);
  const [informe, setInforme] = useState<InformeEjecucionApi | null>(null);

  useEffect(() => {
    let vigente = true;
    pedirPlanificaciones(ejecucion.id).then((p) => vigente && setPlanificaciones(p));
    pedirInformeBackend(ejecucion.id).then((inf) => vigente && setInforme(inf));
    return () => {
      vigente = false;
    };
  }, [ejecucion.id]);

  // El botón "atrás" del navegador cambia de pestaña (H3: salida clara).
  useEffect(() => {
    const alCambiar = () => setVistaEstado(vistaDelHash());
    window.addEventListener('popstate', alCambiar);
    return () => window.removeEventListener('popstate', alCambiar);
  }, []);

  const setVista = (v: VistaInforme) => {
    setVistaEstado(v);
    if (window.location.hash !== HASH[v]) window.history.pushState(null, '', HASH[v]);
  };

  const colapso = estado === 'COLAPSO';
  const estadoCorrida = ESTADO_CORRIDA[estado];
  const secciones = construirSeccionesInforme(ejecucion, estado, datos);
  const veredicto = veredictoInforme(ejecucion, estado, datos);
  const contexto = contextoInforme(ejecucion, datos);
  const semaforos = ejecucion.rangosSemaforo
    ? barrasRangos(ejecucion.rangosSemaforo)
    : ejecucion.parametros
      ? [barraHolgura(ejecucion.parametros.fraccionSemaforoRojo, ejecucion.parametros.fraccionSemaforoAmbar)]
      : [];
  const { resumen, indicadores } = datos;
  const diasSimulados = Math.max(1, datos.transcurridoSimuladoMs / 86_400_000);
  const metricasInf = informe?.metricas;
  const pctEntregados = resumen.total ? formatearPorcentaje((resumen.entregados / resumen.total) * 100) : '';
  const detalleIndicador: Record<string, string> = {
    Pedidos:
      metricasInf && metricasInf.productosEntregados > 0
        ? `${formatearMiles(metricasInf.productosEntregados)} paquetes`
        : resumen.enRuta > 0
          ? `${formatearMiles(resumen.entregados)} entreg. · ${formatearMiles(resumen.enRuta)} ruta`
          : 'recibidos en la corrida',
    Entregados:
      resumen.enRuta > 0
        ? `${pctEntregados}${pctEntregados ? ' · ' : ''}${formatearMiles(resumen.enRuta)} en ruta`
        : pctEntregados
          ? `${pctEntregados} de recibidos`
          : '',
    'Cumplimiento en plazo': resumen.fueraDePlazo ? `${formatearMiles(resumen.fueraDePlazo)} llegaron tarde` : 'ningún pedido llegó tarde',
    'Fuera de plazo':
      resumen.fueraDePlazo > 0 && metricasInf && metricasInf.retrasoTotalMin > 0
        ? `retraso ${duracionMin(metricasInf.retrasoTotalMin)}`
        : resumen.fueraDePlazo === 0
          ? 'sin entregas tardías'
          : 'después del límite',
    'En espera al cierre': resumen.enEspera === 0 ? 'todos asignados' : 'sin unidad asignada',
    'Distancia recorrida': `≈ ${formatearMiles(Math.round(indicadores.distanciaTotalKm / diasSimulados))} km / día`,
  };
  const tonoIndicador = (f: FilaInforme) =>
    f.tono ?? (f.etiqueta === 'Cumplimiento en plazo' && resumen.fueraDePlazo === 0 && resumen.entregados > 0 ? 'ok' : undefined);

  const filasDesempeno: FilaInforme[] = metricasInf
    ? [
        {
          etiqueta: 'Tiempo medio de entrega',
          valor:
            (metricasInf.pedidosEntregados ?? metricasInf.entregas) === 0
              ? 'Sin entregas aún'
              : duracionMin(metricasInf.tiempoPromedioEntregaMin ?? 0),
        },
        { etiqueta: 'Costo de operación', valor: formatearMiles(Math.round(metricasInf.costoTotal)) },
        { etiqueta: 'Pico en ruta', valor: `${formatearMiles(metricasInf.picoUnidades)} unidades simultáneas` },
        {
          etiqueta: 'Averías atendidas',
          valor: `${formatearMiles(metricasInf.averiasAtendidas)}${(metricasInf.unidadesAveriadas ?? 0) > 0 ? ` (${metricasInf.unidadesAveriadas} al cierre)` : ''}`,
          tono: (metricasInf.unidadesAveriadas ?? 0) > 0 ? 'warn' : undefined,
        },
      ]
    : [];
  const usoFlota = metricasInf
    ? [
        { tipo: 'Autos', rutas: metricasInf.usoAutos, unidades: ejecucion.flota.autos },
        { tipo: 'Motos', rutas: metricasInf.usoMotos, unidades: ejecucion.flota.motos },
        { tipo: 'Bicicletas', rutas: metricasInf.usoBicicletas, unidades: ejecucion.flota.bicicletas },
      ]
    : [];
  const maxRutasFlota = Math.max(1, ...usoFlota.map((u) => u.rutas));

  const exportar = () => {
    setExportando(true);
    setErrorExportar(null);
    exportarPdf(ejecucion, estado, datos, planificaciones ?? [])
      .catch((e: unknown) => setErrorExportar(e ?? new Error('PDF')))
      .finally(() => setExportando(false));
  };

  const hayHistorial = !!planificaciones && planificaciones.length > 1;
  const sinHistorial = (
    <EstadoVacio
      icono={LineChart}
      titulo="Sin detalle por planificación"
      descripcion="Esta corrida ya no está en memoria del servidor (se guardó solo su resultado). Las corridas que veas al terminar sí lo muestran."
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EncabezadoPagina
        titulo="Informe de la corrida"
        volver={{ texto: 'Volver a la corrida', onClick: onVolverACorrida }}
        estado={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-control border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-caption font-medium text-neutral-700"
              title="Identificador de la corrida"
            >
              {ejecucion.id}
            </span>
            <Insignia tamano="md" tono={estadoCorrida.tono} punto={estadoCorrida.punto} contorno={estadoCorrida.contorno}>
              {estadoCorrida.texto}
            </Insignia>
          </div>
        }
        acciones={
          <>
            <Boton variante="secundario" icono={FileDown} onClick={exportar} cargando={exportando} title="Descarga un PDF con el resumen y la última planificación">
              {exportando ? 'Generando PDF…' : 'Exportar informe (PDF)'}
            </Boton>
            <Boton variante="primario" onClick={() => setConfirmandoNueva(true)}>
              Nueva corrida
            </Boton>
          </>
        }
      />

      <div className="shrink-0 border-b border-neutral-200 bg-superficie px-4 sm:px-6">
        <Pestanas
          etiqueta="Contenido del informe"
          activa={vista}
          onCambiar={setVista}
          className="mx-auto max-w-6xl border-b-0"
          opciones={[
            { id: 'resumen', etiqueta: 'Resumen' },
            { id: 'planificacion', etiqueta: colapso ? 'Última planificación estable (antes del colapso)' : 'Última planificación estable' },
          ]}
        />
      </div>

      {errorExportar !== null && (
        <div className="shrink-0 bg-superficie px-4 pt-3 sm:px-6">
          <AvisoErrorPdf error={errorExportar} onReintentar={exportar} onCerrar={() => setErrorExportar(null)} className="mx-auto max-w-6xl" />
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto bg-superficie" role="tabpanel">
        <div className="mx-auto w-full max-w-6xl">
          {vista === 'planificacion' ? (
            <ReportePlanificacion ejecucionId={ejecucion.id} conTitulo={false} />
          ) : (
            <div className="flex flex-col gap-5 p-4 sm:p-6">
              <BandaVeredicto
                tono={veredicto.tono}
                frase={veredicto.frase}
                detalle={
                  <>
                    <span className="font-semibold text-neutral-900">{contexto.escenario}</span>
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarRange className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">{contexto.periodo}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Timer className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">{contexto.ejecucion}</span>
                    </span>
                  </>
                }
              >
                {informe?.colapso && (
                  <dl
                    aria-label="Colapso logístico"
                    className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 border-t border-critical-600/20 pt-3 text-body-sm sm:grid-cols-2 lg:grid-cols-3"
                  >
                    <div className="flex gap-2">
                      <dt className="text-neutral-600">Causa</dt>
                      <dd className="font-medium text-neutral-900">
                        {informe.colapso.causa === 'ENTREGA_TARDIA' ? 'Entrega fuera de plazo' : 'Plazo vencido sin despacho'}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="text-neutral-600">Pedido</dt>
                      <dd className="font-medium tabular-nums text-neutral-900">{informe.colapso.pedido}</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="text-neutral-600">Unidad</dt>
                      <dd className="font-medium tabular-nums text-neutral-900">{informe.colapso.unidad ?? 'Sin asignar'}</dd>
                    </div>
                  </dl>
                )}
              </BandaVeredicto>

              <CifrasTablero
                titulo="Indicadores"
                columnas={6}
                cifras={secciones.indicadores.map((f) => ({ ...f, tono: tonoIndicador(f), detalle: detalleIndicador[f.etiqueta], icono: ICONO_INDICADOR[f.etiqueta] }))}
              >
                <Tarjeta cuerpoClassName="flex flex-col gap-3 p-4">
                  <div>
                    <h3 className="text-title-sm text-neutral-900">Reparto de los pedidos</h3>
                    <p className="text-body-sm text-neutral-600">Cada pedido recibido termina en uno de estos estados al cierre de la corrida.</p>
                  </div>
                  <DonaPedidos tramos={tramosPedidos(datos).map((t) => ({ ...t, detalle: DETALLE_REPARTO[t.nombre] ?? '' }))} />
                </Tarjeta>
              </CifrasTablero>

              <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
                <Tarjeta className="h-full" cuerpoClassName="flex flex-1 flex-col gap-3 p-4">
                  <div>
                    <h2 className="text-title-sm text-neutral-900">¿Cómo se comportó la operación?</h2>
                    <p className="text-body-sm text-neutral-600">Pedidos esperando unidad y unidades en la calle en cada planificación. Pasa el cursor para ver los valores.</p>
                  </div>
                  {planificaciones === null ? (
                    <p className="text-body-sm text-neutral-600">Cargando…</p>
                  ) : hayHistorial ? (
                    <div className="flex flex-1 flex-col justify-between gap-3">
                      <GraficoLineas
                        puntos={planificaciones}
                        etiqueta={`Pedidos en espera y unidades en ruta en ${planificaciones.length} planificaciones`}
                        series={[
                          { clave: 'pedidosEnEspera', nombre: 'En espera', tono: 'warn' },
                          { clave: 'unidadesEnRuta', nombre: 'Unidades en ruta', tono: 'primary' },
                        ]}
                      />
                      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-neutral-700">
                        <li className="inline-flex items-center gap-1.5">
                          <MarcaLeyenda tono="warn" forma="linea" /> Pedidos en espera (sin unidad)
                        </li>
                        <li className="inline-flex items-center gap-1.5">
                          <MarcaLeyenda tono="primary" forma="linea" /> Unidades en ruta
                        </li>
                      </ul>
                    </div>
                  ) : (
                    sinHistorial
                  )}
                </Tarjeta>
                <Tarjeta className="h-full" cuerpoClassName="flex flex-1 flex-col gap-3 p-4">
                  <div>
                    <h2 className="text-title-sm text-neutral-900">¿Cuánto tardó el planificador cada vez?</h2>
                    <p className="text-body-sm text-neutral-600">Una barra por planificación (Ta). Si se mantienen bajas, el algoritmo responde rápido. Pasa el cursor para ver los valores.</p>
                  </div>
                  {planificaciones === null ? (
                    <p className="text-body-sm text-neutral-600">Cargando…</p>
                  ) : hayHistorial ? (
                    <GraficoBarras
                      puntos={planificaciones}
                      etiqueta={`Tiempo de cómputo de ${planificaciones.length} planificaciones; promedio ${Math.round(
                        planificaciones.reduce((s, p) => s + p.tiempoComputoMs, 0) / planificaciones.length,
                      )} ms, máximo ${Math.max(...planificaciones.map((p) => p.tiempoComputoMs))} ms`}
                    />
                  ) : (
                    sinHistorial
                  )}
                </Tarjeta>
              </div>

              <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
                <SeccionTablero titulo="Resultado">
                  <FilasTablero filas={secciones.resultado} />
                </SeccionTablero>
                <SeccionTablero titulo="Parámetros de la corrida">
                  <FilasTablero filas={secciones.parametros.filter((f) => !esFilaSemaforo(f))} />
                </SeccionTablero>
              </div>

              {informe && (
                <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
                  <SeccionTablero titulo="Servicio y uso de flota">
                    <FilasTablero filas={filasDesempeno} />
                    <div className="mt-auto flex flex-col gap-2 pt-3">
                      <span className="text-body-sm text-neutral-600">Rutas por tipo de unidad</span>
                      <ul className="flex flex-col gap-2">
                        {usoFlota.map((u) => (
                          <li key={u.tipo} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-body-sm">
                            <span className="text-neutral-900">{u.tipo}</span>
                            <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-neutral-100">
                              <span className="block h-full rounded-full bg-primary-600" style={{ width: `${(u.rutas / maxRutasFlota) * 100}%` }} />
                            </span>
                            <span className="tabular-nums text-neutral-900">
                              {formatearMiles(u.rutas)} <span className="text-neutral-600">rutas · {u.unidades} u.</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </SeccionTablero>
                  <SeccionTablero titulo="Almacenes al cierre">
                    {informe.almacenes.length > 0 ? (
                      <ul className="flex flex-col divide-y divide-dashed divide-neutral-200 pt-1">
                        {informe.almacenes.map((a) => {
                          const pct = !a.ilimitado && a.capacidad && a.stock !== null ? Math.round((a.stock / a.capacidad) * 100) : null;
                          const colorBarra = a.nivel ? TONO_ALMACEN[a.nivel] : 'bg-ok-600';
                          return (
                            <li key={a.codigo} className="flex flex-col gap-1.5 py-2.5 text-body-sm first:pt-1.5 last:pb-1">
                              <div className="flex items-center justify-between gap-3">
                                <span className="font-medium text-neutral-900">{a.nombre}</span>
                                <span className="tabular-nums text-neutral-700">
                                  {a.ilimitado || a.stock === null || a.capacidad === null
                                    ? 'Sin tope · Abastecido'
                                    : `${formatearMiles(a.stock)} / ${formatearMiles(a.capacidad)} (${pct} %)`}
                                </span>
                              </div>
                              {pct !== null && (
                                <span aria-hidden="true" className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                                  <span className={cn('block h-full rounded-full', colorBarra)} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="py-3 text-body-sm text-neutral-600">Sin datos de almacenes al cierre.</p>
                    )}
                  </SeccionTablero>
                </div>
              )}

              {semaforos.length > 0 && (
                <SeccionTablero titulo="Semáforos">
                  <p className="pt-2 text-body-sm text-neutral-600">
                    Escala de colores aplicada en el mapa de operación y en las tablas de planificación.
                  </p>
                  <BarrasSemaforos barras={semaforos} />
                </SeccionTablero>
              )}
            </div>
          )}
        </div>
      </div>

      <DialogoConfirmacion
        abierto={confirmandoNueva}
        titulo="¿Empezar una nueva corrida?"
        descripcion={<p>Saldrás de este informe. La corrida queda guardada y podrás volver a ver su resultado desde la lista de simulaciones.</p>}
        textoConfirmar="Sí, nueva corrida"
        onCancelar={() => setConfirmandoNueva(false)}
        onConfirmar={() => {
          setConfirmandoNueva(false);
          onNuevaCorrida();
        }}
      />
    </div>
  );
};
