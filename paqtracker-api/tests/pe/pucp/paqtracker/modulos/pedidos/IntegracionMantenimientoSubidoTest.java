package pe.pucp.paqtracker.modulos.pedidos;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoControlarEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoEjecutarSimulacionPeriodo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.RespuestaEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudCreacionEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoMantenimientoSubido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarMantenimiento;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarPedidos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaImportacion;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioMantenimientoSubido;
import pe.pucp.paqtracker.soporte.LotesPrueba;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Planes de mantenimiento preventivo subidos para una simulacion: varios archivos en un lote, validacion por
 * linea, repetidos entre archivos, vinculo con la corrida y limpieza de los lotes que nadie uso.
 */
@SpringBootTest
class IntegracionMantenimientoSubidoTest {

    private static final LocalDate PRIMER_DIA = LocalDate.of(2026, 1, 1);

    @Autowired
    private CasoUsoImportarMantenimiento importar;

    @Autowired
    private CasoUsoImportarPedidos importarPedidos;

    @Autowired
    private RepositorioMantenimientoSubido repositorio;

    @Autowired
    private PuertoMantenimientoSubido puerto;

    @Autowired
    private CasoUsoEjecutarSimulacionPeriodo periodo;

    @Autowired
    private CasoUsoControlarEjecucion controlar;

    @Test
    void importar_variosArchivos_losReuneEnUnLote() {
        RespuestaImportacion primero = subir("mant.preventivo.01.txt", "20260101:TA01\n20260102:TM03\n", null);
        RespuestaImportacion segundo = subir("mant.preventivo.02.txt", "20260201:TB02\n", primero.lote());

        assertTrue(primero.guardado());
        assertEquals("202601", primero.mes());
        assertEquals(primero.lote(), segundo.lote());
        assertEquals(3, repositorio.listarDelLote(primero.lote()).size());
        assertEquals(1, puerto.entre(primero.lote(), PRIMER_DIA, PRIMER_DIA).size());
    }

    @Test
    void importar_lineaInvalida_noGuardaNada() {
        RespuestaImportacion respuesta = subir("mant.preventivo.txt", "20260101:TA01\nnada\n", null);

        assertFalse(respuesta.guardado());
        assertNull(respuesta.lote());
        assertEquals(1, respuesta.lineasInvalidas().size());
    }

    @Test
    void importar_unidadRepetidaEnOtroArchivo_seRechaza() {
        String lote = subir("mant.a.txt", "20260101:TA01\n", null).lote();

        assertThrows(OperacionNoPermitidaException.class, () -> subir("mant.b.txt", "20260101:TA01\n", lote));
    }

    @Test
    void crearSimulacion_conMantenimientoSubido_ataElLoteYNoSeBorra() {
        String lote = subir("mant.preventivo.txt", "20260101:TA01\n", null).lote();

        RespuestaEjecucion creada = periodo.ejecutar(new SolicitudCreacionEjecucion("SIMULACION_PERIODO",
                PRIMER_DIA, 1, null, null, null, importarPedidos.ejecutar("202601", LotesPrueba.ventasEnero()).lote(),
                null, null, lote));
        controlar.ejecutar(creada.id(), CasoUsoControlarEjecucion.Accion.DETENER);
        repositorio.borrarLotesSinEjecucion();

        assertTrue(repositorio.tieneEjecucion(lote));
        assertFalse(repositorio.listarDelLote(lote).isEmpty());
    }

    @Test
    void borrarLotesSinEjecucion_loteQueNadieUso_loBorra() {
        String lote = subir("mant.preventivo.txt", "20260105:TM01\n", null).lote();

        repositorio.borrarLotesSinEjecucion();

        assertTrue(repositorio.listarDelLote(lote).isEmpty());
    }

    private RespuestaImportacion subir(String nombre, String contenido, String lote) {
        return importar.ejecutar(nombre, contenido.getBytes(StandardCharsets.UTF_8), lote);
    }
}
