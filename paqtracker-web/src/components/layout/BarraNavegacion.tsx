import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutGrid, LogOut, PackagePlus, PlayCircle, Settings, type LucideIcon } from 'lucide-react';
import logo from '../../assets/marca/logo.svg';
import { CONSULTA_CELULAR, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useTema } from '../../hooks/useTema';
import { cn } from '../../lib/clases';
import { useSesion } from '../sesion/contextoSesion';
import { InterruptorTema } from './InterruptorTema';

// Navegación entre los cuatro módulos. En pantallas anchas es un riel flotante a la izquierda: solo íconos
// (48 px) y, si el puntero se queda quieto sobre él un momento, se despliega con los nombres, sin botón para
// abrirlo ni cerrarlo. Flota sobre el borde izquierdo: el mapa conserva la proporción 70:50 y el sitio que
// sobra a sus lados es el que usa el riel. En celular es una barra inferior con ícono y nombre siempre
// visibles (zona del pulgar). Al pie del riel, Salir. El interruptor de tema (claro/oscuro) va en una barra propia abajo a la
// izquierda (InterruptorTema); en celular tema y Salir están en Configuración, que además ofrece el tema automático. La conexión va junto al reloj de la operación.

export type TabModulo = 'operacion' | 'pedidos' | 'simulacion' | 'configuracion';

const MODULOS: { id: TabModulo; etiqueta: string; icono: LucideIcon }[] = [
  { id: 'operacion', etiqueta: 'Operación', icono: LayoutGrid },
  { id: 'pedidos', etiqueta: 'Pedidos', icono: PackagePlus },
  { id: 'simulacion', etiqueta: 'Simulación', icono: PlayCircle },
  { id: 'configuracion', etiqueta: 'Configuración', icono: Settings },
];

/** Cuánto debe quedarse quieto el puntero sobre el riel para que muestre los nombres. */
export const ESPERA_DESPLIEGUE_MS = 500;
/** Margen al salir el puntero antes de plegar, para no parpadear si roza el borde. */
const ESPERA_PLIEGUE_MS = 200;
/** Con un toque (sin puntero que se quede encima) los nombres se muestran este tiempo. */
const MUESTRA_TOQUE_MS = 2500;

interface BarraNavegacionProps {
  tabActiva: TabModulo;
  onCambiarTab: (tab: TabModulo) => void;
}

export const BarraNavegacion: React.FC<BarraNavegacionProps> = ({ tabActiva, onCambiarTab }) => {
  const celular = useConsultaMedios(CONSULTA_CELULAR);
  // La navegación está siempre montada: mantiene aplicado el tema y, en automático, lo sigue si cambia el del sistema.
  useTema();
  return celular ? (
    <BarraInferior tabActiva={tabActiva} onCambiarTab={onCambiarTab} />
  ) : (
    <>
      <RielNavegacion tabActiva={tabActiva} onCambiarTab={onCambiarTab} />
      <InterruptorTema />
    </>
  );
};

