package pe.pucp.paqtracker.modulos.pedidos;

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
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoRegistrarPedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroPedidosArchivo;
import pe.pucp.paqtracker.modulos.pedidos.dominio.PedidoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioPedido;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pedidos por archivo en el dia a dia (ronda 2 de la prueba del curso): todos entran con la hora del reloj y se
 * guardan como manuales; un archivo con una linea invalida no registra nada. Usa mayo de 2026 para no cruzarse con
 * otras pruebas.
 */
@SpringBootTest
@Import(IntegracionPedidosArchivoDiaADiaTest.RelojFijo.class)
class IntegracionPedidosArchivoDiaADiaTest {

    private static final ZoneId LIMA = ZoneId.of("America/Lima");
    /** 12 de mayo de 2026, 09:00 en Lima. */
    private static final Instant AHORA = Instant.parse("2026-05-12T14:00:00Z");
    private static final Instant INICIO_MAYO = Instant.parse("2026-05-01T05:00:00Z");
    private static final Instant INICIO_JUNIO = Instant.parse("2026-06-01T05:00:00Z");

    @Autowired
    private CasoUsoEjecutarDiaADia casoUsoDiaADia;

    @Autowired
    private CasoUsoControlarEjecucion controlar;

    @Autowired
    private CasoUsoRegistrarPedido casoUsoRegistrar;

    @Autowired
    private RepositorioPedido repositorio;

    @Test
    void importar_archivoDelCurso_registraTodosConLaHoraDelRelojYUnaSolaPlanificacion() {
        casoUsoDiaADia.ejecutar();
        String archivo = """
                01d00h24m:1,47,c-101,70,4
                # comentario
                03d10h00m:2,49,c-102,70,4

                05d23h59m:3,47,c-103,70,4
                """;
        int antes = manualesDeMayo().size();

        RespuestaRegistroPedidosArchivo respuesta = casoUsoRegistrar.importar(archivo.getBytes(StandardCharsets.UTF_8));
        controlar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA, CasoUsoControlarEjecucion.Accion.DETENER);

        assertEquals(3, respuesta.registrados());
        assertEquals(3, respuesta.codigos().size());
        assertTrue(respuesta.errores().isEmpty());
        List<PedidoRegistrado> nuevos = manualesDeMayo().stream().skip(antes).toList();
        assertEquals(3, nuevos.size());
        for (PedidoRegistrado pedido : nuevos) {
            assertTrue(Duration.between(pedido.registradoEn(), AHORA).abs().toMinutes() < 1,
                    "entra con la hora del reloj, no con la marca de la linea: " + pedido.registradoEn());
            assertEquals(4, pedido.plazoHoras());
        }
    }

    @Test
    void importar_archivoConUnaLineaInvalida_noRegistraNingunoYDevuelveLasLineas() {
        casoUsoDiaADia.ejecutar();
        String archivo = "01d00h24m:1,47,c-101,70,4\n01d00h30m:99,47,c-102,70,4\n120,5,5,10,240\n";
        int antes = manualesDeMayo().size();

        RespuestaRegistroPedidosArchivo respuesta = casoUsoRegistrar.importar(archivo.getBytes(StandardCharsets.UTF_8));
        controlar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA, CasoUsoControlarEjecucion.Accion.DETENER);

        assertEquals(0, respuesta.registrados());
        assertEquals(List.of(2, 3), respuesta.lineasInvalidas());
        assertEquals(antes, manualesDeMayo().size());
    }

    private List<PedidoRegistrado> manualesDeMayo() {
        return repositorio.listarManuales(INICIO_MAYO, INICIO_JUNIO);
    }

    /** Reloj real detenido el 12 de mayo de 2026 a las 09:00 de Lima. */
    @TestConfiguration
    static class RelojFijo {

        @Bean
        @Primary
        Clock relojFijo() {
            return Clock.fixed(AHORA, LIMA);
        }
    }
}
