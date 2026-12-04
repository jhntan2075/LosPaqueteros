package pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto;

import java.util.List;

/**
 * Resultado de registrar en la operacion dia a dia los pedidos de un archivo, con una sola replanificacion.
 *
 * @param registrados         pedidos registrados; cero si el archivo tenia errores
 * @param codigos             codigos de los pedidos registrados, en el orden del archivo
 * @param replanifico         verdadero si el registro disparo una planificacion
 * @param tiempoComputoMs     Ta de esa planificacion, o -1 si no hubo
 * @param unidadesDespachadas unidades que salieron en esa planificacion
 * @param errores             una descripcion por linea invalida; vacio si se registro
 * @param lineasInvalidas     numeros de las lineas invalidas, empezando en 1
 */
public record RespuestaRegistroPedidosArchivo(int registrados, List<String> codigos, boolean replanifico,
                                              long tiempoComputoMs, int unidadesDespachadas, List<String> errores,
                                              List<Integer> lineasInvalidas) {

    /**
     * @param registrados         pedidos registrados
     * @param codigos             codigos de los pedidos
     * @param replanifico         si hubo planificacion
     * @param tiempoComputoMs     Ta, o -1
     * @param unidadesDespachadas unidades despachadas
     * @param errores             errores por linea
     * @param lineasInvalidas     lineas invalidas
     */
    public RespuestaRegistroPedidosArchivo {
        codigos = List.copyOf(codigos);
        errores = List.copyOf(errores);
        lineasInvalidas = List.copyOf(lineasInvalidas);
    }
}
