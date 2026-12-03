package pe.pucp.paqtracker.modulos.difusion.aplicacion.dto;

/**
 * Intervalo en que la unidad esta detenida dentro de su tramo (refrigerio). El front no la mueve durante
 * la pausa, igual que el reloj del planificador.
 *
 * @param inicioMs inicio de la pausa, epoch en milisegundos simulados
 * @param finMs    fin de la pausa, epoch en milisegundos simulados
 */
public record PausaEnTramo(long inicioMs, long finMs) {
}
