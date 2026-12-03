import React, { useEffect, useRef } from 'react';
import { CONSULTA_CELULAR, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useTamanoElemento } from '../../hooks/useTamanoElemento';
import { reservaPanelDerecho } from '../../lib/columnasOperacion';
import type { PestanaPanel } from '../../types/operacion';
import { BarraInstrumentos } from './BarraInstrumentos';
import { LenguetaPanel } from './LenguetaPanel';

// Espacio de trabajo de un mapa, el mismo en Operación y en la corrida: el mapa llena el 100 % del área (dónde)
// y a la derecha flota el panel con márgenes uniformes de 12 px (cerrado es la barra de pestañas centrada
// verticalmente; abierto se expande a hoja lateral flotante). En celular la barra va debajo y el panel ocupa todo.

interface AreaMapaPanelProps {
  /** Título de la pantalla para el lector, si ninguna otra parte lo dice. */
  titulo?: string;
  panelAbierto: boolean;
  /** "Solo mapa": sin barra ni panel. */
  enfoque?: boolean;
  /** El panel muestra el detalle de un objeto: volver a pulsar la pestaña activa regresa a su lista en vez de cerrar. */
  enDetalle?: boolean;
  /** Pestaña a la que vuelve el foco cuando un cambio de disposición lo pierde. */
  pestanaActiva: PestanaPanel;
  /** Pestaña marcada con el panel abierto; por defecto la activa. null: ninguna. */
  marcada?: PestanaPanel | null;
  onAbrirPestana: (pestana: PestanaPanel) => void;
  onCerrarPanel: () => void;
  /** La pantalla tiene atajos de teclado y los anuncia. */
  conAtajos?: boolean;
  /** Mapa y lo que flota sobre él; `solape` es el ancho ocupado desde el borde derecho (panel + margen). */
  mapa: (zona: { solape: number; celular: boolean }) => React.ReactNode;
  /** Contenido del panel abierto, bajo las pestañas. */
  panel: React.ReactNode;
  children?: React.ReactNode;
}

export const AreaMapaPanel: React.FC<AreaMapaPanelProps> = ({
  titulo,
  panelAbierto,
  enfoque = false,
  enDetalle = false,
  pestanaActiva,
  marcada = pestanaActiva,
  onAbrirPestana,
  onCerrarPanel,
  conAtajos = true,
  mapa,
  panel,
  children,
}) => {
  // En celular todo se apila: mapa y barra de pestañas; el panel abierto ocupa toda el área.
  const celular = useConsultaMedios(CONSULTA_CELULAR);

  // Abrir o cerrar el panel quita del documento el control pulsado y el foco cae en <body>: se devuelve a la
  // misma zona (WCAG 2.4.3). Solo si se perdió: los atajos usados desde fuera no lo mueven.
  const refArea = useRef<HTMLDivElement>(null);
  const zonaConFoco = useRef<'mapa' | 'trabajo' | null>(null);
  useEffect(() => {
    const zona = zonaConFoco.current;
    if (document.activeElement !== document.body || zona === null) return;
    const buscar = (selector: string) => refArea.current?.querySelector<HTMLElement>(selector);
    // Desde el mapa sin panel abierto (p. ej. "Mostrar paneles") el foco queda en su botón de Solo mapa.
    const enElMapa = zona === 'mapa' && !panelAbierto ? buscar('[aria-label="Solo mapa"]') : null;
    (enElMapa ?? buscar(`[data-zona="trabajo"] [data-pestana="${pestanaActiva}"]`))?.focus();
  }, [panelAbierto, enfoque, pestanaActiva]);

  const tamanoArea = useTamanoElemento(refArea);
  // Tanto la barra cerrada como el panel abierto flotan sobre el mapa: encuadre, controles y avisos usan el área libre.
  const solape = reservaPanelDerecho({ panelAbierto, enfoque, celular, ancho: tamanoArea.ancho });
  // Pulsar de nuevo la pestaña activa en su vista raíz repliega el panel; desde un detalle vuelve a la lista.
  const elegirPestana = (pestana: PestanaPanel) => {
    if (panelAbierto && !enDetalle && marcada === pestana) onCerrarPanel();
    else onAbrirPestana(pestana);
  };

  const zonaMapa = (
    // El mapa llena toda el área: la ciudad se encuadra en lo que sigue libre a la izquierda del panel flotante.
    <div
      key="mapa"
      data-zona="mapa"
      onFocus={() => (zonaConFoco.current = 'mapa')}
      className={`relative flex min-h-0 min-w-0 overflow-hidden ${celular ? 'flex-1' : 'h-full w-full'}`}
    >
      {mapa({ solape, celular })}
    </div>
  );

  const zonaTrabajo = (
    <div
      key="trabajo"
      data-zona="trabajo"
      onFocus={() => (zonaConFoco.current = 'trabajo')}
      className={
        celular ? 'flex min-h-0 min-w-0 shrink-0' : 'pointer-events-none absolute inset-0 z-30 min-h-0 min-w-0'
      }
    >
      {!enfoque &&
        (panelAbierto ? (
          celular ? (
            <div className="absolute inset-0 z-40 flex h-full min-h-0 flex-col bg-superficie">
              <BarraInstrumentos
                forma="tablero"
                activa={marcada}
                conAtajos={conAtajos}
                onSeleccionar={elegirPestana}
                onOcultar={onCerrarPanel}
              />
              {panel}
            </div>
          ) : (
            <div
              data-sin-zoom
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto absolute inset-y-3 right-3 w-[min(360px,calc(100%-72px))]"
            >
              <LenguetaPanel etiqueta="Ocultar panel" titulo={conAtajos ? 'Ocultar panel ( ] )' : 'Ocultar panel'} onClick={onCerrarPanel} />
              <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-card border border-neutral-200 bg-superficie shadow-overlay">
                <BarraInstrumentos forma="tablero" activa={marcada} conAtajos={conAtajos} onSeleccionar={elegirPestana} />
                {panel}
              </div>
            </div>
          )
        ) : celular ? (
          <BarraInstrumentos forma="fila" activa={null} conAtajos={conAtajos} onSeleccionar={onAbrirPestana} />
        ) : (
          <div
            data-sin-zoom
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute right-3 top-1/2 flex max-h-[calc(100%-24px)] w-[84px] -translate-y-1/2 flex-col overflow-hidden rounded-card border border-neutral-200 bg-superficie shadow-overlay"
          >
            <BarraInstrumentos forma="riel" activa={null} conAtajos={conAtajos} onSeleccionar={onAbrirPestana} />
          </div>
        ))}
    </div>
  );

  return (
    <div ref={refArea} data-area className="relative flex-1 min-h-0 min-w-0 bg-fondo [container-type:size]">
      {titulo && <h1 className="sr-only">{titulo}</h1>}
      {/* Las claves conservan el mapa montado entre cambios de estado. */}
      <div className={celular ? 'flex h-full flex-col' : 'relative h-full w-full'}>{[zonaMapa, zonaTrabajo]}</div>
      {children}
    </div>
  );
};
