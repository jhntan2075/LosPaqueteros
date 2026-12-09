import { createContext } from 'react';

export interface ValorTiempos {
  /** Reloj de la operación día a día ("8 nov 2026 · 22:38:12"); sin valor en Simulación, donde manda el de la corrida. */
  reloj?: string;
  turno?: string;
  conectado: boolean;
}

/**
 * Lo que dicen cuán fresco es el dato: reloj de la operación, turno y conexión. Lo pintan donde haya sitio
 * (sobre el mapa de Operación y a la derecha del encabezado de cada página). Null fuera de la aplicación
 * (pruebas que montan una pantalla sola): no se pinta nada.
 */
export const ContextoTiempos = createContext<ValorTiempos | null>(null);
