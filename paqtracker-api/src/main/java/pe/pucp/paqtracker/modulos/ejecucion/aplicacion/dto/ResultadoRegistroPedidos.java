package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto;

import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.PedidoEnMapa;
import java.util.List;

/**
 * Resultado de registrar varios pedidos en vivo con una sola replanificacion (pedidos por archivo en el dia a dia).
 *
 * @param ejecucionId          ejecucion en la que quedaron registrados
 * @param pedidos              pedidos con su estado tras la replanificacion, en el orden de la solicitud
 * @param replanifico          verdadero si el registro disparo una planificacion
 * @param tiempoComputoMs      Ta de esa planificacion, o -1 si no hubo
 * @param unidadesDespachadas  unidades que salieron en esa planificacion
 */
public record ResultadoRegistroPedidos(String ejecucionId, List<PedidoEnMapa> pedidos, boolean replanifico,
                                       long tiempoComputoMs, int unidadesDespachadas) {

    /**
     * @param ejecucionId         ejecucion
     * @param pedidos             pedidos registrados
     * @param replanifico         si hubo planificacion
     * @param tiempoComputoMs     Ta, o -1
     * @param unidadesDespachadas unidades despachadas
     */
    public ResultadoRegistroPedidos {
        pedidos = List.copyOf(pedidos);
    }
}
