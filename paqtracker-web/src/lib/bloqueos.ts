import { MALLA_ALTO_KM, MALLA_ANCHO_KM } from '../config/dominio';
import type { CoordenadaApi } from '../types/api';
import type { DatosOperacion } from '../types/operacion';

// Bloqueos registrados en vivo en el día a día. La validación es la misma que hace la API (y el archivo del
// curso): al menos dos vértices dentro de la malla y tramos horizontales o verticales. Se repite aquí para
// avisar mientras se escribe, sin esperar al servidor.

/** Vértices leídos de "x1,y1,x2,y2[,...]", o el motivo por el que no se pueden usar. */
export type LecturaPuntos = { puntos: CoordenadaApi[]; error: null } | { puntos: null; error: string };

export function leerPuntos(texto: string): LecturaPuntos {
  const partes = texto.split(',').map((p) => p.trim());
  if (texto.trim() === '' || partes.some((p) => !/^\d+$/.test(p))) {
    return { puntos: null, error: 'Escribe los vértices como números enteros separados por comas.' };
  }
  if (partes.length % 2 !== 0) return { puntos: null, error: 'Falta una coordenada: cada vértice lleva x e y.' };
  const numeros = partes.map(Number);
  const puntos: CoordenadaApi[] = [];
  for (let i = 0; i < numeros.length; i += 2) puntos.push({ x: numeros[i], y: numeros[i + 1] });
  if (puntos.length < 2) return { puntos: null, error: 'Se necesitan al menos dos vértices.' };
  const fuera = puntos.find((p) => p.x > MALLA_ANCHO_KM || p.y > MALLA_ALTO_KM);
  if (fuera) {
    return { puntos: null, error: `(${fuera.x},${fuera.y}) está fuera de la malla de ${MALLA_ANCHO_KM}×${MALLA_ALTO_KM} km.` };
  }
  for (let i = 1; i < puntos.length; i++) {
    const [a, b] = [puntos[i - 1], puntos[i]];
    if (a.x !== b.x && a.y !== b.y) {
      return { puntos: null, error: `El tramo (${a.x},${a.y})–(${b.x},${b.y}) es diagonal: solo horizontales o verticales.` };
    }
  }
  return { puntos, error: null };
}

/** Si la ejecución admite registrar bloqueos en vivo y, si no, el motivo para mostrarlo. */
export function admisionDeBloqueos(datos: DatosOperacion): { admite: boolean; motivo?: string } {
  if (datos.tipoEscenario !== 'DIA_A_DIA') {
    return { admite: false, motivo: 'Los bloqueos de una simulación se suben con su archivo al crearla.' };
  }
  if (datos.estadoEjecucion !== 'EN_CURSO' && datos.estadoEjecucion !== 'PAUSADA') {
    return { admite: false, motivo: 'La operación terminó: no admite bloqueos.' };
  }
  return { admite: true };
}
