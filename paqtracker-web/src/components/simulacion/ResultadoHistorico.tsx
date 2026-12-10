import React, { useState } from 'react';
import { CalendarRange, CheckCircle2, Cpu, FileDown, Package, Route, Timer } from 'lucide-react';
import { descargarInformePdf } from '../../lib/informePdf';
import type { EjecucionApi } from '../../types/api';
import { Aviso, Boton, EncabezadoPagina, Insignia } from '../ui';
import { planParaPdf } from './planParaPdf';
import { extrasInformeBackend } from './datosInformeBackend';
import type { FilaInforme } from './seccionesInforme';
import {
  ESTADO_GUARDADO,
  construirResultadoGuardado,
  datosPdfResultadoGuardado,
  veredictoGuardado,
  type SeccionesResultadoGuardado,
} from './seccionesResultadoGuardado';
import { AvisoErrorPdf, BandaVeredicto, BarrasSemaforos, CifrasTablero, FilasTablero, SeccionTablero } from './Tablero';
import { barrasRangos } from './textoRangos';

// Resultado de una corrida que ya no está en memoria (pasada o de antes de un reinicio de la API): la base
// guarda su resumen y el contexto para reproducirla, no el mapa ni las instantáneas. Mismo tablero que el informe
// en vivo (Tablero.tsx): cómo terminó, las cifras y, abajo, el detalle por tema.

const ICONOS_CIFRAS = [CheckCircle2, Package, Route, Cpu];

