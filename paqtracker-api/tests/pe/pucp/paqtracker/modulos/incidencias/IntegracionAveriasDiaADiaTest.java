package pe.pucp.paqtracker.modulos.incidencias;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoControlarEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoEjecutarDiaADia;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ServicioEjecucion;
import pe.pucp.paqtracker.modulos.incidencias.aplicacion.casouso.CasoUsoCancelarAveria;
import pe.pucp.paqtracker.modulos.incidencias.aplicacion.casouso.CasoUsoRegistrarAveria;
import pe.pucp.paqtracker.modulos.incidencias.aplicacion.dto.RespuestaRegistroAveria;
import pe.pucp.paqtracker.modulos.incidencias.aplicacion.dto.SolicitudRegistroAveria;
import pe.pucp.paqtracker.modulos.incidencias.dominio.AveriaRegistrada;
import pe.pucp.paqtracker.modulos.incidencias.dominio.RepositorioAveria;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Averias en el dia a dia: el motor se llama dia-a-dia, pero su fila en la base es la del mes (dia-a-dia-AAAAMM), y la
 * tabla de averias la referencia con una clave foranea. Antes se guardaba con el id en memoria: la averia se aplicaba
 * pero el registro fallaba y la web mostraba un error. Usa junio de 2026 para no cruzarse con otras pruebas.
 */
@SpringBootTest
@Import(IntegracionAveriasDiaADiaTest.RelojFijo.class)
class IntegracionAveriasDiaADiaTest {

    private static final ZoneId LIMA = ZoneId.of("America/Lima");
    /** 15 de junio de 2026, 10:00 en Lima. */
    private static final Instant AHORA = Instant.parse("2026-06-15T15:00:00Z");
    private static final String FILA_DEL_MES = "dia-a-dia-202606";

    @Autowired
    private CasoUsoEjecutarDiaADia casoUsoDiaADia;

    @Autowired
    private CasoUsoControlarEjecucion controlar;

    @Autowired
    private CasoUsoRegistrarAveria registrar;

    @Autowired
    private CasoUsoCancelarAveria cancelar;

    @Autowired
    private RepositorioAveria repositorio;

    @Autowired
    private ServicioEjecucion servicioEjecucion;

    @Test
    void registrarYCancelar_enElDiaADia_guardaLaAveriaEnLaFilaDelMes() {
        casoUsoDiaADia.ejecutar();

        RespuestaRegistroAveria respuesta = registrar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA,
                new SolicitudRegistroAveria("A-01", 1, AHORA.plusSeconds(2 * 3600).toEpochMilli()));
        cancelar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA, respuesta.id());
        controlar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA, CasoUsoControlarEjecucion.Accion.DETENER);

        assertEquals(ServicioEjecucion.ID_DIA_A_DIA, respuesta.ejecucionId(), "la web sigue viendo el id en memoria");
        assertEquals("PROGRAMADA", respuesta.estado(), "una avería futura espera en la agenda");
        // La fila del mes la comparten las dos pruebas: se mira solo la avería de esta.
        List<AveriaRegistrada> guardadas = repositorio.listarPorEjecucion(FILA_DEL_MES).stream()
                .filter(guardada -> guardada.id().equals(respuesta.id())).toList();
        assertEquals(1, guardadas.size());
        assertNotNull(guardadas.get(0).canceladaEn());
    }

    @Test
    void registrarAhora_enElDiaADia_dejaLaUnidadAveriadaDeInmediato() {
        casoUsoDiaADia.ejecutar();

        RespuestaRegistroAveria respuesta = registrar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA,
                new SolicitudRegistroAveria("A-02", 2, null));
        boolean averiada = servicioEjecucion.instantanea(ServicioEjecucion.ID_DIA_A_DIA).unidades().stream()
                .anyMatch(unidad -> unidad.codigo().equals("A-02") && "AVERIADA".equals(unidad.estado()));
        controlar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA, CasoUsoControlarEjecucion.Accion.DETENER);

        assertEquals(1, repositorio.listarPorEjecucion(FILA_DEL_MES).stream()
                .filter(guardada -> guardada.id().equals(respuesta.id())).count());
        assertTrue(averiada, "la unidad figura averiada en cuanto se registra, sin esperar al siguiente salto");
        assertEquals("APLICADA", respuesta.estado());
    }

    /** Reloj real detenido el 15 de junio de 2026 a las 10:00 de Lima. */
    @TestConfiguration
    static class RelojFijo {

        @Bean
        @Primary
        Clock relojFijo() {
            return Clock.fixed(AHORA, LIMA);
        }
    }
}
