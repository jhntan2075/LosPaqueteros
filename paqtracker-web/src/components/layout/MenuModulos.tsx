import React, { useEffect, useId, useRef, useState } from 'react';
import { Menu, X, type LucideIcon } from 'lucide-react';
import logo from '../../assets/marca/logo.svg';
import { cn } from '../../lib/clases';
import type { TabModulo } from './TopNavbar';

// Menú de módulos del celular: en la barra no caben las cinco pestañas, así que van en un desplegable de un solo
// nivel, junto con lo que tampoco cabe (tema y salir, que llegan como `children`).

interface MenuModulosProps {
  modulos: { id: TabModulo; label: string; icon: LucideIcon }[];
  activo: TabModulo;
  onElegir: (modulo: TabModulo) => void;
  children?: React.ReactNode;
}

export const MenuModulos: React.FC<MenuModulosProps> = ({ modulos, activo, onElegir, children }) => {
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const actual = useRef<HTMLButtonElement>(null);
  const id = useId();

  // Al abrir, el foco va al módulo actual; un toque fuera del menú lo cierra.
  useEffect(() => {
    if (!abierto) return;
    actual.current?.focus();
    const alTocar = (e: PointerEvent) => {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('pointerdown', alTocar);
    return () => document.removeEventListener('pointerdown', alTocar);
  }, [abierto]);

  const alTeclear = (e: React.KeyboardEvent) => {
    // El selector de tema consume su propio Esc: ese no cierra el menú.
    if (e.key !== 'Escape' || e.defaultPrevented || !abierto) return;
    e.preventDefault();
    setAbierto(false);
    boton.current?.focus();
  };

  return (
    <div ref={contenedor} onKeyDown={alTeclear} className="relative shrink-0">
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        aria-label="Menú de módulos"
        className="flex size-11 items-center justify-center rounded-control text-neutral-900 hover:bg-neutral-100"
      >
        {abierto ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
      </button>
      {abierto && (
        <div id={id} className="absolute left-0 top-full z-50 mt-1 flex w-60 flex-col gap-1 rounded-card border border-neutral-200 bg-superficie p-2 shadow-overlay">
          <div className="flex items-center gap-2 px-2 pb-1">
            <img src={logo} alt="" aria-hidden="true" className="h-6 w-auto" />
            <span className="text-title-sm tracking-tight text-neutral-900">PaqTracker</span>
          </div>
          <nav aria-label="Navegación principal" className="flex flex-col">
            {modulos.map(({ id: modulo, label, icon: Icono }) => {
              const esActivo = modulo === activo;
              return (
                <button
                  key={modulo}
                  ref={esActivo ? actual : undefined}
                  type="button"
                  aria-current={esActivo ? 'page' : undefined}
                  onClick={() => {
                    setAbierto(false);
                    onElegir(modulo);
                  }}
                  className={cn(
                    'flex min-h-11 items-center gap-3 rounded-control px-2 text-left text-body font-medium',
                    esActivo ? 'bg-primary-100 font-semibold text-primary-700' : 'text-neutral-700 hover:bg-neutral-100',
                  )}
                >
                  <Icono className="size-4 shrink-0" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </nav>
          {children && <div className="flex flex-col gap-1 border-t border-neutral-200 pt-1">{children}</div>}
        </div>
      )}
    </div>
  );
};
