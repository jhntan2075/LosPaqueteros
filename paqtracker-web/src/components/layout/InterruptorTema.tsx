import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { fijarPreferencia } from '../../hooks/useTema';
import { useTemaOscuro } from '../../hooks/useTemaOscuro';

// Interruptor de tema, en una barra propia abajo a la izquierda: es una preferencia, no un destino, así que no va
// con los módulos. Muestra los dos modos a la vez, sol arriba y luna abajo, y un deslizador marca el activo: el estado
// se ve sin tocarlo. Es vertical para no ensanchar la franja (mide lo mismo que el riel). Siempre alterna entre claro
// y oscuro (también desde «automático»); «automático» se elige en Configuración. Vive en la franja de la izquierda,
// fuera del área del mapa, así que no tapa sus controles.

export const InterruptorTema: React.FC = () => {
  const oscuro = useTemaOscuro() === 'oscuro';
  return (
    <div className="fixed bottom-3 left-3 z-40 rounded-card border border-primary-600/30 bg-superficie p-1 shadow-xs">
      <button
        type="button"
        role="switch"
        aria-checked={oscuro}
        aria-label="Modo oscuro"
        title={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        onClick={() => fijarPreferencia(oscuro ? 'claro' : 'oscuro')}
        className="relative flex w-10 cursor-pointer flex-col rounded-full bg-neutral-100 p-0.5 hover:bg-neutral-200"
      >
        {/* Deslizador: baja a la luna en modo oscuro (sin movimiento si se pidió reducirlo). */}
        <span
          aria-hidden="true"
          data-deslizador
          className={`absolute left-0.5 top-0.5 size-9 rounded-full border border-primary-600/30 bg-superficie shadow-xs transition-transform duration-200 motion-reduce:transition-none ${oscuro ? 'translate-y-9' : ''}`}
        />
        <span aria-hidden="true" className={`relative grid size-9 place-items-center ${oscuro ? 'text-neutral-600' : 'text-primary-700'}`}>
          <Sun className="size-[18px]" strokeWidth={1.8} />
        </span>
        <span aria-hidden="true" className={`relative grid size-9 place-items-center ${oscuro ? 'text-primary-700' : 'text-neutral-600'}`}>
          <Moon className="size-[18px]" strokeWidth={1.8} />
        </span>
      </button>
    </div>
  );
};
