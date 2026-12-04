package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto;

/**
 * Bloqueo que se registra en una ejecucion en curso, en minutos de su linea de tiempo. En el dia a dia el minuto
 * cero es la medianoche del primer dia del mes, igual que en el archivo {@code bloqueo.AAAAMM.txt}.
 *
 * @param inicioMinuto inicio de la vigencia
 * @param finMinuto    fin de la vigencia
 * @param puntos       coordenadas de la polilinea, {@code x1,y1,x2,y2[,...]}
 */
public record SolicitudBloqueoEnVivo(int inicioMinuto, int finMinuto, String puntos) {
}
