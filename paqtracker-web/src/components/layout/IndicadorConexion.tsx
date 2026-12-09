import React from 'react';
import { Radio } from 'lucide-react';
import { cn } from '../../lib/clases';
import { Insignia } from '../ui/Insignia';
import { FONDO_TONO } from '../ui/tonos';

// Estado de la conexión en vivo con el servidor. Callado cuando todo va bien y explícito cuando falla
// (heurística 1 de Nielsen): conectado es una insignia sobria, sin conexión pasa a crítico y con texto.
// Vive junto a los relojes de la operación (no en la barra de navegación): ambos dicen cuán fresco es el dato.

interface IndicadorConexionProps {
  conectado: boolean;
  /**
   * Sobre el mapa solo queda el ícono (con su nombre para el lector): el aviso de dato atrasado ya dice con
   * palabras qué pasa y desde cuándo, y repetirlo ahí estorbaría. Sin conexión el ícono pasa a crítico.
   */
  compacto?: boolean;
}

export const IndicadorConexion: React.FC<IndicadorConexionProps> = ({ conectado, compacto = false }) => {
  const nombre = conectado ? 'Conectado' : 'Sin conexión';
  const explicacion = conectado ? 'Conectado: el estado llega en vivo desde el servidor' : 'Sin conexión con el servidor: reintentando';
  const icono = (
    <Radio aria-hidden="true" className={cn('size-3', conectado ? 'animate-pulse text-primary-700' : 'text-critical-600')} />
  );
  if (compacto) {
    return (
      <span
        role="img"
        aria-label={nombre}
        title={explicacion}
        className={cn('inline-flex h-7 shrink-0 items-center rounded-full px-2.5', FONDO_TONO[conectado ? 'primary' : 'critical'])}
      >
        {icono}
      </span>
    );
  }
  return (
    <Insignia tono={conectado ? 'primary' : 'critical'} title={explicacion} className="shrink-0 px-2.5 py-1 font-sans font-semibold">
      {icono}
      <span>{nombre}</span>
    </Insignia>
  );
};
