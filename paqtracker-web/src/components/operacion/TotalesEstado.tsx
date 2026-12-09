import React from 'react';
import { ChevronRight } from 'lucide-react';
import { NOMBRE_HOLGURA } from '../../config/glosario';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { cn } from '../../lib/clases';
import { mismoFoco, type FocoOperacion } from '../../lib/focoOperacion';
import { formatearPorcentaje } from '../../lib/formato';
import { conteoEstados, conteoHolgura, cumplimiento } from '../../lib/indicadoresOperacion';
import { estadoFlota } from '../../lib/operacion';
import { MarcaSemaforo } from '../map/simbolos';
import { BotonReporteCierre } from '../reporte/BotonReporteCierre';
import { Insignia, TituloGrupo, type Tono } from '../ui';

// Totales de la pestaña "Resumen": solo cuentan. Cada uno es una mini-tarjeta interactiva uniforme que abre su
// lista filtrada y resalta en el mapa lo que cuenta; la saturación suave solo aparece donde hace falta atención.

const TONO_GLOBAL: Record<'ROJO' | 'AMBAR' | 'VERDE', Tono> = { ROJO: 'critical', AMBAR: 'warn', VERDE: 'ok' };

interface Total {
  etiqueta: string;
  valor: number;
  /** Texto bajo la cifra. */
  rotulo: string;
  /** Color del punto indicador. */
  punto: string;
  /** Clases suaves de fondo/borde/cifra cuando `valor > 0` y tiene carga semántica. */
  alerta?: { fondo: string; cifra: string };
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

  const porHolgura: Total[] = [
    {
      etiqueta: 'Urgentes',
      valor: holgura.rojo,
      rotulo: 'urgentes',
      punto: 'bg-critical-600',
      alerta: { fondo: 'bg-critical-50 border-critical-600/40 hover:border-critical-600', cifra: 'text-critical-700' },
      foco: { tipo: 'holgura', nivel: 'ROJO' },
    },
    {
      etiqueta: 'Justos',
      valor: holgura.ambar,
      rotulo: 'justos de tiempo',
      punto: 'bg-warn-500',
      alerta: { fondo: 'bg-warn-50 border-warn-500/40 hover:border-warn-500', cifra: 'text-warn-700' },
      foco: { tipo: 'holgura', nivel: 'AMBAR' },
    },
    {
      etiqueta: 'A tiempo',
      valor: holgura.verde,
      rotulo: 'a tiempo',
      punto: 'bg-ok-600',
      alerta: { fondo: 'bg-ok-50 border-ok-600/30 hover:border-ok-600', cifra: 'text-ok-700' },
      foco: { tipo: 'holgura', nivel: 'VERDE' },
    },
  ];
  const porEstado: Total[] = [
    { etiqueta: 'En espera', valor: estados.enEspera, rotulo: 'en espera', punto: 'bg-warn-500', foco: { tipo: 'pedidos', estado: 'En espera' } },
    { etiqueta: 'En tránsito', valor: estados.enTransito, rotulo: 'en tránsito', punto: 'bg-info-600', foco: { tipo: 'pedidos', estado: 'En tránsito' } },
    {
      etiqueta: 'Entregados',
      valor: estados.entregados,
      rotulo: 'entregados',
      punto: 'bg-neutral-400',
      titulo: 'Ver los entregados de las últimas 4 h',
      foco: { tipo: 'pedidos', estado: 'Entregado' },
    },
  ];
  const unidades: Total[] = [
    { etiqueta: 'En ruta', valor: flota.enRuta, rotulo: 'en ruta', punto: 'bg-info-600', foco: { tipo: 'unidades', estado: 'EN_RUTA' } },
    { etiqueta: 'Disponibles', valor: flota.disponibles, rotulo: 'disponibles', punto: 'bg-neutral-400', foco: { tipo: 'unidades', estado: 'DISPONIBLE' } },
    {
      etiqueta: 'Averiadas',
      valor: flota.averiadas.length,
      rotulo: 'averiadas',
      punto: 'bg-critical-600',
      alerta: { fondo: 'bg-critical-50 border-critical-600/40 hover:border-critical-600', cifra: 'text-critical-700' },
      foco: { tipo: 'unidades', estado: 'AVERIADA' },
    },
    // Los estados poco frecuentes solo ocupan sitio cuando hay alguna unidad en ellos.
    ...(flota.enRefrigerio.length > 0
      ? [{ etiqueta: 'Refrigerio', valor: flota.enRefrigerio.length, rotulo: 'en refrigerio', punto: 'bg-neutral-500', foco: { tipo: 'unidades', estado: 'EN_REFRIGERIO' } } as Total]
      : []),
    ...(flota.enMantenimiento.length > 0
      ? [{ etiqueta: 'En mantenimiento', valor: flota.enMantenimiento.length, rotulo: 'en mantenimiento', punto: 'bg-warn-500', foco: { tipo: 'unidades', estado: 'EN_MANTENIMIENTO' } } as Total]
      : []),
    ...(flota.fueraDeTurno > 0
      ? [{ etiqueta: 'Fuera de turno', valor: flota.fueraDeTurno, rotulo: 'fuera de turno', punto: 'bg-neutral-400', foco: { tipo: 'unidades', estado: 'FUERA_DE_TURNO' } } as Total]
      : []),
  ];

