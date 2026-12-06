package pe.pucp.paqtracker.modulos.pedidos;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoControlarEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoEjecutarDiaADia;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.HitoPedido;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.Coordenada;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.UnidadEnMapa;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.RegistroEjecuciones;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ServicioEjecucion;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoConsultarDetallePedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoConsultarPedidos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoRegistrarPedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaDetallePedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaPedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroPedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.SolicitudRegistroPedido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.PedidoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioPedido;
import pe.pucp.paqtracker.soporte.RelojControlable;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Prueba de CU-01 y CU-04 sobre la operacion dia a dia, con el reloj real fijado en una fecha que
 * cubren los fixtures de ventas (enero de 2026).
 */
@SpringBootTest
@Import(IntegracionPedidosTest.RelojFijo.class)
class IntegracionPedidosTest {

    private static final String PREFIJO_CODIGO = "P-";
    private static final Coordenada ALMACEN_CENTRAL = new Coordenada(27, 14);
    private static final long MINUTOS_EN_RUTA = 30;

    @Autowired
    private RegistroEjecuciones registro;

    @Autowired
    private RepositorioPedido repositorio;

    @Autowired
    private CasoUsoEjecutarDiaADia casoUsoDiaADia;

    @Autowired
    private CasoUsoRegistrarPedido casoUsoRegistrar;

    @Autowired
    private CasoUsoConsultarPedidos casoUsoConsultar;

    @Autowired
    private CasoUsoControlarEjecucion casoUsoControlar;

    @Autowired
    private CasoUsoConsultarDetallePedido casoUsoDetalle;

    @Autowired
    private RelojControlable reloj;

    @Test
    void registrarPedido_operacionDiaADiaEnCurso_loDespachaYLoGuardaConSuCliente() {
        casoUsoDiaADia.ejecutar();
        // Un minuto que aun no tuvo paso: si otra prueba ya planifico en este, el registro esperaria al siguiente.
        reloj.avanzar(Duration.ofMinutes(1));

        RespuestaRegistroPedido respuesta = casoUsoRegistrar.ejecutar(
                new SolicitudRegistroPedido("Bodega Rosita", 35, 20, 3, 12));

        assertTrue(respuesta.replanifico());
        assertEquals("EN_TRANSITO", respuesta.pedido().estado());
        assertNotNull(respuesta.pedido().unidad());
        List<RespuestaPedido> pedidos = casoUsoConsultar.ejecutar(respuesta.ejecucionId());
        assertTrue(pedidos.stream().anyMatch(pedido -> "Bodega Rosita".equals(pedido.cliente())
                && pedido.codigo().equals(respuesta.pedido().codigo())));
        RespuestaDetallePedido detalle = casoUsoDetalle.ejecutar(respuesta.ejecucionId(),
                respuesta.pedido().codigo());
        assertEquals("Bodega Rosita", detalle.pedido().cliente());
        assertEquals(List.of("Registrado", "Despachado"), detalle.hitos().stream().map(HitoPedido::titulo).toList());
        long id = Long.parseLong(respuesta.pedido().codigo().substring(PREFIJO_CODIGO.length()));
        PedidoRegistrado guardado = repositorio.listarManuales(Instant.parse("2026-01-01T05:00:00Z"),
                Instant.parse("2026-02-01T05:00:00Z")).stream().filter(pedido -> pedido.id() == id).findFirst()
                .orElseThrow();
        assertEquals("dia-a-dia-202601", guardado.ejecucionId());
        assertEquals("EN_TRANSITO", guardado.estado(), "el dia a dia guarda el avance en cada paso");
    }

    @Test
    void ejecutarDiaADia_trasReiniciar_recuperaPedidosVigentesSinRepetirCodigos() {
        casoUsoDiaADia.ejecutar();
        RespuestaRegistroPedido antes = casoUsoRegistrar.ejecutar(
                new SolicitudRegistroPedido("Antes del reinicio", 20, 30, 2, 36));
        casoUsoControlar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA, CasoUsoControlarEjecucion.Accion.DETENER);

        casoUsoDiaADia.ejecutar();
        RespuestaRegistroPedido despues = casoUsoRegistrar.ejecutar(
                new SolicitudRegistroPedido("Despues del reinicio", 25, 30, 2, 36));

        assertNotEquals(antes.pedido().codigo(), despues.pedido().codigo());
        List<RespuestaPedido> pedidos = casoUsoConsultar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA);
        assertTrue(pedidos.stream().anyMatch(pedido -> antes.pedido().codigo().equals(pedido.codigo())
                && "Antes del reinicio".equals(pedido.cliente())));
    }

    @Test
    void ejecutarDiaADia_trasReiniciarConUnidadesEnRuta_todaLaFlotaArrancaEnElAlmacenCentral() {
        casoUsoDiaADia.ejecutar();
        reloj.avanzar(Duration.ofMinutes(1));
        casoUsoRegistrar.ejecutar(new SolicitudRegistroPedido("Antes del despliegue", 60, 45, 3, 36));
        reloj.avanzar(Duration.ofMinutes(MINUTOS_EN_RUTA));
        casoUsoControlar.ejecutar(ServicioEjecucion.ID_DIA_A_DIA, CasoUsoControlarEjecucion.Accion.DETENER);

        casoUsoDiaADia.ejecutar();

        List<UnidadEnMapa> flota = registro.obtener(ServicioEjecucion.ID_DIA_A_DIA).getUltimaInstantanea()
                .unidades();
        assertTrue(flota.stream().allMatch(unidad -> ALMACEN_CENTRAL.equals(unidad.ubicacionActual())),
                "cada despliegue del dia a dia arranca con toda la flota en el central");
    }

    @Test
    void registrarPedido_destinoFueraDeLaMalla_lanzaExcepcion() {
        casoUsoDiaADia.ejecutar();

        assertThrows(SolicitudInvalidaException.class, () -> casoUsoRegistrar.ejecutar(
                new SolicitudRegistroPedido("Cliente", 90, 20, 3, 12)));
    }

    /** Reloj real detenido el 1 de enero de 2026 a las 10:00 de Lima; solo avanza cuando la prueba lo mueve. */
    @TestConfiguration
    static class RelojFijo {

        @Bean
        @Primary
        RelojControlable relojFijo() {
            return new RelojControlable(Instant.parse("2026-01-01T15:00:00Z"), ZoneId.of("America/Lima"));
        }
    }
}
