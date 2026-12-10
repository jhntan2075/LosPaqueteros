import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileDown,
  Info,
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
import { guardarPreferencia } from '../../lib/preferencias';
import { clienteApi } from '../../services/clienteApi';
import type { DatosOperacion } from '../../types/operacion';
import type { EjecucionApi, PuntoPlanificacionApi } from '../../types/api';
import type { EstadoCorrida } from '../../types/simulacion';
import { DialogoConfirmacion } from '../modals/DialogoConfirmacion';
import { Aviso, Boton, EncabezadoPagina, EstadoVacio, Insignia, Pestanas, Tarjeta } from '../ui';
import { ESTADO_CORRIDA } from './estadoCorrida';
import { DonaPedidos, GraficoBarras, GraficoLineas, MarcaLeyenda } from './Graficos';
import { planParaPdf } from './planParaPdf';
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

/** Historial por planificación para los gráficos y el PDF: [] si la corrida ya no está en memoria (guardada). */
async function pedirPlanificaciones(id: string): Promise<PuntoPlanificacionApi[]> {
  try {
    const puntos = await clienteApi.planificaciones(id);
    return Array.isArray(puntos) ? puntos : [];
  } catch {
    return [];
  }
}

/** Mismas filas que el informe en pantalla, para que el PDF audite exactamente lo que se ve. */
async function exportarPdf(ejecucion: EjecucionApi, estado: EstadoCorrida, datos: DatosOperacion, planificaciones: PuntoPlanificacionApi[]) {
  const secciones = construirSeccionesInforme(ejecucion, estado, datos);
  const aPdf = (filas: FilaInforme[]) => filas.map((f) => ({ etiqueta: f.etiqueta, valor: f.valor, critico: f.tono === 'critical' }));
  const indicador = (etiqueta: string) => ({ etiqueta, valor: secciones.indicadores.find((f) => f.etiqueta === etiqueta)?.valor ?? '-' });
  const veredicto = veredictoInforme(ejecucion, estado, datos);
  const { plan, errorPlan } = await planParaPdf(ejecucion.id);
  await descargarInformePdf({
    ejecucionId: ejecucion.id,
    escenario: textoEscenario(ejecucion),
    estado: ESTADO_CORRIDA[estado].texto,
    titular: veredicto.frase,
    tonoTitular: veredicto.tono,
    contexto: Object.values(contextoInforme(ejecucion, datos)).join(' · '),
    kpis: [indicador('Pedidos'), indicador('Entregados'), indicador('Cumplimiento en plazo'), indicador('Distancia recorrida')],
    reparto: tramosPedidos(datos).map((t) => ({ nombre: t.nombre, cantidad: t.cantidad, tono: t.tono })),
    planificaciones,
    resultado: aPdf([{ etiqueta: 'Cómo terminó', valor: veredicto.frase, tono: veredicto.tono }, ...secciones.resultado]),
    indicadores: aPdf(secciones.indicadores),
    parametros: aPdf(secciones.parametros),
    plan,
    errorPlan,
    colapso: estado === 'COLAPSO',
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

const CLAVE_AYUDA = 'paqtracker.informe.ayudaOculta';

interface InformeCorridaProps {
  ejecucion: EjecucionApi;
  estado: EstadoCorrida;
  onVolverACorrida: () => void;
  onNuevaCorrida: () => void;
}

type VistaInforme = 'resumen' | 'planificacion';

const HASH: Record<VistaInforme, string> = { resumen: '#resumen', planificacion: '#planificacion' };
const vistaDelHash = (): VistaInforme => (typeof window !== 'undefined' && window.location.hash === HASH.planificacion ? 'planificacion' : 'resumen');

const leerAyudaOculta = () => {
  try {
    return localStorage.getItem(CLAVE_AYUDA) === '1';
  } catch {
    return false;
  }
};

/** Términos del informe (H10: ayuda y documentación a mano, sin salir de la pantalla). */
const GLOSARIO: [string, string][] = [
  ['Corrida', 'Una ejecución completa de la simulación con unos pedidos y una flota dados.'],
  ['Reloj simulado', 'La hora dentro de la simulación, no la hora real. A ×180, 1 s real equivale a 3 min simulados.'],
  ['Planificación', 'Cada vez que el algoritmo reparte los pedidos pendientes entre las unidades. Ocurre cada Sa minutos simulados.'],
  ['Plan estable', 'Un plan que terminó de calcularse sin colapso. Si la corrida se corta, es el último plan confiable.'],
  ['Entregar antes de', 'La fecha y hora en que vence el plazo del pedido.'],
  ['En plazo', 'El pedido llegó antes de que venciera su plazo.'],
  ['Margen', 'Cuánto antes de que venza el plazo llega el paquete. Más margen, más seguro.'],
  ['Ta (tiempo de cómputo)', 'Lo que tardó el algoritmo en calcular un plan, en milisegundos.'],
];

export const InformeCorrida: React.FC<InformeCorridaProps> = ({ ejecucion, estado, onVolverACorrida, onNuevaCorrida }) => {
  const datos = useDatosOperacion();
  const [vista, setVistaEstado] = useState<VistaInforme>(vistaDelHash);
  const [exportando, setExportando] = useState(false);
  const [errorExportar, setErrorExportar] = useState<unknown>(null);
  const [ayudaOculta, setAyudaOculta] = useState(leerAyudaOculta);
  const [confirmandoNueva, setConfirmandoNueva] = useState(false);
  const [planificaciones, setPlanificaciones] = useState<PuntoPlanificacionApi[] | null>(null);

  useEffect(() => {
    let vigente = true;
    pedirPlanificaciones(ejecucion.id).then((p) => vigente && setPlanificaciones(p));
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

  const ocultarAyuda = (oculta: boolean) => {
    setAyudaOculta(oculta);
    guardarPreferencia(CLAVE_AYUDA, oculta);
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
  const detalleIndicador: Record<string, string> = {
    Entregados: resumen.total ? `${formatearPorcentaje((resumen.entregados / resumen.total) * 100)} de los recibidos` : '',
    'Cumplimiento en plazo': resumen.fueraDePlazo ? `${formatearMiles(resumen.fueraDePlazo)} llegaron tarde` : 'ningún pedido llegó tarde',
    'Distancia recorrida': `≈ ${formatearMiles(Math.round(indicadores.distanciaTotalKm / diasSimulados))} km por día simulado`,
  };
  const tonoIndicador = (f: FilaInforme) =>
    f.tono ?? (f.etiqueta === 'Cumplimiento en plazo' && resumen.fueraDePlazo === 0 && resumen.entregados > 0 ? 'ok' : undefined);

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
          <Insignia tamano="md" tono={estadoCorrida.tono} punto={estadoCorrida.punto} contorno={estadoCorrida.contorno}>
            {estadoCorrida.texto}
          </Insignia>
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
            <ReportePlanificacion ejecucionId={ejecucion.id} />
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
              />

              {ayudaOculta ? (
                <button type="button" onClick={() => ocultarAyuda(false)} className="inline-flex items-center gap-1.5 self-start text-body-sm text-primary-700 hover:underline">
                  <Info className="size-3.5" aria-hidden="true" /> Mostrar ayuda de esta pestaña
                </button>
              ) : (
                <Aviso tono="info" titulo="¿Qué estás viendo?" onCerrar={() => ocultarAyuda(true)} etiquetaCerrar="Ocultar esta ayuda">
                  El resultado de la corrida: cuántos pedidos se entregaron, si llegaron a tiempo y cuánto se recorrió. Debajo, cómo se comportó la operación
                  en cada planificación. Para ver qué hacía cada unidad al cierre, abre <b>Última planificación estable</b>.
                </Aviso>
              )}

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

              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                <Tarjeta cuerpoClassName="flex flex-col gap-3 p-4">
                  <div>
                    <h2 className="text-title-sm text-neutral-900">¿Cómo se comportó la operación?</h2>
                    <p className="text-body-sm text-neutral-600">Pedidos esperando unidad y unidades en la calle en cada planificación. Pasa el cursor para ver los valores.</p>
                  </div>
                  {planificaciones === null ? (
                    <p className="text-body-sm text-neutral-600">Cargando…</p>
                  ) : hayHistorial ? (
                    <>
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
                    </>
                  ) : (
                    sinHistorial
                  )}
                </Tarjeta>
                <Tarjeta cuerpoClassName="flex flex-col gap-3 p-4">
                  <div>
                    <h2 className="text-title-sm text-neutral-900">¿Cuánto tardó el planificador cada vez?</h2>
                    <p className="text-body-sm text-neutral-600">Una barra por planificación (Ta). Si se mantienen bajas, el algoritmo responde rápido aunque crezca la carga.</p>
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

              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                <SeccionTablero titulo="Resultado">
                  <FilasTablero filas={secciones.resultado} />
                </SeccionTablero>
                <SeccionTablero titulo="Parámetros de la corrida">
                  <FilasTablero filas={secciones.parametros.filter((f) => !esFilaSemaforo(f))} />
                  {semaforos.length > 0 && (
                    <div className="pt-3">
                      <span className="text-body-sm text-neutral-600">Semáforos (qué significa cada color en el mapa y las tablas)</span>
                      <BarrasSemaforos barras={semaforos} />
                    </div>
                  )}
                </SeccionTablero>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-neutral-200 bg-neutral-50 px-4 py-3">
                <div>
                  <p className="text-body font-semibold text-neutral-900">¿Qué tenía cada unidad al cierre?</p>
                  <p className="text-body-sm text-neutral-600">Rutas, entregas y márgenes del último plan que se calculó sin problemas.</p>
                </div>
                <Boton variante="primario" onClick={() => setVista('planificacion')}>
                  Ver última planificación <ArrowRight className="size-4" aria-hidden="true" />
                </Boton>
              </div>

              <details className="group rounded-card border border-neutral-200">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-body font-semibold text-neutral-900 [&::-webkit-details-marker]:hidden">
                  Términos usados en este informe
                  <ChevronDown className="size-4 text-neutral-500 motion-safe:transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <dl className="grid grid-cols-1 gap-3 border-t border-neutral-200 px-4 py-3 sm:grid-cols-2">
                  {GLOSARIO.map(([termino, definicion]) => (
                    <div key={termino}>
                      <dt className="text-body-sm font-semibold text-neutral-900">{termino}</dt>
                      <dd className="text-body-sm text-neutral-700">{definicion}</dd>
                    </div>
                  ))}
                </dl>
              </details>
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