  const celdas = (totales: Total[]) => (
    <div className="grid grid-cols-3 gap-1.5">
      {totales.map((t) => {
        const elegido = mismoFoco(foco, t.foco);
        const conAlerta = t.valor > 0 && t.alerta;
        return (
          <button
            key={t.etiqueta}
            type="button"
            aria-pressed={elegido}
            aria-label={`${t.etiqueta}: ${t.valor}`}
            title={t.titulo ?? 'Ver la lista y resaltar en el mapa'}
            onClick={() => onElegir(t.foco)}
            className={cn(
              'group min-h-6 flex flex-col gap-0.5 rounded-control border px-2 py-1.5 text-left text-body-sm leading-[14px] transition outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
              conAlerta ? conAlerta.fondo : 'border-neutral-200 bg-neutral-50 hover:border-primary-600 hover:bg-primary-50/40',
              elegido && 'border-primary-600 bg-primary-50 ring-1 ring-inset ring-primary-600',
            )}
          >
            <span className="flex w-full items-center gap-1.5">
              <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', t.punto)} />
              <span
                className={cn(
                  'text-title leading-5 tabular-nums',
                  elegido ? 'text-primary-700' : conAlerta ? conAlerta.cifra : t.valor === 0 ? 'text-neutral-600' : 'text-neutral-900',
                )}
              >
                {t.valor}
              </span>
              <ChevronRight
                aria-hidden="true"
                className={cn('ml-auto size-3 shrink-0 transition-transform group-hover:translate-x-0.5', elegido ? 'text-primary-600' : 'text-neutral-400 group-hover:text-primary-600')}
              />
            </span>
            <span className={cn('truncate', elegido ? 'font-medium text-primary-700' : 'text-neutral-600')}>{t.rotulo}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <section className="flex flex-col gap-2 border-b-4 border-neutral-100 px-3 py-2.5">
        <TituloGrupo
          derecha={
            <Insignia tono={TONO_GLOBAL[holgura.nivel]} title="Peor nivel entre los pedidos activos">
              <MarcaSemaforo nivel={holgura.nivel} />
              {NOMBRE_HOLGURA[holgura.nivel]}
            </Insignia>
          }
        >
          Pedidos activos · {holgura.activos}
        </TituloGrupo>
        {celdas(porHolgura)}
        {celdas(porEstado)}
      </section>
      <section className="flex flex-col gap-2 border-b-4 border-neutral-100 px-3 py-2.5">
        <TituloGrupo>Unidades · {flota.total}</TituloGrupo>
        {celdas(unidades)}
      </section>
      <section className="flex flex-col gap-1.5 border-b-4 border-neutral-100 px-3 py-2.5">
        <TituloGrupo derecha={<BotonReporteCierre enlace />}>Cumplimiento y cierre</TituloGrupo>
        <p className="text-body-sm tabular-nums text-neutral-600">
          {entregas.porcentaje === null
            ? 'Cumplimiento: aún sin entregas cerradas'
            : `Cumplimiento ${formatearPorcentaje(entregas.porcentaje)}: ${entregas.aTiempo} a tiempo, ${entregas.conRetraso} con retraso`}
        </p>
      </section>
    </>
  );
};
