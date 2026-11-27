"""
Crea (si no existen) las tablas de autenticacion y ordenes de trabajo:

    usuarios          - cuentas, con contraseña hasheada (nunca en texto plano)
    sesiones          - tokens de sesion activos (login por cookie)
    ordenes_trabajo   - reportes de OT, ligados a un equipo (motor/valvula/sensor)

A diferencia de migrar_a_sqlite.py, este script NO borra nada si ya existe
(usa CREATE TABLE IF NOT EXISTS): se puede correr las veces que haga falta
sin perder usuarios ni ordenes de trabajo ya creadas.

Si no hay ningun usuario, crea un admin inicial:
    usuario: admin
    password: admin123   <-- cambiala despues de tu primer login

Uso:
    python crear_auth.py
"""

import hashlib
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "data" / "secador.db"

ROLES_VALIDOS = ("admin", "supervisor", "consulta")


def hash_password(password, salt_hex=None):
    salt_hex = salt_hex or secrets.token_hex(16)
    derivado = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 100_000
    )
    return salt_hex, derivado.hex()


def crear_tablas(con):
    con.execute('''
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario TEXT UNIQUE NOT NULL,
            nombre TEXT,
            rol TEXT NOT NULL CHECK (rol IN ('admin','supervisor','consulta')),
            password_salt TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            activo INTEGER NOT NULL DEFAULT 1,
            creado_en TEXT NOT NULL
        )
    ''')
    con.execute('''
        CREATE TABLE IF NOT EXISTS sesiones (
            token TEXT PRIMARY KEY,
            usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
            creado_en TEXT NOT NULL,
            expira_en TEXT NOT NULL
        )
    ''')
    con.execute('''
        CREATE TABLE IF NOT EXISTS ordenes_trabajo (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tipo_activo TEXT NOT NULL CHECK (tipo_activo IN ('motores','valvulas','sensores')),
            activo_id INTEGER NOT NULL,
            tipo_ot TEXT,
            prioridad TEXT,
            descripcion TEXT,
            estado TEXT NOT NULL DEFAULT 'Abierta',
            asignado_a TEXT,
            solucion TEXT,
            creado_por INTEGER REFERENCES usuarios(id),
            fecha_creacion TEXT NOT NULL,
            fecha_cierre TEXT,
            activo INTEGER NOT NULL DEFAULT 1,
            eliminado_en TEXT
        )
    ''')


def sembrar_admin(con):
    existe = con.execute("SELECT COUNT(*) FROM usuarios").fetchone()[0]
    if existe:
        return False

    salt, hash_ = hash_password("admin123")
    con.execute(
        "INSERT INTO usuarios (usuario, nombre, rol, password_salt, password_hash, activo, creado_en) "
        "VALUES (?, ?, ?, ?, ?, 1, ?)",
        ("admin", "Administrador", "admin", salt, hash_,
         datetime.now(timezone.utc).isoformat(timespec="seconds")),
    )
    return True


def main():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(DB_PATH))
    try:
        crear_tablas(con)
        creado = sembrar_admin(con)
        con.commit()
    finally:
        con.close()

    print("Tablas usuarios / sesiones / ordenes_trabajo listas.")
    if creado:
        print("Usuario admin creado -> usuario: admin  /  password: admin123")
        print("Cambia esa contraseña despues de tu primer login.")
    else:
        print("Ya habia usuarios, no se creo ninguno nuevo.")


if __name__ == "__main__":
    main()