const BarraInferior: React.FC<BarraNavegacionProps> = ({ tabActiva, onCambiarTab }) => (
  <nav
    aria-label="Navegación principal"
    className="fixed inset-x-0 bottom-0 z-[45] flex h-14 select-none border-t border-primary-600/30 bg-superficie shadow-xs"
  >
    {MODULOS.map(({ id, etiqueta, icono: Icono }) => {
      const activo = id === tabActiva;
      return (
        <button
          key={id}
          type="button"
          onClick={() => onCambiarTab(id)}
          aria-current={activo ? 'page' : undefined}
          className={cn(
            'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-caption font-medium',
            activo ? 'font-semibold text-primary-700' : 'text-neutral-600 active:bg-neutral-100',
          )}
        >
          {/* Mismo fondo en todos: el módulo actual se marca con un solo azul (ícono, nombre y la línea de arriba). */}
          {activo && <span aria-hidden="true" className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-primary-700" />}
          <Icono aria-hidden="true" className="size-5" strokeWidth={activo ? 2.2 : 1.8} />
          <span className="max-w-full truncate px-1">{etiqueta}</span>
        </button>
      );
    })}
  </nav>
);

const RielNavegacion: React.FC<BarraNavegacionProps> = ({ tabActiva, onCambiarTab }) => {
  const sesion = useSesion();
  const [desplegado, setDesplegado] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const riel = useRef<HTMLElement>(null);

  const cancelar = useCallback(() => {
    if (espera.current) clearTimeout(espera.current);
    espera.current = null;
  }, []);
  const programar = useCallback(
    (ms: number, desplegar: boolean) => {
      cancelar();
      espera.current = setTimeout(() => setDesplegado(desplegar), ms);
    },
    [cancelar],
  );
  useEffect(() => cancelar, [cancelar]);

  // Solo el ratón espera: con el dedo no hay "quedarse encima", y con el teclado el foco despliega al instante.
  const alEntrar = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') programar(ESPERA_DESPLIEGUE_MS, true);
  };
  const alSalir = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') programar(ESPERA_PLIEGUE_MS, false);
  };
  const alTocar = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    setDesplegado(true);
    programar(MUESTRA_TOQUE_MS, false);
  };
  const alEnfocar = (e: React.FocusEvent) => {
    // Un clic también enfoca: solo el foco que llega por teclado (focus-visible) despliega.
    if (e.target.matches(':focus-visible')) {
      cancelar();
      setDesplegado(true);
    }
  };
  const alDesenfocar = (e: React.FocusEvent) => {
    if (!riel.current?.contains(e.relatedTarget as Node | null)) programar(0, false);
  };
  const alTeclear = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && desplegado) {
      cancelar();
      setDesplegado(false);
    }
  };
  // Elegir con el ratón repliega: el contenido nuevo no debe quedar tapado mientras el puntero sigue encima.
  const elegir = (tab: TabModulo, e: React.MouseEvent) => {
    if (e.detail > 0) {
      cancelar();
      setDesplegado(false);
    }
    onCambiarTab(tab);
  };

  const etiqueta = (texto: string) => (
    <span className={cn('truncate whitespace-nowrap transition-opacity duration-150', desplegado ? 'opacity-100' : 'sr-only opacity-0')}>{texto}</span>
  );
  const clase = (activo: boolean) =>
    cn(
      'relative flex h-10 w-full shrink-0 cursor-pointer items-center gap-3 rounded-control px-[11px] text-left text-body font-medium transition-colors',
      activo
        ? 'bg-primary-50 font-semibold text-primary-700 hover:bg-primary-100/70'
        : 'text-neutral-600 hover:bg-primary-50/70 hover:text-primary-700',
    );

  return (
    <>
      {desplegado && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[39] bg-neutral-950/15 backdrop-blur-[1px] transition-opacity duration-150 motion-reduce:transition-none"
        />
      )}
      <nav
        ref={riel}
        aria-label="Navegación principal"
        data-desplegado={desplegado}
        onPointerEnter={alEntrar}
        onPointerLeave={alSalir}
        onPointerDown={alTocar}
        onFocus={alEnfocar}
        onBlur={alDesenfocar}
        onKeyDown={alTeclear}
        className={cn(
          'fixed left-3 top-3 z-40 flex select-none flex-col gap-1 overflow-hidden rounded-card border border-primary-600/30 bg-superficie p-1',
          'transition-[width,box-shadow] duration-150 motion-reduce:transition-none',
          desplegado ? 'w-48 shadow-md' : 'w-12 shadow-xs',
        )}
      >
      <div aria-hidden="true" className="mb-1 flex h-10 shrink-0 items-center gap-3 px-[7px]">
        <img src={logo} alt="" className="h-[26px] w-[26px] shrink-0 object-contain" />
        <span className={cn('truncate text-title-sm tracking-tight text-neutral-900 transition-opacity duration-150', desplegado ? 'opacity-100' : 'opacity-0')}>
          PaqTracker
        </span>
      </div>
      {MODULOS.map(({ id, etiqueta: texto, icono: Icono }) => {
        const activo = id === tabActiva;
        return (
          <button
            key={id}
            type="button"
            onClick={(e) => elegir(id, e)}
            aria-current={activo ? 'page' : undefined}
            className={clase(activo)}
          >
            {/* El actual lleva fondo azul suave junto con el ícono, el nombre y esta línea. */}
            {activo && <span aria-hidden="true" className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-primary-700" />}
            <Icono aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={activo ? 2.2 : 1.8} />
            {etiqueta(texto)}
          </button>
        );
      })}
      {sesion && (
        <div className="mt-1 flex flex-col border-t border-neutral-200 pt-2">
          <button
            type="button"
            onClick={sesion.cerrarSesion}
            aria-label="Cerrar sesión"
            title={desplegado ? `Cerrar la sesión de ${sesion.usuario}` : undefined}
            // Salir es una acción distinta a navegar y termina la sesión: tono rojizo en reposo y al pasar el ratón.
            className={cn(clase(false), 'text-critical-700 hover:bg-critical-50 hover:text-critical-700')}
          >
            <LogOut aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.8} />
            {etiqueta('Salir')}
          </button>
        </div>
      )}
      </nav>
    </>
  );
};
