// Velocidades que se pueden elegir para una simulación, antes de iniciarla o mientras corre. Son las mismas
// que acepta paqtracker-api (VelocidadSimulacion.PERMITIDAS): k = minutos simulados por minuto real.

export interface OpcionVelocidad {
  factor: number;
  etiqueta: string;
  /** Cuánto tiempo simulado avanza en un minuto real. */
  ritmo: string;
}

export const VELOCIDADES: OpcionVelocidad[] = [
  { factor: 180, etiqueta: '×180', ritmo: '3 h por minuto' },
  { factor: 600, etiqueta: '×600', ritmo: '10 h por minuto' },
  { factor: 1440, etiqueta: '×1440', ritmo: '1 día por minuto' },
  { factor: 3600, etiqueta: '×3600', ritmo: '2,5 días por minuto' },
];

/** La del servidor por defecto: la simulación de 5 días dura unos 40 min. */
export const VELOCIDAD_POR_DEFECTO = 180;

/** Minutos reales que tarda en simular `dias` días a la velocidad `factor`. */
export const minutosReales = (dias: number, factor: number) => (dias * 1440) / factor;

const decimal = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

/**
 * Lo que significa el factor k para quien lee el informe: k min simulados por min real es lo mismo que
 * k s simulados por s real, así que ×180 = "1 s real = 3 min simulados".
 */
export function equivalenciaFactor(factor: number): string {
  const segundos = factor;
  const simulado =
    segundos >= 3600 ? `${decimal(segundos / 3600)} h` : segundos >= 60 ? `${decimal(segundos / 60)} min` : `${decimal(segundos)} s`;
  return `1 s real = ${simulado} simulados`;
}

/** "×180 · 1 s real = 3 min simulados (3 h por minuto)". */
export function describirFactor(factor: number): string {
  const ritmo = VELOCIDADES.find((v) => v.factor === factor)?.ritmo;
  return `×${factor} · ${equivalenciaFactor(factor)}${ritmo ? ` (${ritmo})` : ''}`;
}
