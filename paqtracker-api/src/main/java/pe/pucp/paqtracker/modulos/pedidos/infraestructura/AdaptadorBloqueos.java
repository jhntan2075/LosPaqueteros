package pe.pucp.paqtracker.modulos.pedidos.infraestructura;

import org.springframework.stereotype.Component;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.dominio.BloqueoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Implementa el puerto del modulo de ejecucion con los bloqueos que guarda este modulo.
 */
@Component
public class AdaptadorBloqueos implements PuertoBloqueos {

    private static final DateTimeFormatter FORMATO_MES = DateTimeFormatter.ofPattern("yyyyMM");

    private final RepositorioBloqueo repositorio;

    /**
     * @param repositorio persistencia de bloqueos
     */
    public AdaptadorBloqueos(RepositorioBloqueo repositorio) {
        this.repositorio = repositorio;
    }

    @Override
    public List<BloqueoFuente> delLote(String lote) {
        return repositorio.listarDelLote(lote).stream().map(AdaptadorBloqueos::aFuente).toList();
    }

    @Override
    public void vincularLote(String lote, String ejecucionId) {
        repositorio.vincularLote(lote, ejecucionId);
    }

    private static BloqueoFuente aFuente(BloqueoRegistrado bloqueo) {
        return new BloqueoFuente(YearMonth.parse(bloqueo.mesArchivo(), FORMATO_MES), bloqueo.inicioMinuto(),
                bloqueo.finMinuto(), bloqueo.puntos());
    }
}
