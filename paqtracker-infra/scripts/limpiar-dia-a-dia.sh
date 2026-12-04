#!/usr/bin/env bash
# Deja la operacion dia a dia sin pedidos ni historial, como pide la prueba OpeDiaDia ("la tabla de envios debe
# estar limpia"): borra los pedidos registrados en la operacion, sus averias, los bloqueos registrados en vivo y
# el registro del dia a dia de cada mes. No toca las simulaciones (sus lotes y resultados), los parametros del
# dominio ni los rangos del semaforo.
#
# Uso, en la VM y desde la raiz del repositorio:
#   bash paqtracker-infra/scripts/limpiar-dia-a-dia.sh
#
# Hace un respaldo de la base en el home antes de borrar y pide confirmacion. Detiene la API mientras borra
# (el dia a dia guarda su avance) y la vuelve a arrancar: el dia a dia empieza de cero desde ese instante.
set -euo pipefail

ARCHIVO_ENV="${ARCHIVO_ENV:-/etc/paqtracker/paqtracker.env}"
SERVICIO=paqtracker-api

leer() {
    sudo grep -E "^$1=" "$ARCHIVO_ENV" | head -n 1 | cut -d= -f2- | sed -e "s/^['\"]//" -e "s/['\"]$//"
}

DB_NAME="$(leer DB_NAME)"
DB_USER="$(leer DB_USER)"
DB_HOST="$(leer DB_HOST)"
DB_PORT="$(leer DB_PORT)"
DB_NAME="${DB_NAME:-paqtracker}"
DB_USER="${DB_USER:-paq_user}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
# La clave va por variable de entorno para que no aparezca en la lista de procesos.
MYSQL_PWD="$(leer DB_PASSWORD)"
export MYSQL_PWD
if [ -z "$MYSQL_PWD" ]; then
    echo "!! No se encontro DB_PASSWORD en ${ARCHIVO_ENV}" >&2
    exit 1
fi

mysql_app() {
    mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" "$DB_NAME" "$@"
}

echo "== Estado actual"
mysql_app -e "SELECT COUNT(*) AS pedidos_dia_a_dia FROM pedido WHERE origen = 'MANUAL';
              SELECT COUNT(*) AS bloqueos_dia_a_dia FROM bloqueo WHERE lote = 'dia-a-dia';
              SELECT id, entregas, incumplimientos FROM ejecucion WHERE id LIKE 'dia-a-dia-%';"

read -r -p "Se borraran los pedidos y el historial del dia a dia. Escriba LIMPIAR para continuar: " respuesta
if [ "$respuesta" != "LIMPIAR" ]; then
    echo "== Cancelado: no se cambio nada"
    exit 0
fi

RESPALDO="$HOME/respaldo-paqtracker-$(date +%F-%H%M%S).sql"
echo "== Respaldo en ${RESPALDO}"
mysqldump --no-tablespaces --single-transaction -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" "$DB_NAME" > "$RESPALDO"

echo "== Deteniendo la API"
sudo systemctl stop "$SERVICIO"

echo "== Borrando pedidos, averias, bloqueos e historial del dia a dia"
mysql_app -e "DELETE FROM averia WHERE ejecucion_id LIKE 'dia-a-dia-%';
              DELETE FROM bloqueo WHERE lote = 'dia-a-dia';
              DELETE FROM pedido WHERE origen = 'MANUAL';
              DELETE FROM ejecucion WHERE id LIKE 'dia-a-dia-%';"

echo "== Arrancando la API"
sudo systemctl start "$SERVICIO"

mysql_app -e "SELECT COUNT(*) AS pedidos_dia_a_dia FROM pedido WHERE origen = 'MANUAL';"
echo "== Listo. Para deshacer: mysql -u ${DB_USER} -p ${DB_NAME} < ${RESPALDO}"
