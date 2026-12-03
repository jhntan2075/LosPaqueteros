package pe.pucp.paqtracker.modulos.pedidos.infraestructura;

import org.springframework.stereotype.Component;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoMantenimiento.MantenimientoFuente;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoMantenimientoSubido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioMantenimientoSubido;
import java.time.LocalDate;
import java.util.List;

/**
 * Implementa el puerto del modulo de ejecucion con los planes de mantenimiento subidos que guarda este modulo.
 */
@Component
public class AdaptadorMantenimientoSubido implements PuertoMantenimientoSubido {

    private final RepositorioMantenimientoSubido repositorio;

    /**
     * @param repositorio persistencia de los planes subidos
     */
    public AdaptadorMantenimientoSubido(RepositorioMantenimientoSubido repositorio) {
        this.repositorio = repositorio;
    }

    @Override
    public List<MantenimientoFuente> entre(String lote, LocalDate desde, LocalDate hasta) {
        return repositorio.listarDelLoteEntre(lote, desde, hasta).stream()
                .map(m -> new MantenimientoFuente(m.fecha(), m.tipo(), m.correlativo())).toList();
    }

    @Override
    public void vincularLote(String lote, String ejecucionId) {
        repositorio.vincularLote(lote, ejecucionId);
    }
}
