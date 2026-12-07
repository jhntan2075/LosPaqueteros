package pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso;

import org.junit.jupiter.api.Test;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.dominio.BloqueoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import java.nio.charset.StandardCharsets;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas de la validacion del archivo de bloqueos del dia a dia: un archivo con errores no llega al motor ni a
 * la base. El registro en el motor se prueba en {@code MotorEjecucionTest}.
 */
class CasoUsoRegistrarBloqueosTest {

    private final List<BloqueoRegistrado> guardados = new ArrayList<>();
    private final CasoUsoRegistrarBloqueos casoUso = new CasoUsoRegistrarBloqueos(null, new RepositorioEnMemoria());

    @Test
    void importar_archivoConUnaLineaDiagonal_noRegistraNingunoYDevuelveLaLinea() {
        String archivo = "01d01h10m-31d23h40m:23,17,28,17\n01d02h00m-02d00h00m:10,10,15,15\n";

        RespuestaRegistroBloqueos respuesta = casoUso.importar(archivo.getBytes(StandardCharsets.UTF_8));

        assertEquals(0, respuesta.registrados());
        assertEquals(List.of(2), respuesta.lineasInvalidas());
        assertEquals(1, respuesta.errores().size());
        assertTrue(guardados.isEmpty());
    }

    @Test
    void importar_archivoVacio_lanzaSolicitudInvalida() {
        assertThrows(SolicitudInvalidaException.class,
                () -> casoUso.importar("\n  \n".getBytes(StandardCharsets.UTF_8)));
    }

    private final class RepositorioEnMemoria implements RepositorioBloqueo {

        @Override
        public void guardarTodos(List<BloqueoRegistrado> bloqueos) {
            guardados.addAll(bloqueos);
        }

        @Override
        public List<BloqueoRegistrado> listarDelLote(String lote) {
            return guardados.stream().filter(bloqueo -> bloqueo.lote().equals(lote)).toList();
        }

        @Override
        public Set<YearMonth> mesesDelLote(String lote) {
            return Set.of();
        }

        @Override
        public boolean tieneEjecucion(String lote) {
            return false;
        }

        @Override
        public int borrarMes(String lote, YearMonth mes) {
            return 0;
        }

        @Override
        public int vincularLote(String lote, String ejecucionId) {
            return 0;
        }

        @Override
        public int borrarLotesSinEjecucion() {
            return 0;
        }
    }
}
