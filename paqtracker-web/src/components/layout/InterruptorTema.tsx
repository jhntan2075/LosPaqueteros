import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { fijarPreferencia } from '../../hooks/useTema';
import { useTemaOscuro } from '../../hooks/useTemaOscuro';

// Interruptor de tema, en una barra propia abajo a la izquierda: es una preferencia, no un destino, así que no va
// con los módulos. Siempre alterna entre claro y oscuro (también desde «automático»); «automático» se elige en
// Configuración. Vive en la franja de la izquierda, fuera del área del mapa, así que no tapa sus controles.

export const InterruptorTema: React.FC = () => {
  const oscuro = useTemaOscuro() === 'oscuro';
  return (
    <div className="fixed bottom-3 left-3 z-40 rounded-card border border-primary-600/30 bg-superficie p-1 shadow-xs">
      <button
        type="button"
        onClick={() => fijarPreferencia(oscuro ? 'claro' : 'oscuro')}
        aria-pressed={oscuro}
        aria-label="Modo oscuro"
        title={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        className="flex size-10 cursor-pointer items-center justify-center rounded-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      >
        {oscuro ? <Moon aria-hidden="true" className="size-[18px]" strokeWidth={1.8} /> : <Sun aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />}
      </button>
    </div>
  );
};
