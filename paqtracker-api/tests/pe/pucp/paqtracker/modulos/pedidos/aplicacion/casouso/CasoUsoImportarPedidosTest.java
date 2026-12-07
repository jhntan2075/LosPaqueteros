package pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso;

import org.junit.jupiter.api.Test;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.comun.excepcion.RecursoNoEncontradoException;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaImportacion;
import pe.pucp.paqtracker.modulos.pedidos.dominio.BloqueoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.OrigenPedido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.PedidoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import pe.pucp.paqtracker.soporte.PropiedadesPrueba;
import pe.pucp.paqtracker.soporte.RepositorioPedidoEnMemoria;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas de CU-02 Importar pedidos desde archivo y de la importacion de bloqueos.
 */
class CasoUsoImportarPedidosTest {

    /** Largo de la columna pedido.lote. */
    private static final int LARGO_COLUMNA_LOTE = 40;
    private static final DateTimeFormatter FORMATO_MES = DateTimeFormatter.ofPattern("yyyyMM");
    private static final byte[] VENTAS = "01d01h30m:56,30,c4910,02,36\n".getBytes(StandardCharsets.UTF_8);
    private static final byte[] BLOQUEOS = "01d02h22m-01d04h42m:25,45,45,45\n".getBytes(StandardCharsets.UTF_8);

