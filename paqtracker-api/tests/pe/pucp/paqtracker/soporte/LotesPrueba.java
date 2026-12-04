package pe.pucp.paqtracker.soporte;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

/**
 * Sube el fixture de ventas de enero de 2026 como lote de una corrida. Las simulaciones solo usan los archivos
 * subidos (la solucion no trae pedidos precargados), asi que cada prueba que crea una simulacion sube antes su
 * lote; un lote sirve para una sola simulacion.
 */
public final class LotesPrueba {

    /** Fixture de ventas de enero de 2026 (7 pedidos, 6 del primer dia). */
    public static final Path VENTAS_ENERO = Path.of("tests-resources/datos/ventas/ventas.202601.txt");
    private static final String MES_ENERO = "202601";

    /**
     * @return contenido del fixture de ventas de enero
     */
    public static byte[] ventasEnero() {
        try {
            return Files.readAllBytes(VENTAS_ENERO);
        } catch (IOException excepcion) {
            throw new UncheckedIOException(excepcion);
        }
    }

    /**
     * @param cliente cliente de la API
     * @return lote con los pedidos de enero, listo para crear una simulacion
     */
    public static String subirVentasEnero(RestClient cliente) {
        MultiValueMap<String, Object> formulario = new LinkedMultiValueMap<>();
        formulario.add("mes", MES_ENERO);
        formulario.add("file", new ByteArrayResource(ventasEnero()) {
            @Override
            public String getFilename() {
                return "ventas." + MES_ENERO + ".txt";
            }
        });
        Map<?, ?> respuesta = cliente.post().uri("/api/archivos/pedidos").contentType(MediaType.MULTIPART_FORM_DATA)
                .body(formulario).retrieve().body(Map.class);
        return (String) respuesta.get("lote");
    }

    /**
     * @param cliente   cliente de la API
     * @param solicitud cuerpo de creacion de una simulacion
     * @return el mismo cuerpo con el lote de enero recien subido
     */
    public static Map<String, Object> conVentasEnero(RestClient cliente, Map<String, ?> solicitud) {
        Map<String, Object> cuerpo = new HashMap<>(solicitud);
        cuerpo.put("lotePedidos", subirVentasEnero(cliente));
        return cuerpo;
    }

    private LotesPrueba() {
    }
}
