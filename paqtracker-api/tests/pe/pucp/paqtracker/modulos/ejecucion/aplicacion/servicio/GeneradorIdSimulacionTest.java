package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import org.junit.jupiter.api.Test;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudCreacionEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.EstadoEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RegistroEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RepositorioEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.ResultadoEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.TipoEscenario;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;

class GeneradorIdSimulacionTest {

    @Test
    void generaCorrelativoDesdeElMayorExistente() {
        RepositorioEjecucion repositorio = new RepositorioEjecucion() {
            @Override
            public void guardar(RegistroEjecucion registro) {
            }

            @Override
            public Optional<RegistroEjecucion> buscar(String id) {
                return Optional.empty();
            }

            @Override
            public List<RegistroEjecucion> listar() {
                return List.of(registro("periodo-abc12345"), registro("S5D-002"), registro("S5D-009"), registro("COL-004"));
            }

            @Override
            public int cerrarInterrumpidas(Instant finalizadaEn) {
                return 0;
            }
        };

        GeneradorIdSimulacion generador = new GeneradorIdSimulacion(repositorio);

        assertEquals("S5D-010", generador.siguiente(TipoEscenario.SIMULACION_PERIODO));
        assertEquals("S5D-011", generador.siguiente(TipoEscenario.SIMULACION_PERIODO));
        assertEquals("COL-005", generador.siguiente(TipoEscenario.COLAPSO_LOGISTICO));
        assertEquals("COL-006", generador.siguiente(TipoEscenario.COLAPSO_LOGISTICO));
    }

    @Test
    void usaNombrePropioRecortadoODefectoSiEstaVacio() {
        var conNombre = new SolicitudCreacionEjecucion("SIMULACION_PERIODO", LocalDate.of(2026, 3, 3), 5, null, null,
                null, "lote-1", null, null, null, null, "  Flota reducida  ");
        var sinNombre = new SolicitudCreacionEjecucion("SIMULACION_PERIODO", LocalDate.of(2026, 3, 3), 5, null, null,
                null, "lote-1", null, null, null, null, "   ");

        assertEquals("Flota reducida", conNombre.nombreOPorDefecto("Por defecto"));
        assertEquals("Por defecto", sinNombre.nombreOPorDefecto("Por defecto"));
    }

    private static RegistroEjecucion registro(String id) {
        return new RegistroEjecucion(id, "Sim", TipoEscenario.SIMULACION_PERIODO, EstadoEjecucion.FINALIZADA, "GA",
                LocalDate.of(2026, 3, 3), LocalTime.MIDNIGHT, 5, 180.0, Instant.now(), Instant.now(), 10, 15, 12,
                ResultadoEjecucion.VACIO, null, "ARCHIVO", null, null, null);
    }
}