    private final List<BloqueoRegistrado> bloqueos = new ArrayList<>();
    private final RepositorioBloqueo repositorioBloqueos = new RepositorioBloqueo() {
        @Override
        public void guardarTodos(List<BloqueoRegistrado> nuevos) {
            bloqueos.addAll(nuevos);
        }

        @Override
        public List<BloqueoRegistrado> listarDelLote(String lote) {
            return bloqueos.stream().filter(bloqueo -> bloqueo.lote().equals(lote)).toList();
        }

        @Override
        public Set<YearMonth> mesesDelLote(String lote) {
            return listarDelLote(lote).stream().map(bloqueo -> YearMonth.parse(bloqueo.mesArchivo(), FORMATO_MES))
                    .collect(Collectors.toSet());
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
    };
    private final RepositorioPedidoEnMemoria repositorio = new RepositorioPedidoEnMemoria();
    private final CasoUsoImportarPedidos casoUso = new CasoUsoImportarPedidos(repositorio, PropiedadesPrueba.crear());
    private final CasoUsoImportarBloqueos casoUsoBloqueos = new CasoUsoImportarBloqueos(repositorioBloqueos);

    @Test
    void ejecutar_archivoValido_loGuardaComoLoteDeLaCorrida() {
        byte[] contenido = "01d01h30m:56,30,c4910,02,36\n02d10h00m:10,40,c0001,05,12\n"
                .getBytes(StandardCharsets.UTF_8);

        RespuestaImportacion respuesta = casoUso.ejecutar("202603", contenido);

        assertTrue(respuesta.guardado());
        assertEquals(2, respuesta.registrosValidos());
        assertNotNull(respuesta.lote());
        assertTrue(respuesta.lote().length() <= LARGO_COLUMNA_LOTE);
        List<PedidoRegistrado> guardados = repositorio.getPedidos();
        assertEquals(2, guardados.size());
        assertTrue(guardados.stream().allMatch(pedido -> pedido.origen() == OrigenPedido.ARCHIVO_CORRIDA
                && respuesta.lote().equals(pedido.lote()) && "202603".equals(pedido.mesArchivo())));
        // 1 de marzo de 2026, 01:30 en Lima (UTC-5); el plazo del archivo es de 36 h.
        assertEquals(Instant.parse("2026-03-01T06:30:00Z"), guardados.get(0).registradoEn());
        assertEquals(Instant.parse("2026-03-02T18:30:00Z"), guardados.get(0).horaLimite());
        assertEquals("c4910", guardados.get(0).cliente());
    }

    @Test
    void ejecutar_dosVeces_creaDosLotesSinReemplazarNada() {
        byte[] contenido = "01d01h30m:56,30,c4910,02,36\n".getBytes(StandardCharsets.UTF_8);

        RespuestaImportacion primera = casoUso.ejecutar("202603", contenido);
        RespuestaImportacion segunda = casoUso.ejecutar("202603", contenido);

        assertNotEquals(primera.lote(), segunda.lote());
        assertEquals(2, repositorio.getPedidos().size());
    }

    @Test
    void ejecutar_archivoConErrores_informaLineasYNoLoGuarda() {
        byte[] contenido = "01d01h30m:56,30,c4910,02,36\nlinea rota\n".getBytes(StandardCharsets.UTF_8);

        RespuestaImportacion respuesta = casoUso.ejecutar("202603", contenido);

        assertFalse(respuesta.guardado());
        assertNull(respuesta.lote());
        assertEquals(List.of(2), respuesta.lineasInvalidas());
        assertTrue(repositorio.getPedidos().isEmpty());
    }

    @Test
    void ejecutar_mesConFormatoInvalido_lanzaExcepcion() {
        byte[] contenido = "01d01h30m:56,30,c4910,02,36\n".getBytes(StandardCharsets.UTF_8);

        assertThrows(SolicitudInvalidaException.class, () -> casoUso.ejecutar("2026-03", contenido));
    }

    @Test
    void importarBloqueos_archivoValido_loGuardaComoLoteEnLaBase() {
        byte[] contenido = "01d02h22m-01d04h42m:25,45,45,45,45,40\n\n02d00h00m-02d01h00m:10,10,10,20\n"
                .getBytes(StandardCharsets.UTF_8);

        RespuestaImportacion respuesta = casoUsoBloqueos.ejecutar("202603", contenido);

        assertTrue(respuesta.guardado());
        assertNotNull(respuesta.lote());
        assertTrue(respuesta.lote().length() <= LARGO_COLUMNA_LOTE);
        assertEquals(2, bloqueos.size());
        BloqueoRegistrado primero = bloqueos.get(0);
        assertEquals(respuesta.lote(), primero.lote());
        assertEquals("202603", primero.mesArchivo());
        assertEquals(1, primero.orden());
        // 01d02h22m = 142 min y 01d04h42m = 282 min desde la medianoche del primer dia del mes.
        assertEquals(142, primero.inicioMinuto());
        assertEquals(282, primero.finMinuto());
        assertEquals("25,45,45,45,45,40", primero.puntos());
        assertEquals(2, bloqueos.get(1).orden());
    }

    @Test
    void ejecutar_conLoteDeOtroMes_agregaElMesAlMismoLote() {
        String lote = casoUso.ejecutar("202603", VENTAS).lote();

        RespuestaImportacion segunda = casoUso.ejecutar("202604", VENTAS, lote);

        assertTrue(segunda.guardado());
        assertEquals(lote, segunda.lote());
        assertEquals(Set.of(YearMonth.of(2026, 3), YearMonth.of(2026, 4)), repositorio.mesesDelLote(lote));
    }

    @Test
    void ejecutar_conLoteQueYaTraeElMes_seRechazaSinGuardar() {
        String lote = casoUso.ejecutar("202603", VENTAS).lote();

        assertThrows(OperacionNoPermitidaException.class, () -> casoUso.ejecutar("202603", VENTAS, lote));
        assertEquals(1, repositorio.getPedidos().size());
    }

    @Test
    void ejecutar_conLoteInexistente_seRechaza() {
        assertThrows(RecursoNoEncontradoException.class, () -> casoUso.ejecutar("202603", VENTAS, "corrida-x"));
        assertTrue(repositorio.getPedidos().isEmpty());
    }

    @Test
    void importarBloqueos_conLoteDeOtroMes_agregaElMesAlMismoLote() {
        String lote = casoUsoBloqueos.ejecutar("202603", BLOQUEOS).lote();

        RespuestaImportacion segunda = casoUsoBloqueos.ejecutar("202604", BLOQUEOS, lote);

        assertEquals(lote, segunda.lote());
        assertEquals(Set.of(YearMonth.of(2026, 3), YearMonth.of(2026, 4)), repositorioBloqueos.mesesDelLote(lote));
    }

    @Test
    void importarBloqueos_conLoteQueYaTraeElMes_seRechaza() {
        String lote = casoUsoBloqueos.ejecutar("202603", BLOQUEOS).lote();

        assertThrows(OperacionNoPermitidaException.class, () -> casoUsoBloqueos.ejecutar("202603", BLOQUEOS, lote));
        assertEquals(1, bloqueos.size());
    }

    @Test
    void importarBloqueos_archivoConErrores_noGuardaNada() {
        byte[] contenido = "01d02h22m-01d04h42m:25,45,45,45\nlinea rota\n".getBytes(StandardCharsets.UTF_8);

        RespuestaImportacion respuesta = casoUsoBloqueos.ejecutar("202603", contenido);

        assertFalse(respuesta.guardado());
        assertNull(respuesta.lote());
        assertTrue(bloqueos.isEmpty());
    }
}
