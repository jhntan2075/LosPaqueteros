import React, { useState } from 'react';
import { CalendarRange, CheckCircle2, Cpu, FileDown, Package, RefreshCw, Route, Timer } from 'lucide-react';
import { descargarInformePdf } from '../../lib/informePdf';
import type { EjecucionApi, ResultadoGuardadoApi } from '../../types/api';
import { BarraRangos } from '../semaforo/BarraRangos';
import { Aviso, Boton, EncabezadoPagina, FilaDato, Indicador, Insignia, Tarjeta } from '../ui';
import { planParaPdf } from './planParaPdf';
import type { FilaInforme } from './seccionesInforme';
import {
  CAUSA_COLAPSO,
  ESTADO_GUARDADO,
  construirResultadoGuardado,
  datosPdfResultadoGuardado,
  type SeccionesResultadoGuardado,
} from './seccionesResultadoGuardado';
import { barrasRangos } from './textoRangos';

// Resultado de una corrida que ya no está en memoria (pasada o de antes de un reinicio de la API): la base
// guarda su resumen y el contexto para reproducirla, no el mapa ni las instantáneas. Se lee como un tablero:
// primero qué corrida fue y cómo terminó, luego cuatro cifras y, abajo, el detalle por tema.

const ICONOS_CIFRAS = [CheckCircle2, Package, Route, Cpu];

const Seccion: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <Tarjeta cuerpoClassName="flex flex-col px-5 pb-3 pt-4">
    <h2 className="border-b border-neutral-200 pb-3 text-title-sm text-neutral-900">{titulo}</h2>
    {children}
  </Tarjeta>
);

const Filas: React.FC<{ filas: FilaInforme[] }> = ({ filas }) =>
  filas.map((f) => <FilaDato key={f.etiqueta} separador ajustar etiqueta={f.etiqueta} valor={f.valor} tono={f.tono} />);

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

/** El colapso, arriba de todo: es lo primero que hay que saber de una corrida colapsada. */
const AvisoColapso: React.FC<{ colapso: NonNullable<ResultadoGuardadoApi['colapso']>; filas: FilaInforme[] }> = ({ colapso, filas }) => (
  <Aviso tono="critical" titulo="Colapso logístico">
    <p>
      <strong className="font-semibold">{CAUSA_COLAPSO[colapso.causa]}</strong>
    </p>
    <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
      {filas
        .filter((f) => f.etiqueta !== 'Causa')
        .map((f) => (
          <div key={f.etiqueta} className="flex gap-2">
            <dt className="text-neutral-600">{f.etiqueta}</dt>
            <dd className="font-medium tabular-nums text-neutral-900">{f.valor}</dd>
          </div>
        ))}
    </dl>
  </Aviso>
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
  const [errorExportar, setErrorExportar] = useState(false);

  const exportar = () => {
    if (!secciones) return;
    setExportando(true);
    setErrorExportar(false);
    planParaPdf(ejecucion.id)
      .then(({ plan, errorPlan }) => descargarInformePdf({ ...datosPdfResultadoGuardado(ejecucion, secciones), plan, errorPlan }))
      .catch(() => setErrorExportar(true))
      .finally(() => setExportando(false));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EncabezadoPagina
        titulo={ejecucion.nombre}
        descripcion="Corrida guardada: se conserva su resultado, no el mapa."
        volver={{ texto: 'Ver otras simulaciones', onClick: onSalir }}
        estado={
          <Insignia tamano="md" tono={estado.tono} punto contorno={estado.tono === 'critical'}>
            {estado.texto}
          </Insignia>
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
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
            {errorExportar && (
              <Aviso
                tono="critical"
                role="alert"
                onCerrar={() => setErrorExportar(false)}
                accion={
                  <Boton variante="secundario" tamano="sm" icono={RefreshCw} onClick={exportar}>
                    Reintentar
                  </Boton>
                }
              >
                No se pudo generar el PDF.
              </Aviso>
            )}

            {/* Qué corrida fue: escenario, periodo simulado y cuánto tardó en tiempo real. */}
            <p data-resumen-corrida className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-neutral-600">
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
            </p>

            {resultado.colapso && <AvisoColapso colapso={resultado.colapso} filas={secciones.colapso} />}

            <section aria-label="Cifras de la corrida" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {secciones.cifras.map((c, i) => (
                <Indicador
                  key={c.etiqueta}
                  etiqueta={c.etiqueta}
                  valor={c.valor}
                  detalle={c.detalle}
                  tono={c.tono}
                  icono={ICONOS_CIFRAS[i]}
                />
              ))}
            </section>

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <Seccion titulo="Entregas y costo">
                <Filas filas={secciones.entregas} />
              </Seccion>

              <Seccion titulo="Planificador y flota">
                <Filas filas={secciones.planificador} />
                <UsoPorTipo uso={secciones.usoPorTipo} />
              </Seccion>

              {ejecucion.rangosSemaforo && (
                <Seccion titulo="Semáforos de la corrida">
                  <div className="flex flex-col divide-y divide-dashed divide-neutral-200">
                    {barrasRangos(ejecucion.rangosSemaforo).map((barra) => (
                      <BarraRangos key={barra.etiqueta} barra={barra} />
                    ))}
                  </div>
                </Seccion>
              )}

              <Seccion titulo="Parámetros de la corrida">
                <Filas filas={secciones.parametros} />
              </Seccion>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
