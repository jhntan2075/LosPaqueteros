// Modelos de vista del módulo Simulación (configuración de escenario, corrida, informe).

/** Escenarios que se configuran aquí; el día a día corre en Operación. */
export type EscenarioSimulacion = 'SIMULACION_PERIODO' | 'COLAPSO_LOGISTICO';

export type TipoArchivo = 'pedidos' | 'bloqueos' | 'mantenimiento';

export interface ArchivoCargado {
  nombre: string;
  /** Mes al que se cargó, YYYYMM. En mantenimiento, el que cubre el archivo (YYYYMM o YYYYMM-YYYYMM). */
  mes: string;
  registros: number;
  /** Números de línea (1-based) que no respetan el formato; con alguna, el servidor no guarda el archivo. */
  lineasInvalidas: number[];
  guardado: boolean;
  /** Lote en la base (pedidos o bloqueos) que usará solo esta corrida. Null si no se guardó. */
  lote: string | null;
}

/**
 * Estado de la corrida para el encabezado: en ejecución, pausada (el reloj se detuvo y se puede reanudar),
 * colapsada, completada (llegó a su horizonte) o detenida (alguien la detuvo antes de su horizonte).
 */
export type EstadoCorrida = 'EJECUCION' | 'PAUSADA' | 'COLAPSO' | 'COMPLETADA' | 'DETENIDA';

/** Marca sobre la línea de avance: minuto simulado desde el inicio de la corrida. */
export interface MarcaAvance {
  id: string;
  minuto: number;
  tipo: 'INCIDENCIA' | 'PLANIFICADOR';
}
