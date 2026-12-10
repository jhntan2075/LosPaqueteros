package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import org.springframework.stereotype.Component;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RegistroEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RepositorioEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.TipoEscenario;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Genera identificadores cortos y secuenciales por escenario ({@code S5D-001} para 5 dias,
 * {@code COL-001} para colapso). Arranca desde el mayor correlativo guardado en base para no repetir
 * codigos tras un reinicio.
 */
@Component
public class GeneradorIdSimulacion {

    private static final Map<TipoEscenario, String> PREFIJOS = Map.of(
            TipoEscenario.SIMULACION_PERIODO, "S5D",
            TipoEscenario.COLAPSO_LOGISTICO, "COL"
    );
    private static final Pattern PATRON = Pattern.compile("^([A-Z0-9]+)-(\\d+)$");

    private final RepositorioEjecucion repositorio;
    private Map<String, Integer> ultimos;

    /**
     * @param repositorio ejecuciones persistidas, para retomar el correlativo tras reiniciar
     */
    public GeneradorIdSimulacion(RepositorioEjecucion repositorio) {
        this.repositorio = repositorio;
    }

    /**
     * @param tipo escenario de la simulacion
     * @return siguiente identificador libre ({@code S5D-NNN} o {@code COL-NNN})
     */
    public synchronized String siguiente(TipoEscenario tipo) {
        String prefijo = PREFIJOS.getOrDefault(tipo, "SIM");
        if (ultimos == null) {
            ultimos = maximosExistentes();
        }
        int siguiente = ultimos.getOrDefault(prefijo, 0) + 1;
        ultimos.put(prefijo, siguiente);
        return String.format("%s-%03d", prefijo, siguiente);
    }

    private Map<String, Integer> maximosExistentes() {
        Map<String, Integer> maximos = new HashMap<>();
        for (RegistroEjecucion ejecucion : repositorio.listar()) {
            Matcher matcher = PATRON.matcher(ejecucion.id());
            if (matcher.matches()) {
                String prefijo = matcher.group(1);
                try {
                    int numero = Integer.parseInt(matcher.group(2));
                    maximos.merge(prefijo, numero, Math::max);
                } catch (NumberFormatException ignored) {
                    // Ignora correlativos que no entren en int
                }
            }
        }
        return maximos;
    }
}
