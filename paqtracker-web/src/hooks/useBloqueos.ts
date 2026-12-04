import { clienteApi } from '../services/clienteApi';
import type { RegistroBloqueosApi, SolicitudBloqueoApi } from '../types/api';

/** Registro de bloqueos del día a día: a mano o con un archivo bloqueo.AAAAMM.txt. */
export function useBloqueos(): {
  registrar: (bloqueo: SolicitudBloqueoApi) => Promise<RegistroBloqueosApi>;
  subirArchivo: (archivo: File) => Promise<RegistroBloqueosApi>;
} {
  return { registrar: clienteApi.registrarBloqueo, subirArchivo: clienteApi.subirBloqueosDiaADia };
}
