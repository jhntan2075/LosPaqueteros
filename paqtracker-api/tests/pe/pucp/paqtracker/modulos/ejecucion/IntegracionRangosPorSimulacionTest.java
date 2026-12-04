package pe.pucp.paqtracker.modulos.ejecucion;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.modulos.configuracion.aplicacion.dto.RangosSemaforoApi;
import pe.pucp.paqtracker.modulos.configuracion.aplicacion.servicio.ServicioRangosSemaforo;
import pe.pucp.paqtracker.modulos.configuracion.dominio.RangosSemaforo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoControlarEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoEjecutarSimulacionPeriodo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.DatosEscenario;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.RespuestaEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudCreacionEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ServicioEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.EstadoEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RegistroEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RepositorioEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.ResultadoEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.TipoEscenario;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarPedidos;
import pe.pucp.paqtracker.soporte.PropiedadesPrueba;
import tools.jackson.databind.json.JsonMapper;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Cada simulacion lleva sus propios rangos del semaforo: se eligen al crearla, se guardan con ella y no cambian
 * aunque el operador modifique los globales despues.
 */
@SpringBootTest
class IntegracionRangosPorSimulacionTest {

    private static final LocalDate PRIMER_DIA = LocalDate.of(2026, 1, 1);
    private static final String ARCHIVO = "01d02h00m:12,14,c9001,03,36\n01d04h00m:44,21,c9002,02,24\n";
    private static final double ROJO_PROPIO = 0.10;
    private static final double AMBAR_PROPIO = 0.30;

    @Autowired
    private CasoUsoEjecutarSimulacionPeriodo periodo;

    @Autowired
    private CasoUsoControlarEjecucion controlar;

    @Autowired
    private CasoUsoImportarPedidos importar;

    @Autowired
    private ServicioRangosSemaforo globales;

    @Autowired
    private ServicioEjecucion servicioEjecucion;

    @Autowired
    private RepositorioEjecucion repositorioEjecucion;

    @Autowired
    private JsonMapper json;

    private final RangosSemaforo globalesIniciales = RangosSemaforo.inicial(PropiedadesPrueba.crear().semaforo());

    @AfterEach
    void restaurarGlobales() {
        globales.actualizar(globalesIniciales);
    }

    @Test
    void crear_conRangosPropios_laRespuestaLosDevuelveYLaHolguraSaleDeEllos() {
        RespuestaEjecucion creada = periodo.ejecutar(solicitud(propios()));
        detener(creada);

        assertEquals(propios(), creada.rangosSemaforo());
        assertEquals(ROJO_PROPIO, creada.parametros().fraccionSemaforoRojo());
        assertEquals(AMBAR_PROPIO, creada.parametros().fraccionSemaforoAmbar());
    }

    @Test
    void crear_conRangosPropios_quedanGuardadosConLaEjecucion() throws Exception {
        RespuestaEjecucion creada = periodo.ejecutar(solicitud(propios()));
        detener(creada);

        RegistroEjecucion guardada = repositorioEjecucion.buscar(creada.id()).orElseThrow();
        RangosSemaforoApi guardados = json.treeToValue(json.readTree(guardada.parametros()).get("semaforo"),
                RangosSemaforoApi.class);
        assertEquals(propios(), guardados);
    }

    @Test
    void crear_sinRangos_copiaLosGlobalesVigentesAlCrearse() {
        RangosSemaforo vigentes = globales.actualizar(new RangosSemaforo(
                new RangosSemaforo.CortesPorDebajo(0.05, 0.25), globalesIniciales.inventario(),
                globalesIniciales.ocupacionUnidad(), globalesIniciales.ocupacionAlmacen()));

        RespuestaEjecucion creada = periodo.ejecutar(solicitud(null));
        detener(creada);

        assertEquals(RangosSemaforoApi.desde(vigentes), creada.rangosSemaforo());
    }

    @Test
    void cambiarLosGlobalesDespues_noAfectaALaSimulacionYaCreada() {
        RespuestaEjecucion creada = periodo.ejecutar(solicitud(propios()));

        globales.actualizar(new RangosSemaforo(new RangosSemaforo.CortesPorDebajo(0.01, 0.02),
                globalesIniciales.inventario(), globalesIniciales.ocupacionUnidad(),
                globalesIniciales.ocupacionAlmacen()));
        RespuestaEjecucion consultada = servicioEjecucion.consultar(creada.id());
        detener(creada);

        assertEquals(propios(), consultada.rangosSemaforo());
        assertEquals(ROJO_PROPIO, consultada.parametros().fraccionSemaforoRojo());
    }

    @Test
    void crear_conRangosFueraDeOrden_seRechazaYNoSeCreaLaSimulacion() {
        RangosSemaforoApi fueraDeOrden = new RangosSemaforoApi(new RangosSemaforoApi.PorDebajo(0.40, 0.20),
                propios().inventario(), propios().ocupacionUnidad(), propios().ocupacionAlmacen());
        int antes = servicioEjecucion.listar().size();

        assertThrows(SolicitudInvalidaException.class, () -> periodo.ejecutar(solicitud(fueraDeOrden)));

        assertEquals(antes, servicioEjecucion.listar().size());
    }

    @Test
    void consultar_ejecucionHistorica_devuelveLosRangosConLosQueCorrio() throws Exception {
        String parametros = json.writeValueAsString(Map.of("semaforo", propios()));
        repositorioEjecucion.guardar(registroHistorico("periodo-historico-con-rangos", parametros));
        repositorioEjecucion.guardar(registroHistorico("periodo-historico-sin-rangos", "{}"));

        RespuestaEjecucion conRangos = servicioEjecucion.consultar("periodo-historico-con-rangos");
        RespuestaEjecucion sinRangos = servicioEjecucion.consultar("periodo-historico-sin-rangos");

        assertTrue(conRangos.historica());
        assertEquals(propios(), conRangos.rangosSemaforo());
        assertNull(sinRangos.rangosSemaforo());
    }

    private void detener(RespuestaEjecucion creada) {
        controlar.ejecutar(creada.id(), CasoUsoControlarEjecucion.Accion.DETENER);
    }

    private SolicitudCreacionEjecucion solicitud(RangosSemaforoApi rangos) {
        String lote = importar.ejecutar("202601", ARCHIVO.getBytes(StandardCharsets.UTF_8)).lote();
        return new SolicitudCreacionEjecucion("SIMULACION_PERIODO", PRIMER_DIA, 1, null, null, null, lote, null, null,
                null, rangos);
    }

    private static RangosSemaforoApi propios() {
        return new RangosSemaforoApi(new RangosSemaforoApi.PorDebajo(ROJO_PROPIO, AMBAR_PROPIO),
                new RangosSemaforoApi.PorDebajo(0.25, 0.60), new RangosSemaforoApi.Carga(0.05, 0.60, 0.85),
                new RangosSemaforoApi.Carga(0.0, 0.25, 0.60));
    }

    private static RegistroEjecucion registroHistorico(String id, String parametros) {
        return new RegistroEjecucion(id, "Histórica de prueba", TipoEscenario.SIMULACION_PERIODO,
                EstadoEjecucion.FINALIZADA, "GA", PRIMER_DIA, LocalTime.MIDNIGHT, 1, 180,
                Instant.parse("2026-01-05T12:00:00Z"), Instant.parse("2026-01-05T12:30:00Z"), 10, 15, 12,
                ResultadoEjecucion.VACIO, null, DatosEscenario.ORIGEN_ARCHIVO, 1L, parametros,
                Instant.parse("2026-01-02T00:00:00Z"));
    }
}
