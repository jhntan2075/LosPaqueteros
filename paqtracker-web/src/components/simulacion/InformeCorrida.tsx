import React, { useState } from 'react';
import { CalendarRange, CheckCircle2, Clock, FileDown, Package, PackageCheck, Route, Timer, TriangleAlert, type LucideIcon } from 'lucide-react';
import { ReportePlanificacion } from '../reporte/ReportePlanificacion';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { descargarInformePdf } from '../../lib/informePdf';
import type { DatosOperacion } from '../../types/operacion';
import type { EjecucionApi } from '../../types/api';
import type { EstadoCorrida } from '../../types/simulacion';
import { Boton, EncabezadoPagina, Insignia, Pestanas } from '../ui';
import { ESTADO_CORRIDA } from './estadoCorrida';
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
import { AvisoErrorPdf, BandaVeredicto, BarraPedidos, BarrasSemaforos, CifrasTablero, FilasTablero, SeccionTablero } from './Tablero';
import { barraHolgura, barrasRangos } from './textoRangos';

/** Mismas filas que el informe en pantalla, para que el PDF audite exactamente lo que se ve. */
async function exportarPdf(ejecucion: EjecucionApi, estado: EstadoCorrida, datos: DatosOperacion) {
  const secciones = construirSeccionesInforme(ejecucion, estado, datos);
  const aPdf = (filas: FilaInforme[]) => filas.map((f) => ({ etiqueta: f.etiqueta, valor: f.valor, critico: f.tono === 'critical' }));
  const indicador = (etiqueta: string) => ({ etiqueta, valor: secciones.indicadores.find((f) => f.etiqueta === etiqueta)?.valor ?? '-' });
  const veredicto = veredictoInforme(ejecucion, estado, datos);
  const { plan, errorPlan } = await planParaPdf(ejecucion.id);
  await descargarInformePdf({
    ejecucionId: ejecucion.id,
    escenario: textoEscenario(ejecucion),
    estado: ESTADO_CORRIDA[estado].texto,
    kpis: [indicador('Pedidos'), indicador('Entregados'), indicador('Cumplimiento en plazo'), indicador('Distancia recorrida')],
    resultado: aPdf([{ etiqueta: 'Cómo terminó', valor: veredicto.frase, tono: veredicto.tono }, ...secciones.resultado]),
    indicadores: aPdf(secciones.indicadores),
    parametros: aPdf(secciones.parametros),
    plan,
    errorPlan,
    colapso: estado === 'COLAPSO',
  });
}

// Informe de la corrida (SI-05), con la misma estructura que el resultado de una corrida guardada (Tablero.tsx):
// primero cómo terminó, en una frase; luego los indicadores en cifras grandes y el reparto de los pedidos; abajo, el
// resultado y los parámetros, con los semáforos como barras. Los valores son los de la última instantánea.

const ICONO_INDICADOR: Record<string, LucideIcon> = {
  Pedidos: Package,
  Entregados: PackageCheck,
  'Cumplimiento en plazo': CheckCircle2,
  'Fuera de plazo': TriangleAlert,
  'En espera al cierre': Clock,
  'Distancia recorrida': Route,
};

interface InformeCorridaProps {
  ejecucion: EjecucionApi;
  estado: EstadoCorrida;
  onVolverACorrida: () => void;
  onNuevaCorrida: () => void;
}

type VistaInforme = 'resumen' | 'planificacion';

export const InformeCorrida: React.FC<InformeCorridaProps> = ({ ejecucion, estado, onVolverACorrida, onNuevaCorrida }) => {
  const datos = useDatosOperacion();
  // Resumen de indicadores, o el reporte de la última planificación estable (G08; G10 en el colapso).
  const [vista, setVista] = useState<VistaInforme>('resumen');
  const [exportando, setExportando] = useState(false);
  const [errorExportar, setErrorExportar] = useState<unknown>(null);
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

  const exportar = () => {
    setExportando(true);
    setErrorExportar(null);
    exportarPdf(ejecucion, estado, datos)
      .catch((e: unknown) => setErrorExportar(e ?? new Error('PDF')))
      .finally(() => setExportando(false));
  };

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
            <Boton variante="secundario" icono={FileDown} onClick={exportar} cargando={exportando}>
              {exportando ? 'Generando PDF…' : 'Exportar informe (PDF)'}
            </Boton>
            <Boton variante="primario" onClick={onNuevaCorrida}>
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

              <CifrasTablero
                titulo="Indicadores"
                columnas={6}
                cifras={secciones.indicadores.map((f) => ({ ...f, icono: ICONO_INDICADOR[f.etiqueta] }))}
              >
                <BarraPedidos tramos={tramosPedidos(datos)} />
              </CifrasTablero>

              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                <SeccionTablero titulo="Resultado">
                  <FilasTablero filas={secciones.resultado} />
                </SeccionTablero>
                <SeccionTablero titulo="Parámetros de la corrida">
                  <FilasTablero filas={secciones.parametros.filter((f) => !esFilaSemaforo(f))} />
                  {semaforos.length > 0 && (
                    <div className="pt-3">
                      <span className="text-body-sm text-neutral-600">Semáforos</span>
                      <BarrasSemaforos barras={semaforos} />
                    </div>
                  )}
                </SeccionTablero>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
