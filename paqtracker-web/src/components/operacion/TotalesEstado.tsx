import React from 'react';
import { NOMBRE_HOLGURA } from '../../config/glosario';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { cn } from '../../lib/clases';
import { mismoFoco, type FocoOperacion } from '../../lib/focoOperacion';
import { formatearPorcentaje } from '../../lib/formato';
import { conteoEstados, conteoHolgura, cumplimiento } from '../../lib/indicadoresOperacion';
import { estadoFlota } from '../../lib/operacion';
import { MarcaSemaforo } from '../map/simbolos';
import { BotonReporteCierre } from '../reporte/BotonReporteCierre';
import { Insignia, type Tono } from '../ui';

// Totales de la pestaña "Estado": solo cuentan. Cada uno es un botón que abre su lista filtrada y resalta en el
// mapa lo que cuenta; los nombres (qué pedido, qué unidad) están en las listas, así ningún dato se repite.

const TONO_GLOBAL: Record<'ROJO' | 'AMBAR' | 'VERDE', Tono> = { ROJO: 'critical', AMBAR: 'warn', VERDE: 'ok' };

interface Total {
  etiqueta: string;
  valor: number;
  /** Texto bajo la cifra. */
  rotulo: string;
  /** Clases del color que lo distingue. */
  clase: string;
  foco: FocoOperacion;
  titulo?: string;
}

interface TotalesEstadoProps {
  foco: FocoOperacion | null;
  onElegir: (foco: FocoOperacion) => void;
}

