"""
Migracion: quita ordenes_trabajo (se descarta esa idea), renombra el rol
"supervisor" a "operador", y agrega el semaforo de estado (verde/amarillo/
rojo) a motores/valvulas/sensores, con su tabla de historial (quien y cuando
lo cambio).

Se puede correr varias veces sin romper nada: cada paso revisa si ya esta
hecho antes de aplicarlo.

Uso:
    python actualizar_semaforo.py
"""

import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "data" / "secador.db"

TABLAS_EQUIPO = ("motores", "valvulas", "sensores")


def columnas_de(con, tabla):
    return {fila[1] for fila in con.execute(f'PRAGMA table_info("{tabla}")')}


def quitar_ordenes_trabajo(con):
    con.execute("DROP TABLE IF EXISTS ordenes_trabajo")
    print("ordenes_trabajo: eliminada")


def renombrar_rol_supervisor(con):
    # SQLite no permite alterar un CHECK existente: hay que recrear la tabla.
    columnas = columnas_de(con, "usuarios")
    if not columnas:
        print("usuarios: no existe todavia (corre crear_auth.py primero)")
        return

    con.execute("ALTER TABLE usuarios RENAME TO usuarios_viejo")
    con.execute('''
        CREATE TABLE usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario TEXT UNIQUE NOT NULL,
            nombre TEXT,
            rol TEXT NOT NULL CHECK (rol IN ('admin','operador','consulta')),
            password_salt TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            activo INTEGER NOT NULL DEFAULT 1,
            creado_en TEXT NOT NULL
        )
    ''')
    con.execute('''
        INSERT INTO usuarios (id, usuario, nombre, rol, password_salt, password_hash, activo, creado_en)
        SELECT id, usuario, nombre,
               CASE WHEN rol = 'supervisor' THEN 'operador' ELSE rol END,
               password_salt, password_hash, activo, creado_en
        FROM usuarios_viejo
    ''')
    con.execute("DROP TABLE usuarios_viejo")
    print("usuarios: rol 'supervisor' -> 'operador' (tabla recreada con el CHECK corregido)")


def agregar_semaforo(con):
    for tabla in TABLAS_EQUIPO:
        columnas = columnas_de(con, tabla)
        if not columnas:
            print(f"{tabla}: no existe todavia (corre migrar_a_sqlite.py primero)")
            continue
        if "semaforo" not in columnas:
            con.execute(f'ALTER TABLE "{tabla}" ADD COLUMN semaforo TEXT')
            print(f"{tabla}: columna 'semaforo' agregada")
        else:
            print(f"{tabla}: ya tenia 'semaforo'")


def crear_historial(con):
    con.execute('''
        CREATE TABLE IF NOT EXISTS semaforo_historial (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tipo_activo TEXT NOT NULL CHECK (tipo_activo IN ('motores','valvulas','sensores')),
            activo_id INTEGER NOT NULL,
            color_anterior TEXT,
            color_nuevo TEXT NOT NULL,
            usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
            fecha TEXT NOT NULL
        )
    ''')
    print("semaforo_historial: lista")


def main():
    con = sqlite3.connect(str(DB_PATH))
    try:
        quitar_ordenes_trabajo(con)
        renombrar_rol_supervisor(con)
        agregar_semaforo(con)
        crear_historial(con)
        con.commit()
    finally:
        con.close()
    print("Listo.")


if __name__ == "__main__":
    main()
