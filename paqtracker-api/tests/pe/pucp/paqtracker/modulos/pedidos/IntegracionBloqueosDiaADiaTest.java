package pe.pucp.paqtracker.modulos.pedidos;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoControlarEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoEjecutarDiaADia;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.CargadorDatosEscenario;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ServicioEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoRegistrarBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.PuntoBloqueo;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.SolicitudRegistroBloqueo;
import pe.pucp.paqtracker.modulos.pedidos.dominio.BloqueoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Los bloqueos registrados en el dia a dia, a mano o por archivo, quedan en la base vinculados al dia a dia y la
 * carga del mes los recupera tras un reinicio. Usa abril de 2026 para no cruzarse con otras pruebas.
 */
@SpringBootTest
@Import(IntegracionBloqueosDiaADiaTest.RelojFijo.class)
class IntegracionBloqueosDiaADiaTest {

    private static final ZoneId LIMA = ZoneId.of("America/Lima");
    /** 10 de abril de 2026, 10:00 en Lima. */
    private static final Instant AHORA = Instant.parse("2026-04-10T15:00:00Z");
    /** Minuto del mes de las 10:00 del dia 10: nueve dias y diez horas. */
    private static final int MINUTO_AHORA = 9 * 1440 + 10 * 60;

    @Autowired
    private CasoUsoEjecutarDiaADia casoUsoDiaADia;

    @Autowired
    private CasoUsoControlarEjecucion controlar;

    @Autowired
    private CasoUsoRegistrarBloqueos casoUsoBloqueos;

    @Autowired
    private RepositorioBloqueo repositorio;

    @Autowired
    private CargadorDatosEscenario cargadorDatos;

    @Test
    void registrar_aManoYPorArchivo_seGuardanVinculadosYLaCargaDelMesLosRecupera() {
        casoUsoDiaADia.ejecutar();
        RespuestaRegistroBloqueos manual = casoUsoBloqueos.registrar(new SolicitudRegistroBloqueo(
                AHORA.toEpochMilli(), AHORA.plus(Duration.ofHours(3)).toEpochMilli(),
                List.of(new PuntoBloqueo(10, 40), new PuntoBloqueo(10, 45), new PuntoBloqueo(14, 45))));
        RespuestaRegistroBloqueos archivo = casoUsoBloqueos.importar(
                "01d01h10m-30d23h40m:23,17,28,17\n".getBytes(StandardCharsets.UTF_8));
        controlar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA, CasoUsoControlarEjecucion.Accion.DETENER);

        assertEquals(1, manual.registrados());
        assertEquals(1, archivo.registrados());
        List<BloqueoRegistrado> guardados = repositorio.listarDelLote(PuertoBloqueos.LOTE_DIA_A_DIA).stream()
                .filter(bloqueo -> bloqueo.mesArchivo().equals("202604")).toList();
        assertEquals(2, guardados.size());
        assertEquals(MINUTO_AHORA, guardados.get(0).inicioMinuto());
        assertEquals("10,40,10,45,14,45", guardados.get(0).puntos());
        assertTrue(repositorio.tieneEjecucion(PuertoBloqueos.LOTE_DIA_A_DIA), "el arranque no debe borrarlos");

        List<Bloqueo> recuperados = cargadorDatos.cargarDiaADia(ZonedDateTime.ofInstant(AHORA, LIMA), AHORA)
                .datos().bloqueos();
        assertEquals(2, recuperados.size());
        assertEquals(MINUTO_AHORA + 3 * 60, recuperados.get(0).getInstanteFin());
    }

    /** Reloj real detenido el 10 de abril de 2026 a las 10:00 de Lima. */
    @TestConfiguration
    static class RelojFijo {

        @Bean
        @Primary
        Clock relojFijo() {
            return Clock.fixed(AHORA, LIMA);
        }
    }
}
