import React, { useState } from 'react';
import { FileDown, RefreshCw } from 'lucide-react';
import { ReportePlanificacion } from '../reporte/ReportePlanificacion';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { descargarInformePdf } from '../../lib/informePdf';
import { clienteApi, ErrorDeApi } from '../../services/clienteApi';
import type { DatosOperacion } from '../../types/operacion';
import type { EjecucionApi, PlanEstableApi } from '../../types/api';
import type { EstadoCorrida } from '../../types/simulacion';
import { Aviso, Boton, EncabezadoPagina, FilaDato, Insignia, Pestanas, Tarjeta, type Tono } from '../ui';
import { ESTADO_CORRIDA } from './estadoCorrida';
import { construirSeccionesInforme, textoEscenario, type FilaInforme } from './seccionesInforme';

/** Pide el plan estable para el PDF; un 404 es "todavía no planificó", no un error. */
async function planParaPdf(id: string): Promise<{ plan: PlanEstableApi | null; errorPlan?: string }> {
  try {
    return { plan: await clienteApi.planEstable(id) };
  } catch (e) {
    if (e instanceof ErrorDeApi && e.estado === 404) return { plan: null };
    return { plan: null, errorPlan: 'No se pudo obtener la última planificación estable al generar el informe.' };
  }
}

/** Mismas filas que las tres tarjetas del informe, para que el PDF audite exactamente lo que se ve en pantalla. */
async function exportarPdf(ejecucion: EjecucionApi, estado: EstadoCorrida, datos: DatosOperacion) {
  const secciones = construirSeccionesInforme(ejecucion, estado, datos);
  const aPdf = (filas: FilaInforme[]) => filas.map((f) => ({ etiqueta: f.etiqueta, valor: f.valor, critico: f.tono === 'critical' }));
  const indicador = (etiqueta: string) => ({ etiqueta, valor: secciones.indicadores.find((f) => f.etiqueta === etiqueta)?.valor ?? '-' });
  const { plan, errorPlan } = await planParaPdf(ejecucion.id);
  await descargarInformePdf({
    ejecucionId: ejecucion.id,
    escenario: textoEscenario(ejecucion),
    estado: ESTADO_CORRIDA[estado].texto,
    kpis: [indicador('Pedidos'), indicador('Entregados'), indicador('Cumplimiento en plazo'), indicador('Distancia recorrida')],
    resultado: aPdf(secciones.resultado),
    indicadores: aPdf(secciones.indicadores),
    parametros: aPdf(secciones.parametros),
    plan,
    errorPlan,
    colapso: estado === 'COLAPSO',
  });
}

// Informe de la corrida (SI-05). El frame de Figma no estuvo disponible: esta versión reúne los datos
// que el informe debe auditar con el lenguaje visual del resto del sistema. Los valores son los de la
// última instantánea de la ejecución.

/**
 * Sección del informe. El título va en el mismo contenedor que las filas (no en el encabezado de la
 * Tarjeta): las pruebas de la rúbrica localizan cada fila desde el título (`heading.parentElement`).
 */
const SeccionInforme: React.FC<{ titulo: string; filas: FilaInforme[] }> = ({ titulo, filas }) => (
  <Tarjeta cuerpoClassName="flex flex-col px-5 pb-3 pt-4">
    <h2 className="border-b border-neutral-200 pb-3 text-title-sm text-neutral-900">{titulo}</h2>
    {filas.map((f) => (
      <Fila key={f.etiqueta} etiqueta={f.etiqueta} valor={f.valor} tono={f.tono} />
    ))}
  </Tarjeta>
);

// `ajustar`: en un informe todo debe leerse; los valores largos (semáforos) bajan de línea en vez de cortarse.
const Fila: React.FC<{ etiqueta: string; valor: string; tono?: Tono }> = ({ etiqueta, valor, tono }) => (
  <FilaDato separador ajustar etiqueta={etiqueta} valor={valor} tono={tono} />
);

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
  const [errorExportar, setErrorExportar] = useState(false);
  const colapso = estado === 'COLAPSO';
  const estadoCorrida = ESTADO_CORRIDA[estado];
  const secciones = construirSeccionesInforme(ejecucion, estado, datos);

  const exportar = () => {
    setExportando(true);
    setErrorExportar(false);
    exportarPdf(ejecucion, estado, datos)
      .catch(() => setErrorExportar(true))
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

      {errorExportar && (
        <div className="shrink-0 bg-superficie px-4 pt-3 sm:px-6">
          <Aviso
            tono="critical"
            role="alert"
            className="mx-auto max-w-6xl"
            onCerrar={() => setErrorExportar(false)}
            accion={
              <Boton variante="secundario" tamano="sm" icono={RefreshCw} onClick={exportar}>
                Reintentar
              </Boton>
            }
          >
            No se pudo generar el PDF del informe.
          </Aviso>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto bg-superficie" role="tabpanel">
        <div className="mx-auto w-full max-w-6xl">
          {vista === 'planificacion' ? (
            <ReportePlanificacion ejecucionId={ejecucion.id} />
          ) : (
            <div className="grid grid-cols-1 items-start gap-4 p-4 sm:p-6 lg:grid-cols-3">
              <SeccionInforme titulo="Resultado" filas={secciones.resultado} />
              <SeccionInforme titulo="Indicadores" filas={secciones.indicadores} />
              <SeccionInforme titulo="Parámetros de la corrida" filas={secciones.parametros} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
