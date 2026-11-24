import React from 'react';
import { formatearPorcentaje } from '../../lib/formato';
import { ocupacionAlmacenes, ocupacionFlota, resumenRiesgo } from '../../lib/operacion';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import type { SeleccionPanel } from '../../types/operacion';
import type { NivelApi } from '../../types/api';
import { IndicadoresGlobales } from '../map/IndicadoresGlobales';
import { BotonReporteCierre } from '../reporte/BotonReporteCierre';
import { Insignia } from '../ui';

// Pulso de la operación en la barra superior: ocupación global (G01–G04), los resultados del día que
// entrega la API y el reporte de cierre (G09). Con poco ancho se omiten primero los menos urgentes. En la barra
// no se parte ni se encoge (la ranura recorta lo que no cabe); en el panel de estado del celular ('panel')
// se apila y muestra todo.

const MARCA_CUMPLIMIENTO: Record<NivelApi, { marca: string; clase: string }> = {
  VERDE: { marca: '✓', clase: 'text-ok-700' },
  AMBAR: { marca: '⚠', clase: 'text-warn-700' },
  ROJO: { marca: '✕', clase: 'text-critical-600' },
};

interface ResultadoProps {
  etiqueta: string;
  etiquetaAccesible: string;
  onClick: () => void;
  /** Visibilidad por ancho: lo menos urgente se oculta primero. */
  clase?: string;
  /** En el panel cada resultado es una celda de la cuadrícula, no un tramo de la píldora. */
  enPanel: boolean;
  children: React.ReactNode;
}

// El anillo de foco va por dentro: la sección recorta (overflow-hidden) lo que se dibuje fuera del botón.
const Resultado: React.FC<ResultadoProps> = ({ etiqueta, etiquetaAccesible, onClick, clase = 'flex', enPanel, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={etiquetaAccesible}
    className={`${enPanel ? 'flex py-2 justify-between bg-superficie' : clase} h-full px-2 items-center gap-2 cursor-pointer hover:bg-neutral-50 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600`}
  >
    <span className="text-caption text-neutral-600 font-sans">{etiqueta}</span>
    <span className="flex items-center gap-1 tabular-nums font-semibold text-body text-neutral-900">{children}</span>
  </button>
);

interface PulsoOperacionProps {
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  /** 'barra' (por defecto): una sola fila en la barra superior. 'panel': apilado, dentro del panel de estado. */
  variante?: 'barra' | 'panel';
}

export const PulsoOperacion: React.FC<PulsoOperacionProps> = ({ onSeleccionar, variante = 'barra' }) => {
  const enPanel = variante === 'panel';
  const datos = useDatosOperacion();
  const i = datos.indicadores;
  const rojo = resumenRiesgo(datos).rojo;
  const pct = formatearPorcentaje(i.porcentajeCumplimiento);
  const semaforo = MARCA_CUMPLIMIENTO[i.estadoSemaforoGlobal];
  const entregados = i.pedidosEntregadosATiempo + i.pedidosEntregadosConRetraso;
  const abrirPedidos = () => onSeleccionar({ tipo: 'pedidos' });

  return (
    <div className={enPanel ? 'flex flex-col items-stretch gap-2' : 'flex items-center gap-1.5 shrink-0 whitespace-nowrap'}>
      <IndicadoresGlobales
        flota={ocupacionFlota(datos.flota)}
        almacenes={ocupacionAlmacenes(datos.almacenes)}
        onAbrirFlota={() => onSeleccionar({ tipo: 'flota' })}
        onAbrirAlmacenes={() => onSeleccionar({ tipo: 'almacenes' })}
      />
      <section
        aria-label="Resultados del día"
        className={
          enPanel
            ? 'grid grid-cols-2 gap-px bg-neutral-200 rounded-card border border-neutral-200 overflow-hidden'
            : 'h-8 bg-superficie shadow-xs rounded-full border border-neutral-200 flex items-center overflow-hidden'
        }
      >
        <Resultado etiqueta="Cumplimiento" etiquetaAccesible={`Cumplimiento: ${pct}. Ver pedidos`} onClick={abrirPedidos} enPanel={enPanel}>
          {pct}
          <span aria-hidden="true" className={semaforo.clase}>
            {semaforo.marca}
          </span>
        </Resultado>
        <Resultado
          etiqueta="En camino"
          etiquetaAccesible={`En camino: ${i.pedidosEnTransito} pedidos, ${rojo} críticos. Ver pedidos`}
          onClick={abrirPedidos}
          enPanel={enPanel}
        >
          {i.pedidosEnTransito}
          {rojo > 0 && <Insignia tono="critical">{`✕ ${rojo}`}</Insignia>}
        </Resultado>
        <Resultado
          etiqueta="En espera"
          etiquetaAccesible={`En espera de unidad: ${i.pedidosPendientes}. Ver pedidos`}
          onClick={abrirPedidos}
          clase="hidden 2xl:flex"
          enPanel={enPanel}
        >
          {i.pedidosPendientes}
        </Resultado>
        <Resultado
          etiqueta="Entregados hoy"
          etiquetaAccesible={`Entregados hoy: ${entregados}, ${i.pedidosEntregadosConRetraso} con retraso. Ver pedidos`}
          onClick={abrirPedidos}
          clase="hidden min-[1800px]:flex"
          enPanel={enPanel}
        >
          {entregados}
          <span className="text-caption font-normal text-neutral-600">{`${i.pedidosEntregadosConRetraso} tarde`}</span>
        </Resultado>
      </section>
      <BotonReporteCierre compacto={!enPanel} />
    </div>
  );
};
