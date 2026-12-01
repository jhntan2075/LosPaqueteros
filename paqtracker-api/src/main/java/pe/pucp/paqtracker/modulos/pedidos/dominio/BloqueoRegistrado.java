package pe.pucp.paqtracker.modulos.pedidos.dominio;

/**
 * Bloqueo guardado en la base: una linea de un archivo {@code bloqueo.AAMM.txt} subido para una corrida.
 *
 * @param lote         lote del archivo, que usa solo la corrida que se crea con el
 * @param mesArchivo   mes del archivo (YYYYMM)
 * @param orden        posicion en el archivo
 * @param inicioMinuto inicio de la vigencia, en minutos desde la medianoche del primer dia del mes
 * @param finMinuto    fin de la vigencia, en minutos desde la medianoche del primer dia del mes
 * @param puntos       coordenadas de la polilinea tal como vienen en el archivo (x1,y1,x2,y2[,...])
 */
public record BloqueoRegistrado(String lote, String mesArchivo, int orden, int inicioMinuto, int finMinuto,
                                String puntos) {
}
