#!/bin/bash
# Runs once, when the wayora-mysql-data volume is first initialised.
# Creates the WAYORA databases and a least-privilege application user.
set -euo pipefail

if [ -z "${WAYORA_DB_PASSWORD:-}" ]; then
  echo "[wayora-init] WAYORA_DB_PASSWORD is not set" >&2
  exit 1
fi
case "$WAYORA_DB_PASSWORD" in
  *\'* | *\\*)
    echo "[wayora-init] WAYORA_DB_PASSWORD must not contain quotes or backslashes" >&2
    exit 1
    ;;
esac

MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --protocol=socket -uroot <<SQL
CREATE DATABASE IF NOT EXISTS wayora        CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS wayora_shadow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'wayora'@'%' IDENTIFIED BY '${WAYORA_DB_PASSWORD}';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES ON wayora.*        TO 'wayora'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES ON wayora_shadow.* TO 'wayora'@'%';
FLUSH PRIVILEGES;
SQL

echo "[wayora-init] Created databases wayora, wayora_shadow and user wayora"
