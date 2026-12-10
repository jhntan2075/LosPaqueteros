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
  /**
   * Sobre la franja de color de la simulación: píldora con el borde y el texto de la franja, como sus botones.
   * El nombre se lee desde pantallas grandes; más angosto queda el ícono (con su nombre para el lector).
   * Sin conexión pasa a fondo crítico con el texto siempre visible.
   */
  sobreColor?: boolean;
  /** Una línea de texto con su ícono, sin fondo: bajo el turno en la tarjeta de Operación, como el resto del detalle. */
  texto?: boolean;
}

export const IndicadorConexion: React.FC<IndicadorConexionProps> = ({ conectado, compacto = false, sobreColor = false, texto = false }) => {
  const nombre = conectado ? 'Conectado' : 'Sin conexión';
  const explicacion = conectado ? 'Conectado: el estado llega en vivo desde el servidor' : 'Sin conexión con el servidor: reintentando';
  if (texto) {
    return (
      <span
        role="status"
        title={explicacion}
        data-conexion={conectado ? 'conectado' : 'sin-conexion'}
        className={cn('inline-flex items-center gap-1 whitespace-nowrap text-caption', conectado ? 'text-primary-700' : 'font-semibold text-critical-700')}
      >
        <Radio aria-hidden="true" className={cn('size-3', conectado && 'motion-safe:animate-pulse')} />
        {nombre}
      </span>
    );
  }
  if (sobreColor) {
    return (
      <span
        role="status"
        title={explicacion}
        data-conexion={conectado ? 'conectado' : 'sin-conexion'}
        className={cn(
          'inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-semibold',
          conectado ? 'border border-sobre-color/60 text-sobre-color' : 'bg-critical-50 text-critical-700 ring-1 ring-sobre-color',
        )}
      >
        <Radio aria-hidden="true" className={cn('size-3.5', conectado && 'motion-safe:animate-pulse')} />
        <span className={conectado ? 'max-lg:sr-only' : undefined}>{nombre}</span>
      </span>
    );
  }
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