export const TotalesEstado: React.FC<TotalesEstadoProps> = ({ foco, onElegir }) => {
  const datos = useDatosOperacion();
  const holgura = conteoHolgura(datos);
  const estados = conteoEstados(datos);
  const entregas = cumplimiento(datos);
  const flota = estadoFlota(datos);

  const boton = ({ etiqueta, valor, foco: suyo, titulo }: Total) => {
    const elegido = mismoFoco(foco, suyo);
    return {
      type: 'button' as const,
      'aria-pressed': elegido,
      'aria-label': `${etiqueta}: ${valor}`,
      title: titulo ?? 'Ver la lista y resaltar en el mapa',
      onClick: () => onElegir(suyo),
    };
  };

  const porHolgura: Total[] = [
    { etiqueta: 'Críticos', valor: holgura.rojo, rotulo: 'críticos', clase: 'bg-critical-600', foco: { tipo: 'holgura', nivel: 'ROJO' } },
    { etiqueta: 'Ajustados', valor: holgura.ambar, rotulo: 'ajustados', clase: 'bg-warn-700', foco: { tipo: 'holgura', nivel: 'AMBAR' } },
    { etiqueta: 'Holgados', valor: holgura.verde, rotulo: 'holgados', clase: 'bg-ok-700', foco: { tipo: 'holgura', nivel: 'VERDE' } },
  ];
  const porEstado: Total[] = [
    { etiqueta: 'En espera', valor: estados.enEspera, rotulo: 'en espera', clase: 'border-warn-500', foco: { tipo: 'pedidos', estado: 'En espera' } },
    { etiqueta: 'En tránsito', valor: estados.enTransito, rotulo: 'en tránsito', clase: 'border-info-600', foco: { tipo: 'pedidos', estado: 'En tránsito' } },
    {
      etiqueta: 'Entregados',
      valor: estados.entregados,
      rotulo: 'entregados',
      clase: 'border-neutral-400',
      titulo: 'Ver los entregados de las últimas 4 h',
      foco: { tipo: 'pedidos', estado: 'Entregado' },
    },
  ];
  const unidades: Total[] = [
    { etiqueta: 'En ruta', valor: flota.enRuta, rotulo: 'en ruta', clase: 'border-info-600', foco: { tipo: 'unidades', estado: 'EN_RUTA' } },
    { etiqueta: 'Disponibles', valor: flota.disponibles, rotulo: 'disponibles', clase: 'border-neutral-300', foco: { tipo: 'unidades', estado: 'DISPONIBLE' } },
    { etiqueta: 'Averiadas', valor: flota.averiadas.length, rotulo: 'averiadas', clase: 'border-critical-600', foco: { tipo: 'unidades', estado: 'AVERIADA' } },
    // Los estados poco frecuentes solo ocupan sitio cuando hay alguna unidad en ellos.
    ...(flota.enRefrigerio.length > 0
      ? [{ etiqueta: 'Refrigerio', valor: flota.enRefrigerio.length, rotulo: 'en refrigerio', clase: 'border-neutral-500', foco: { tipo: 'unidades', estado: 'EN_REFRIGERIO' } } as Total]
      : []),
    ...(flota.enMantenimiento.length > 0
      ? [{ etiqueta: 'En mantenimiento', valor: flota.enMantenimiento.length, rotulo: 'en mantenimiento', clase: 'border-warn-500', foco: { tipo: 'unidades', estado: 'EN_MANTENIMIENTO' } } as Total]
      : []),
    ...(flota.fueraDeTurno > 0
      ? [{ etiqueta: 'Fuera de turno', valor: flota.fueraDeTurno, rotulo: 'fuera de turno', clase: 'border-neutral-400', foco: { tipo: 'unidades', estado: 'FUERA_DE_TURNO' } } as Total]
      : []),
  ];

  const celdas = (totales: Total[]) => (
    <div className="grid grid-cols-3 gap-y-1">
      {totales.map((t) => (
        <button
          key={t.etiqueta}
          {...boton(t)}
          className={cn(
            'min-h-6 border-l-[3px] pl-2 text-left text-body-sm leading-[14px] outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
            t.clase,
            mismoFoco(foco, t.foco) ? 'bg-primary-100 text-primary-700' : 'text-neutral-600 hover:bg-neutral-50',
          )}
        >
          <span className="block text-title leading-5 tabular-nums text-neutral-900">{t.valor}</span>
          {t.rotulo}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <section className="flex flex-col gap-2 border-b-4 border-neutral-100 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-body font-semibold text-neutral-900">{holgura.activos} pedidos activos</h3>
          <Insignia tono={TONO_GLOBAL[holgura.nivel]} title="Peor nivel entre los pedidos activos">
            <MarcaSemaforo nivel={holgura.nivel} />
            {NOMBRE_HOLGURA[holgura.nivel]}
          </Insignia>
        </div>
        {/* Tres casillas iguales: el ancho no sugiere una proporción y un nivel sin pedidos no se pinta de alarma. */}
        <div className="grid grid-cols-3 gap-0.5">
          {porHolgura.map((t) => (
            <button
              key={t.etiqueta}
              {...boton(t)}
              className={cn(
                'min-h-6 rounded-control px-2 py-1 text-left text-body-sm leading-4 outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1',
                t.valor > 0 ? cn(t.clase, 'text-sobre-color') : 'bg-neutral-100 text-neutral-700',
                mismoFoco(foco, t.foco) && 'ring-2 ring-neutral-900 ring-offset-1',
              )}
            >
              <span className="block text-title leading-5 tabular-nums">{t.valor}</span>
              {t.rotulo}
            </button>
          ))}
        </div>
        {celdas(porEstado)}
      </section>
      <section className="flex flex-col gap-2 border-b-4 border-neutral-100 px-3 py-2.5">
        <h3 className="text-body font-semibold text-neutral-900">{flota.total} unidades</h3>
        {celdas(unidades)}
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <p className="text-body-sm tabular-nums text-neutral-600">
            {entregas.porcentaje === null
              ? 'Cumplimiento —'
              : `Cumplimiento ${formatearPorcentaje(entregas.porcentaje)}: ${entregas.aTiempo} a tiempo, ${entregas.conRetraso} con retraso`}
          </p>
          <BotonReporteCierre enlace />
        </div>
      </section>
    </>
  );
};
