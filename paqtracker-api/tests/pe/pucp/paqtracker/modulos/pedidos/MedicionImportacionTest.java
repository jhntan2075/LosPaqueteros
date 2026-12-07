package pe.pucp.paqtracker.modulos.pedidos;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import pe.pucp.paqtracker.lectura.CargadorPedidos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarPedidos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaImportacion;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.servicio.ConversorArchivoVentas;
import pe.pucp.paqtracker.modulos.pedidos.dominio.OrigenPedido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioPedido;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Medicion (no es una prueba de comportamiento): cuanto tarda cada paso de subir un archivo de ventas real
 * al mismo lote, mes tras mes. Solo corre con {@code -Dmedicion=true}; usa H2 en memoria, asi que sirve para ver
 * que paso domina y como crece con el lote, no para fijar tiempos absolutos de MySQL.
 */
@SpringBootTest
@EnabledIfSystemProperty(named = "medicion", matches = "true")
class MedicionImportacionTest {

    private static final Path VENTAS = Path.of("..", "datos", "ventas.v20261126");
    private static final int MESES = Integer.getInteger("meses", 12);

    @Autowired
    private CasoUsoImportarPedidos importar;
    @Autowired
    private RepositorioPedido repositorio;
    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test
    void tiemposPorPasoAlSubirMesesAlMismoLote() throws Exception {
        List<Path> archivos;
        try (var lista = Files.list(VENTAS)) {
            archivos = lista.filter(p -> p.getFileName().toString().matches("ventas[.][0-9]{6}[.]txt")).sorted()
                    .limit(MESES).toList();
        }
        System.out.printf("%-8s %8s %9s %9s %9s %9s %9s %9s%n", "mes", "lineas", "leer ms", "validar", "convertir",
                "existe+mes", "ejecucion", "guardar");
        String lote = null;
        long totalMs = 0;
        for (Path archivo : archivos) {
            String mes = archivo.getFileName().toString().substring(7, 13);
            byte[] contenido = Files.readAllBytes(archivo);
            long t0 = System.nanoTime();
            List<String> lineas = new String(contenido, StandardCharsets.UTF_8).lines().toList();
            long t1 = System.nanoTime();
            CargadorPedidos.validar(lineas);
            long t2 = System.nanoTime();
            var convertidos = ConversorArchivoVentas.convertir(lineas, YearMonth.parse(mes,
                    java.time.format.DateTimeFormatter.ofPattern("yyyyMM")), ZoneId.of("America/Lima"),
                    OrigenPedido.ARCHIVO_CORRIDA, "medicion-aparte");
            long t3 = System.nanoTime();
            if (lote != null) {
                repositorio.existeLote(lote);
                repositorio.tieneMes(lote, YearMonth.of(2099, 1));
            }
            long t4 = System.nanoTime();
            if (lote != null) {
                repositorio.tieneEjecucion(lote);
            }
            long t5 = System.nanoTime();
            long t6 = System.nanoTime();
            RespuestaImportacion respuesta = importar.ejecutar(mes, contenido, lote);
            long t7 = System.nanoTime();
            lote = respuesta.lote();
            totalMs += (t7 - t6) / 1_000_000;
            System.out.printf("%-8s %8d %9d %9d %9d %9d %9d %9d%n", mes, convertidos.size(), (t1 - t0) / 1_000_000,
                    (t2 - t1) / 1_000_000, (t3 - t2) / 1_000_000, (t4 - t3) / 1_000_000,
                    (t5 - t4) / 1_000_000, (t7 - t6) / 1_000_000);
        }
        System.out.printf("TOTAL importar.ejecutar de %d archivos: %d ms (%d ms por archivo)%n", archivos.size(),
                totalMs, totalMs / Math.max(1, archivos.size()));
        for (String consulta : List.of(
                "SELECT ejecucion_id FROM pedido WHERE lote = ? LIMIT 1",
                "SELECT 1 FROM pedido WHERE lote = ? AND mes_archivo = '209901' LIMIT 1")) {
            System.out.println("PLAN " + consulta + " -> " + jdbc.queryForList("EXPLAIN " + consulta, String.class, lote)
                    .toString().replaceAll("\s+", " "));
        }
        assertTrue(lote != null);
    }
}
