package pe.pucp.paqtracker.modulos.pedidos.infraestructura;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import pe.pucp.paqtracker.modulos.pedidos.dominio.BloqueoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Calendar;
import java.util.List;
import java.util.Set;
import java.util.TimeZone;
import java.util.stream.Collectors;

/**
 * Adaptador JDBC del puerto {@link RepositorioBloqueo}. Un archivo de bloqueos tiene cientos de lineas que se
 * escriben y se leen juntas, asi que no hace falta una entidad JPA.
 */
@Repository
public class RepositorioBloqueoJdbc implements RepositorioBloqueo {

    /** Filas por sentencia de un lote JDBC. */
    private static final int TAMANO_LOTE = 1000;
    private static final String INSERTAR = "INSERT INTO bloqueo (lote, mes_archivo, orden, inicio_minuto, "
            + "fin_minuto, puntos, cargado_en) VALUES (?, ?, ?, ?, ?, ?, ?)";
    private static final String LISTAR = "SELECT lote, mes_archivo, orden, inicio_minuto, fin_minuto, puntos "
            + "FROM bloqueo WHERE lote = ? ORDER BY mes_archivo, orden";
    private static final String MESES = "SELECT DISTINCT mes_archivo FROM bloqueo WHERE lote = ?";
    private static final String CONTAR_VINCULADOS = "SELECT COUNT(*) FROM bloqueo WHERE lote = ? "
            + "AND ejecucion_id IS NOT NULL";
    private static final DateTimeFormatter FORMATO_MES = DateTimeFormatter.ofPattern("yyyyMM");
    private static final String VINCULAR = "UPDATE bloqueo SET ejecucion_id = ? WHERE lote = ? "
            + "AND ejecucion_id IS NULL";
    private static final String BORRAR_MES = "DELETE FROM bloqueo WHERE lote = ? AND mes_archivo = ? "
            + "AND ejecucion_id IS NULL";
    private static final String BORRAR_SIN_EJECUCION = "DELETE FROM bloqueo WHERE ejecucion_id IS NULL";

    private final JdbcTemplate jdbc;
    private final Clock reloj;

    /**
     * @param jdbc  acceso JDBC
     * @param reloj reloj real, para la fecha de carga
     */
    public RepositorioBloqueoJdbc(JdbcTemplate jdbc, Clock reloj) {
        this.jdbc = jdbc;
        this.reloj = reloj;
    }

    @Override
    @Transactional
    public void guardarTodos(List<BloqueoRegistrado> bloqueos) {
        Timestamp cargadoEn = Timestamp.valueOf(LocalDateTime.ofInstant(reloj.instant(), ZoneOffset.UTC));
        jdbc.batchUpdate(INSERTAR, bloqueos, TAMANO_LOTE, (sentencia, bloqueo) -> {
            sentencia.setString(1, bloqueo.lote());
            sentencia.setString(2, bloqueo.mesArchivo());
            sentencia.setInt(3, bloqueo.orden());
            sentencia.setInt(4, bloqueo.inicioMinuto());
            sentencia.setInt(5, bloqueo.finMinuto());
            sentencia.setString(6, bloqueo.puntos());
            sentencia.setTimestamp(7, cargadoEn, Calendar.getInstance(TimeZone.getTimeZone(ZoneOffset.UTC)));
        });
    }

    @Override
    public List<BloqueoRegistrado> listarDelLote(String lote) {
        return jdbc.query(LISTAR, (fila, numero) -> new BloqueoRegistrado(fila.getString("lote"),
                fila.getString("mes_archivo"), fila.getInt("orden"), fila.getInt("inicio_minuto"),
                fila.getInt("fin_minuto"), fila.getString("puntos")), lote);
    }

    @Override
    public Set<YearMonth> mesesDelLote(String lote) {
        return jdbc.queryForList(MESES, String.class, lote).stream()
                .map(mes -> YearMonth.parse(mes, FORMATO_MES)).collect(Collectors.toSet());
    }

    @Override
    public boolean tieneEjecucion(String lote) {
        Long vinculados = jdbc.queryForObject(CONTAR_VINCULADOS, Long.class, lote);
        return vinculados != null && vinculados > 0;
    }

    @Override
    @Transactional
    public int borrarMes(String lote, YearMonth mes) {
        return jdbc.update(BORRAR_MES, lote, mes.format(FORMATO_MES));
    }

    @Override
    public int vincularLote(String lote, String ejecucionId) {
        return jdbc.update(VINCULAR, ejecucionId, lote);
    }

    @Override
    public int borrarLotesSinEjecucion() {
        return jdbc.update(BORRAR_SIN_EJECUCION);
    }
}
