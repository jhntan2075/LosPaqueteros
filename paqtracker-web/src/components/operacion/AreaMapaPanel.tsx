import React, { useEffect, useRef } from 'react';
import { CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useTamanoElemento } from '../../hooks/useTamanoElemento';
import { columnasOperacion, solapeDelPanel } from '../../lib/columnasOperacion';
import type { PestanaPanel } from '../../types/operacion';
import { BarraInstrumentos } from './BarraInstrumentos';
import { LenguetaPanel } from './LenguetaPanel';

// Espacio de trabajo de un mapa, el mismo en Operación y en la corrida: el mapa llena su columna (dónde) y a la
// derecha hay un solo panel; cerrado, es la barra de pestañas con sus cifras. Bajo 1280 px el panel flota sobre el
// mapa y en celular la barra va debajo y el panel abierto ocupa todo.

interface AreaMapaPanelProps {
  /** Título de la pantalla para el lector, si ninguna otra parte lo dice. */
  titulo?: string;
  panelAbierto: boolean;
  /** "Solo mapa": sin barra ni panel. */
  enfoque?: boolean;
  /** Pestaña a la que vuelve el foco cuando un cambio de disposición lo pierde. */
  pestanaActiva: PestanaPanel;
  /** Pestaña marcada con el panel abierto; por defecto la activa. null: ninguna. */
  marcada?: PestanaPanel | null;
  onAbrirPestana: (pestana: PestanaPanel) => void;
  onCerrarPanel: () => void;
  /** La pantalla tiene atajos de teclado y los anuncia. */
  conAtajos?: boolean;
  /** Mapa y lo que flota sobre él; `solape` es el ancho que tapa el panel flotante. */
  mapa: (zona: { solape: number; celular: boolean }) => React.ReactNode;
  /** Contenido del panel abierto, bajo las pestañas. */
  panel: React.ReactNode;
  children?: React.ReactNode;
}

export const AreaMapaPanel: React.FC<AreaMapaPanelProps> = ({
  titulo,
  panelAbierto,
  enfoque = false,
  pestanaActiva,
  marcada = pestanaActiva,
  onAbrirPestana,
  onCerrarPanel,
  conAtajos = true,
  mapa,
  panel,
  children,
}) => {
  // Con poco ancho el panel se superpone al mapa.
  const flotantes = useConsultaMedios(CONSULTA_PANELES_FLOTANTES);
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

  const columnas = columnasOperacion({ panelAbierto, flotantes, enfoque });
  // Bajo 1280 px el panel flota sobre el mapa: el encuadre, sus controles y sus avisos usan lo que queda libre.
  const tamanoArea = useTamanoElemento(refArea);
  const solape = flotantes && !celular && panelAbierto && !enfoque ? solapeDelPanel(tamanoArea.ancho) : 0;

  const zonaMapa = (
    // El mapa llena toda su columna: la ciudad queda al centro, sin deformarse, y los controles en los márgenes.
    <div key="mapa" data-zona="mapa" onFocus={() => (zonaConFoco.current = 'mapa')} className={`relative flex min-h-0 min-w-0 overflow-hidden ${celular ? 'flex-1' : ''}`}>
      {mapa({ solape, celular })}
    </div>
  );
  const zonaTrabajo = (
    <div key="trabajo" data-zona="trabajo" onFocus={() => (zonaConFoco.current = 'trabajo')} className={`flex min-h-0 min-w-0 ${celular ? 'shrink-0' : 'justify-end'} ${flotantes ? '' : 'relative'}`}>
      {!enfoque &&
        (panelAbierto ? (
          <div
            className={`flex h-full min-h-0 flex-col border-l border-neutral-200 bg-superficie ${
              celular
                ? 'absolute inset-0 z-40'
                : flotantes
                  ? 'absolute inset-y-0 right-0 z-30 w-[min(360px,calc(100%-72px))] shadow-overlay'
                  : 'relative w-full'
            }`}
          >
            {!celular && <LenguetaPanel etiqueta="Ocultar panel" titulo={conAtajos ? 'Ocultar panel ( ] )' : 'Ocultar panel'} onClick={onCerrarPanel} />}
            <BarraInstrumentos forma="tablero" activa={marcada} conAtajos={conAtajos} onSeleccionar={onAbrirPestana} onOcultar={celular ? onCerrarPanel : undefined} />
            {panel}
          </div>
        ) : (
          <BarraInstrumentos forma={celular ? 'fila' : 'riel'} activa={null} conAtajos={conAtajos} onSeleccionar={onAbrirPestana} />
        ))}
    </div>
  );

  return (
    <div ref={refArea} data-area className="relative flex-1 min-h-0 min-w-0 bg-fondo [container-type:size]">
      {titulo && <h1 className="sr-only">{titulo}</h1>}
      {/* 100cqh es el alto del área, que ya descuenta las barras de arriba. Las claves conservan el mapa al reordenar. */}
      <div
        className={celular ? 'flex h-full flex-col' : 'grid h-full'}
        style={celular ? undefined : { gridTemplateRows: 'minmax(0,1fr)', gridTemplateColumns: columnas }}
      >
        {[zonaMapa, zonaTrabajo]}
      </div>
      {children}
    </div>
  );
};
