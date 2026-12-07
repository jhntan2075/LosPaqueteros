package pe.pucp.paqtracker.modulos.pedidos;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoControlarEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoEjecutarSimulacionPeriodo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.RespuestaEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudCreacionEjecucion;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarMantenimiento;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarPedidos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoQuitarArchivoDeLote;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaImportacion;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioMantenimientoSubido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioPedido;
import pe.pucp.paqtracker.soporte.LotesPrueba;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.YearMonth;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Quitar un archivo de un lote ya subido: el mes queda libre para subirlo de nuevo, no se puede si una simulacion
 * ya usa el lote y quitar algo que ya no esta no falla.
 */
@SpringBootTest
class IntegracionQuitarArchivoDeLoteTest {

    private static final String BLOQUEO = "00d01h00m-00d03h00m:10,10,10,20\n";

    @Autowired
    private CasoUsoQuitarArchivoDeLote quitar;
    @Autowired
    private CasoUsoImportarPedidos importarPedidos;
    @Autowired
    private CasoUsoImportarBloqueos importarBloqueos;
    @Autowired
    private CasoUsoImportarMantenimiento importarMantenimiento;
    @Autowired
    private RepositorioPedido pedidos;
    @Autowired
    private RepositorioBloqueo bloqueos;
    @Autowired
    private RepositorioMantenimientoSubido mantenimiento;
    @Autowired
    private CasoUsoEjecutarSimulacionPeriodo periodo;
    @Autowired
    private CasoUsoControlarEjecucion controlar;

    @Test
    void quitarPedidos_unMes_loDejaLibreParaSubirloDeNuevo() {
        String lote = importarPedidos.ejecutar("202601", LotesPrueba.ventasEnero()).lote();

        quitar.quitarPedidos(lote, "202601");

        assertFalse(pedidos.tieneMes(lote, YearMonth.of(2026, 1)));
        assertFalse(pedidos.existeLote(lote), "al quitar su ultimo mes el lote deja de existir");
        RespuestaImportacion otra = importarPedidos.ejecutar("202601", LotesPrueba.ventasEnero());
        assertTrue(otra.guardado());
    }

    @Test
    void quitarPedidos_unMesDeVarios_dejaLosDemas() {
        String lote = importarPedidos.ejecutar("202601", LotesPrueba.ventasEnero()).lote();
        importarPedidos.ejecutar("202602", LotesPrueba.ventasEnero(), lote);

        quitar.quitarPedidos(lote, "202601");

        assertFalse(pedidos.tieneMes(lote, YearMonth.of(2026, 1)));
        assertTrue(pedidos.tieneMes(lote, YearMonth.of(2026, 2)));
    }

    @Test
    void quitar_algoQueYaNoEsta_noFalla() {
        assertDoesNotThrow(() -> quitar.quitarPedidos("corrida-inexistente", "202601"));
        assertDoesNotThrow(() -> quitar.quitarBloqueos("bloqueos-inexistente", "202601"));
        assertDoesNotThrow(() -> quitar.quitarMantenimiento("mant-inexistente", "mant.txt"));
    }

    @Test
    void quitarBloqueos_unMes_loDejaLibreParaSubirloDeNuevo() {
        String lote = importarBloqueos.ejecutar("202601", BLOQUEO.getBytes(StandardCharsets.UTF_8)).lote();

        quitar.quitarBloqueos(lote, "202601");

        assertTrue(bloqueos.mesesDelLote(lote).isEmpty());
        assertTrue(importarBloqueos.ejecutar("202601", BLOQUEO.getBytes(StandardCharsets.UTF_8)).guardado());
    }

    @Test
    void quitarMantenimiento_unArchivo_quitaSusIntervenciones() {
        String lote = importarMantenimiento.ejecutar("mant.a.txt", "20260101:TA01\n".getBytes(StandardCharsets.UTF_8),
                null).lote();
        importarMantenimiento.ejecutar("mant.b.txt", "20260102:TM02\n".getBytes(StandardCharsets.UTF_8), lote);

        quitar.quitarMantenimiento(lote, "mant.a.txt");

        assertEquals(1, mantenimiento.listarDelLote(lote).size());
        assertEquals("mant.b.txt", mantenimiento.listarDelLote(lote).get(0).archivo());
    }

    @Test
    void quitar_loteQueUnaSimulacionYaUsa_seRechaza() {
        String lote = importarPedidos.ejecutar("202601", LotesPrueba.ventasEnero()).lote();
        RespuestaEjecucion creada = periodo.ejecutar(new SolicitudCreacionEjecucion("SIMULACION_PERIODO",
                LocalDate.of(2026, 1, 1), 1, null, null, null, lote, null, null, null));
        controlar.ejecutar(creada.id(), CasoUsoControlarEjecucion.Accion.DETENER);

        assertThrows(OperacionNoPermitidaException.class, () -> quitar.quitarPedidos(lote, "202601"));
        assertTrue(pedidos.tieneMes(lote, YearMonth.of(2026, 1)));
    }
}
