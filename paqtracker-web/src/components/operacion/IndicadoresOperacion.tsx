import React from 'react';
import { NOMBRE_HOLGURA } from '../../config/glosario';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import type { FocoOperacion } from '../../lib/focoOperacion';
import { formatearPorcentaje } from '../../lib/formato';
import { conteoEstados, conteoHolgura, cumplimiento } from '../../lib/indicadoresOperacion';
import { estadoFlota, ocupacionAlmacenes, ocupacionFlota } from '../../lib/operacion';
import { IndicadoresGlobales } from '../map/IndicadoresGlobales';
import { BotonReporteCierre } from '../reporte/BotonReporteCierre';
import { Insignia, TituloGrupo, type Tono } from '../ui';
import { BarraTotales } from './BarraTotales';

// Los cuatro bloques de totales de la operación. Solo cuentan: los nombres (qué pedido, qué unidad) están en
// el panel de trabajo, así ningún dato se repite.

const NIVEL_GLOBAL: Record<'ROJO' | 'AMBAR' | 'VERDE', { tono: Tono; simbolo: string }> = {
  ROJO: { tono: 'critical', simbolo: '✕' },
  AMBAR: { tono: 'warn', simbolo: '⚠' },
  VERDE: { tono: 'ok', simbolo: '✓' },
};

const Bloque: React.FC<{ titulo: string; derecha?: React.ReactNode; children: React.ReactNode }> = ({ titulo, derecha, children }) => (
  <section className="flex flex-col gap-2 border-b border-neutral-200 px-3 py-3 last:border-b-0">
    <TituloGrupo derecha={derecha}>{titulo}</TituloGrupo>
    {children}
  </section>
);

interface IndicadoresOperacionProps {
  foco: FocoOperacion | null;
  onElegir: (foco: FocoOperacion) => void;
  onAbrirFlota: () => void;
  onAbrirAlmacenes: () => void;
}

export const IndicadoresOperacion: React.FC<IndicadoresOperacionProps> = ({ foco, onElegir, onAbrirFlota, onAbrirAlmacenes }) => {
  const datos = useDatosOperacion();
  const holgura = conteoHolgura(datos);
  const estados = conteoEstados(datos);
  const entregas = cumplimiento(datos);
  const flota = estadoFlota(datos);
  const { tono, simbolo } = NIVEL_GLOBAL[holgura.nivel];

  return (
    <>
      <Bloque titulo="Pedidos por holgura">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-body-sm text-neutral-600">
            <span className="text-kpi tabular-nums text-neutral-900">{holgura.rojo}</span>{' '}
            {holgura.rojo === 1 ? 'crítico' : 'críticos'} de {holgura.activos} activos
          </p>
          <Insignia tono={tono} title="Peor nivel entre los pedidos activos">
            <span aria-hidden="true">{simbolo}</span>
            {NOMBRE_HOLGURA[holgura.nivel]}
          </Insignia>
        </div>
        <BarraTotales
          foco={foco}
          onElegir={onElegir}
          segmentos={[
            { etiqueta: 'Críticos', valor: holgura.rojo, color: 'bg-critical-600', marca: 'ROJO', foco: { tipo: 'holgura', nivel: 'ROJO' } },
            { etiqueta: 'Ajustados', valor: holgura.ambar, color: 'bg-warn-500', marca: 'AMBAR', foco: { tipo: 'holgura', nivel: 'AMBAR' } },
            { etiqueta: 'Holgados', valor: holgura.verde, color: 'bg-ok-600', marca: 'VERDE', foco: { tipo: 'holgura', nivel: 'VERDE' } },
          ]}
        />
      </Bloque>

      <Bloque titulo="Pedidos por estado">
        <BarraTotales
          foco={foco}
          onElegir={onElegir}
          segmentos={[
            { etiqueta: 'En espera', valor: estados.enEspera, color: 'bg-warn-500', foco: { tipo: 'pedidos', estado: 'En espera' } },
            { etiqueta: 'En tránsito', valor: estados.enTransito, color: 'bg-info-600', foco: { tipo: 'pedidos', estado: 'En tránsito' } },
            {
              etiqueta: 'Entregados',
              valor: estados.entregados,
              color: 'bg-neutral-400',
              titulo: 'Ver los entregados de las últimas 4 h',
              foco: { tipo: 'pedidos', estado: 'Entregado' },
            },
          ]}
        />
      </Bloque>

      <Bloque titulo="Ocupación">
        <IndicadoresGlobales
          forma="panel"
          flota={ocupacionFlota(datos.flota)}
          almacenes={ocupacionAlmacenes(datos.almacenes)}
          onAbrirFlota={onAbrirFlota}
          onAbrirAlmacenes={onAbrirAlmacenes}
        />
        <p className="text-caption text-neutral-600">{flota.total} unidades</p>
        <BarraTotales
          foco={foco}
          onElegir={onElegir}
          segmentos={[
            { etiqueta: 'En ruta', valor: flota.enRuta, color: 'bg-info-600', foco: { tipo: 'unidades', estado: 'EN_RUTA' } },
            { etiqueta: 'Disponibles', valor: flota.disponibles, color: 'bg-neutral-300', foco: { tipo: 'unidades', estado: 'DISPONIBLE' } },
            { etiqueta: 'Refrigerio', valor: flota.enRefrigerio.length, color: 'bg-neutral-500', foco: { tipo: 'unidades', estado: 'EN_REFRIGERIO' } },
            { etiqueta: 'Averiadas', valor: flota.averiadas.length, color: 'bg-critical-600', foco: { tipo: 'unidades', estado: 'AVERIADA' } },
            { etiqueta: 'Fuera de turno', valor: flota.fueraDeTurno, color: 'bg-neutral-400', foco: { tipo: 'unidades', estado: 'FUERA_DE_TURNO' } },
          ]}
        />
      </Bloque>

      <Bloque titulo="Cumplimiento" derecha={entregas.porcentaje === null ? '—' : formatearPorcentaje(entregas.porcentaje)}>
        <p className="text-caption text-neutral-600">
          {entregas.aTiempo} a tiempo · {entregas.conRetraso} con retraso · desde el inicio de la operación
        </p>
        <BotonReporteCierre />
      </Bloque>
    </>
  );
};
