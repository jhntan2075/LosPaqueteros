package pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto;

import java.util.List;

/**
 * Resultado de registrar bloqueos en la operacion dia a dia, a mano o por archivo.
 *
 * @param registrados       bloqueos que quedaron registrados; cero si el archivo tenia errores
 * @param replanifico       verdadero si el registro disparo una planificacion
 * @param rutasRecalculadas unidades en ruta que se re-trazaron para rodear los bloqueos
 * @param errores           una descripcion por linea invalida del archivo; vacio si se registro
 * @param lineasInvalidas   numeros de las lineas invalidas, empezando en 1
 */
public record RespuestaRegistroBloqueos(int registrados, boolean replanifico, int rutasRecalculadas,
                                        List<String> errores, List<Integer> lineasInvalidas) {

    /**
     * @param registrados       bloqueos registrados
     * @param replanifico       si hubo planificacion
     * @param rutasRecalculadas unidades re-trazadas
     * @param errores           errores por linea
     * @param lineasInvalidas   lineas invalidas
     */
    public RespuestaRegistroBloqueos {
        errores = List.copyOf(errores);
        lineasInvalidas = List.copyOf(lineasInvalidas);
    }
}
