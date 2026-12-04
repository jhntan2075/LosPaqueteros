package pe.pucp.paqtracker.modulos.pedidos.presentacion;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioMantenimientoSubido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioPedido;

/**
 * Al terminar de iniciar la API, antes de que arranque el dia a dia: borra los lotes de pedidos, bloqueos y
 * mantenimiento subidos para simulaciones que nunca se crearon. La API no carga datos al arrancar: la solucion no
 * trae datos historicos ni proyectados precargados.
 */
@Component
public class ArranquePedidos {

    /** Corre antes que el arranque de las ejecuciones. */
    public static final int ORDEN = Ordered.HIGHEST_PRECEDENCE;

    private static final Logger LOGGER = LoggerFactory.getLogger(ArranquePedidos.class);

    private final RepositorioPedido repositorio;
    private final RepositorioBloqueo repositorioBloqueos;
    private final RepositorioMantenimientoSubido repositorioMantenimiento;

    /**
     * @param repositorio              persistencia de pedidos
     * @param repositorioBloqueos      persistencia de los bloqueos subidos
     * @param repositorioMantenimiento persistencia de los planes de mantenimiento subidos
     */
    public ArranquePedidos(RepositorioPedido repositorio,
                           RepositorioBloqueo repositorioBloqueos,
                           RepositorioMantenimientoSubido repositorioMantenimiento) {
        this.repositorio = repositorio;
        this.repositorioBloqueos = repositorioBloqueos;
        this.repositorioMantenimiento = repositorioMantenimiento;
    }

    /**
     * Limpia los lotes huerfanos.
     */
    @EventListener(ApplicationReadyEvent.class)
    @Order(ORDEN)
    public void arrancar() {
        int huerfanos = repositorio.borrarLotesSinEjecucion();
        if (huerfanos > 0) {
            LOGGER.info("Se borraron {} pedidos de archivos subidos que ninguna simulacion uso", huerfanos);
        }
        int bloqueosHuerfanos = repositorioBloqueos.borrarLotesSinEjecucion();
        if (bloqueosHuerfanos > 0) {
            LOGGER.info("Se borraron {} bloqueos de archivos subidos que ninguna simulacion uso", bloqueosHuerfanos);
        }
        int mantenimientosHuerfanos = repositorioMantenimiento.borrarLotesSinEjecucion();
        if (mantenimientosHuerfanos > 0) {
            LOGGER.info("Se borraron {} mantenimientos de archivos subidos que ninguna simulacion uso",
                    mantenimientosHuerfanos);
        }
    }
}