/** Rutas por tipo de unidad como barras: de un vistazo se ve qué tipo cargó con el reparto. */
const UsoPorTipo: React.FC<{ uso: SeccionesResultadoGuardado['usoPorTipo'] }> = ({ uso }) => {
  const maximo = Math.max(1, ...uso.map((u) => u.rutas));
  return (
    <div className="flex flex-col gap-2 pt-3">
      <span className="text-body-sm text-neutral-600">Rutas por tipo de unidad</span>
      <ul className="flex flex-col gap-2">
        {uso.map((u) => (
          <li key={u.tipo} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-body-sm">
            <span className="text-neutral-900">{u.tipo}</span>
            <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-neutral-100">
              <span className="block h-full rounded-full bg-primary-600" style={{ width: `${(u.rutas / maximo) * 100}%` }} />
            </span>
            <span className="tabular-nums text-neutral-900">
              {u.rutas} <span className="text-neutral-600">rutas · {u.unidades} u.</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Datos del colapso dentro de la franja del veredicto: es lo primero que hay que saber de una corrida colapsada. */
const DetalleColapso: React.FC<{ filas: FilaInforme[] }> = ({ filas }) => (
  <dl aria-label="Colapso logístico" className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 border-t border-critical-600/20 pt-3 text-body-sm sm:grid-cols-2 lg:grid-cols-3">
    {filas.map((f) => (
      <div key={f.etiqueta} className="flex gap-2">
        <dt className="text-neutral-600">{f.etiqueta}</dt>
        <dd className="font-medium tabular-nums text-neutral-900">{f.valor}</dd>
      </div>
    ))}
  </dl>
);

interface ResultadoHistoricoProps {
  ejecucion: EjecucionApi;
  /** Vuelve a la lista de simulaciones. */
  onSalir: () => void;
  /** Abre el formulario de una simulación nueva; sin él, el botón vuelve a la lista. */
  onNueva?: () => void;
}

export const ResultadoHistorico: React.FC<ResultadoHistoricoProps> = ({ ejecucion, onSalir, onNueva }) => {
  const resultado = ejecucion.resultado;
  const secciones = resultado ? construirResultadoGuardado(ejecucion, resultado) : null;
  const estado = ESTADO_GUARDADO[ejecucion.estado];
  const [exportando, setExportando] = useState(false);
  const [errorExportar, setErrorExportar] = useState<unknown>(null);

  const exportar = () => {
    if (!secciones) return;
    setExportando(true);
    setErrorExportar(null);
    Promise.all([planParaPdf(ejecucion.id), extrasInformeBackend(ejecucion.id)])
      .then(([{ plan, errorPlan }, extras]) => {
        const base = datosPdfResultadoGuardado(ejecucion, secciones);
        const rotuloVeredicto =
          ejecucion.estado === 'COLAPSADA'
            ? 'COLAPSO'
            : (ejecucion.resultado?.metricas.incumplimientos ?? 0) > 0
              ? 'CON ATRASOS'
              : 'CUMPLIDA';
        return descargarInformePdf({
          ...base,
          parcial: false,
          rotuloVeredicto,
          semaforos: ejecucion.rangosSemaforo ? barrasRangos(ejecucion.rangosSemaforo) : undefined,
          plan,
          errorPlan,
          ...extras,
        });
      })
      .catch((e: unknown) => setErrorExportar(e ?? new Error('PDF')))
      .finally(() => setExportando(false));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EncabezadoPagina
        titulo={ejecucion.nombre}
        descripcion="Corrida guardada: se conserva su resultado, no el mapa."
        volver={{ texto: 'Ver otras simulaciones', onClick: onSalir }}
        estado={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-control border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-caption font-medium text-neutral-700"
              title="Identificador de la corrida"
            >
              {ejecucion.id}
            </span>
            <Insignia tamano="md" tono={estado.tono} punto contorno={estado.tono === 'critical'}>
              {estado.texto}
            </Insignia>
          </div>
        }
        acciones={
          <>
            {secciones && (
              <Boton variante="secundario" icono={FileDown} onClick={exportar} cargando={exportando}>
                {exportando ? 'Generando PDF…' : 'Exportar informe (PDF)'}
              </Boton>
            )}
            <Boton variante="primario" onClick={onNueva ?? onSalir}>
              Nueva corrida
            </Boton>
          </>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto bg-superficie">
        {!resultado || !secciones ? (
          <div className="mx-auto max-w-xl p-6">
            <Aviso tono="warn">Esta corrida no tiene un resultado guardado.</Aviso>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 sm:p-6">
            {errorExportar !== null && <AvisoErrorPdf error={errorExportar} onReintentar={exportar} onCerrar={() => setErrorExportar(null)} />}

            <BandaVeredicto
              {...veredictoGuardado(ejecucion, resultado)}
              detalle={
                <>
                  <span className="font-semibold text-neutral-900">{secciones.escenario}</span>
                  {secciones.periodo && (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarRange className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">{secciones.periodo}</span>
                    </span>
                  )}
                  {secciones.duracion && (
                    <span className="inline-flex items-center gap-1.5">
                      <Timer className="size-3.5 shrink-0" aria-hidden="true" />
                      {secciones.duracion}
                    </span>
                  )}
                </>
              }
            >
              {secciones.colapso.length > 0 && <DetalleColapso filas={secciones.colapso} />}
            </BandaVeredicto>

            <CifrasTablero
              titulo="Indicadores"
              columnas={4}
              cifras={secciones.cifras.map((c, i) => ({ ...c, icono: ICONOS_CIFRAS[i] }))}
            />

            <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
              <SeccionTablero titulo="Entregas y costo">
                <FilasTablero filas={secciones.entregas} />
              </SeccionTablero>

              <SeccionTablero titulo="Planificador y flota">
                <FilasTablero filas={secciones.planificador} />
                <UsoPorTipo uso={secciones.usoPorTipo} />
              </SeccionTablero>

              {ejecucion.rangosSemaforo && (
                <SeccionTablero titulo="Semáforos de la corrida">
                  <BarrasSemaforos barras={barrasRangos(ejecucion.rangosSemaforo)} />
                </SeccionTablero>
              )}

              <SeccionTablero titulo="Parámetros de la corrida">
                <FilasTablero filas={secciones.parametros} />
              </SeccionTablero>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
