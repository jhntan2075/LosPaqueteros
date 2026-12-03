package pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso;

import org.springframework.stereotype.Service;
import pe.pucp.paqtracker.comun.archivos.MesArchivo;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.comun.excepcion.RecursoNoEncontradoException;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.lectura.CargadorBloqueos;
import pe.pucp.paqtracker.lectura.ResultadoValidacion;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaImportacion;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.servicio.AmpliacionLote;
import pe.pucp.paqtracker.modulos.pedidos.dominio.BloqueoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import java.nio.charset.StandardCharsets;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Importa el archivo de bloqueos de un mes con la misma validacion linea por linea que CU-02: si no tiene
 * errores, guarda sus bloqueos en la base como un lote propio que usa solo la simulacion que se crea con el
 * (LE-036). La solucion no trae bloqueos precargados: los aporta el operador para cada corrida. Un lote puede
 * reunir varios meses, uno por archivo. Un lote que ninguna simulacion usa se borra al reiniciar la API.
 */
@Service
public class CasoUsoImportarBloqueos {

    private static final String PREFIJO_LOTE = "bloqueos-";
    /** Largo de la columna bloqueo.lote. */
    private static final int LARGO_LOTE = 40;
    private static final DateTimeFormatter FORMATO_MES = DateTimeFormatter.ofPattern("yyyyMM");

    private final RepositorioBloqueo repositorio;

    /**
     * @param repositorio persistencia de bloqueos
     */
    public CasoUsoImportarBloqueos(RepositorioBloqueo repositorio) {
        this.repositorio = repositorio;
    }

    /**
     * @param mes       mes del archivo, en formato YYYYMM
     * @param contenido contenido del archivo, en UTF-8
     * @return bloqueos validos, errores por linea y, si no hay errores, el lote con sus bloqueos
     * @throws SolicitudInvalidaException si el mes no tiene formato YYYYMM o el archivo esta vacio
     */
    public RespuestaImportacion ejecutar(String mes, byte[] contenido) {
        return ejecutar(mes, contenido, null);
    }

    /**
     * Igual que {@link #ejecutar(String, byte[])}, pero puede agregar el mes a un lote ya subido para que la
     * simulacion reciba varios meses de bloqueos.
     *
     * @param mes           mes del archivo, en formato YYYYMM
     * @param contenido     contenido del archivo, en UTF-8
     * @param loteExistente lote al que se agrega el mes, o null para crear uno nuevo
     * @return bloqueos validos, errores por linea y, si no hay errores, el lote con sus bloqueos
     * @throws SolicitudInvalidaException     si el mes no tiene formato YYYYMM o el archivo esta vacio
     * @throws RecursoNoEncontradoException  si el lote indicado no existe
     * @throws OperacionNoPermitidaException si el lote ya lo usa una simulacion o ya trae ese mes
     */
    public RespuestaImportacion ejecutar(String mes, byte[] contenido, String loteExistente) {
        YearMonth mesArchivo = MesArchivo.interpretar(mes);
        if (contenido == null || contenido.length == 0) {
            throw new SolicitudInvalidaException("El archivo de bloqueos esta vacio");
        }
        if (loteExistente != null) {
            AmpliacionLote.validar("bloqueos", loteExistente, mesArchivo, repositorio.mesesDelLote(loteExistente),
                    repositorio.tieneEjecucion(loteExistente));
        }
        List<String> lineas = new String(contenido, StandardCharsets.UTF_8).lines().toList();
        ResultadoValidacion validacion = CargadorBloqueos.validar(lineas);
        String lote = null;
        if (validacion.esValido() && validacion.getRegistrosValidos() > 0) {
            // "bloqueos-" mas el UUID sin guiones (9 + 32) no cabe en 40; se recorta el UUID.
            lote = loteExistente != null ? loteExistente
                    : (PREFIJO_LOTE + UUID.randomUUID().toString().replace("-", "")).substring(0, LARGO_LOTE);
            repositorio.guardarTodos(convertir(lineas, mesArchivo.format(FORMATO_MES), lote));
        }
        return new RespuestaImportacion(mes, validacion.getRegistrosValidos(), validacion.getErrores(),
                validacion.getLineasInvalidas(), lote != null, lote);
    }

    private static List<BloqueoRegistrado> convertir(List<String> lineas, String mes, String lote) {
        List<BloqueoRegistrado> bloqueos = new ArrayList<>();
        for (String linea : lineas) {
            String limpia = linea.trim();
            if (limpia.isEmpty()) {
                continue;
            }
            Bloqueo bloqueo = CargadorBloqueos.leerLinea(limpia);
            String puntos = limpia.substring(limpia.indexOf(':') + 1).replace(" ", "");
            bloqueos.add(new BloqueoRegistrado(lote, mes, bloqueos.size() + 1, bloqueo.getInstanteInicio(),
                    bloqueo.getInstanteFin(), puntos));
        }
        return bloqueos;
    }
}
