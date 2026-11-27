"""
Servidor sencillo para Secador Interactivo.

Sirve los archivos estaticos del proyecto (index.html, editor-*.html, css/,
js/, imagenes/, data/) y expone una API CRUD con login por sesion (cookie) y
3 roles: admin, operador, consulta.

    POST   /api/login           -> {usuario, password} -> set-cookie de sesion
    POST   /api/logout          -> cierra la sesion actual
    GET    /api/me              -> quien soy (usuario/nombre/rol), 401 si no hay sesion

    GET    /api/<tipo>                     -> lista de activos (excluye los eliminados)
    GET    /api/<tipo>/<id>                -> un registro (activo o no)
    POST   /api/<tipo>                     -> crea (body = campos, sin id)
    PUT    /api/<tipo>/<id>                -> actualiza (body = campos a cambiar)
    DELETE /api/<tipo>/<id>                -> baja logica (marca activo=0, no borra la fila)

    PUT    /api/<tipo>/<id>/semaforo           -> cambia el color (body={"color": "verde|amarillo|rojo"})
    GET    /api/<tipo>/<id>/semaforo/historial -> quien lo cambio y cuando (mas reciente primero)

    <tipo> es uno de: motores, valvulas, sensores, usuarios

Permisos por tipo (ver RECURSOS mas abajo):
  - motores/valvulas/sensores: cualquiera logueado puede leer; solo admin edita
    la ficha tecnica; el semaforo lo cambian admin y operador.
  - usuarios: solo admin (alta de cuentas nuevas).

Los "eliminados" nunca se borran de la tabla: DELETE solo marca activo=0.
Esto evita perder datos por error y deja todo recuperable con un UPDATE
directo en la base (activo -> 1).

Los datos viven en data/secador.db (SQLite, un solo archivo). No hay ORM ni
framework de auth: sqlite3 + hashlib + http.cookies, todo libreria estandar,
para no pedirle a nadie en la empresa que instale nada mas alla de Python.

Uso:
    python server.py [puerto]

Antes de la primera vez, hay que crear la base y el usuario admin inicial:
    python migrar_a_sqlite.py
    python crear_auth.py
"""

import hashlib
import json
import mimetypes
import secrets
import socket
import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from http.cookies import SimpleCookie
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit

# Raiz del proyecto = carpeta donde vive este archivo (index.html, css/, js/, etc.)
ROOT = Path(__file__).resolve().parent
DEFAULT_PORT = 8000
DB_PATH = ROOT / "data" / "secador.db"

# Legacy: editor.html/equipos.json (vista generica anterior a la separacion por tipo).
EQUIPOS_PATH = ROOT / "data" / "equipos.json"

SESSION_COOKIE = "secador_sesion"
SESSION_HORAS = 8

# Cada recurso: sus columnas editables (lista blanca contra SQL dinamico),
# que roles pueden leerlo (None = cualquiera con sesion) y que roles pueden
# escribirlo (crear/editar/eliminar).
RECURSOS = {
    "motores": {
        "columnas": [
            "codigo", "descripcion", "fabricante", "modelo", "numero_serie", "imagen",
            "potencia_hp", "voltaje_v", "corriente_nominal_a", "frecuencia_hz",
            "factor_potencia", "tipo_conexion", "clase_aislamiento",
            "tiene_variador", "clave_variador", "variador_marca", "variador_modelo",
            "variador_refacciones_stock",
            "velocidad_rpm", "tipo_rodamiento_delantero", "tipo_rodamiento_trasero",
            "tipo_sello", "tipo_transmision", "lubricacion", "peso_kg",
            "fecha_instalacion", "ultimo_mantenimiento", "frecuencia_mantenimiento_dias",
            "horometro_horas", "estado", "refacciones_almacen", "refacciones_taller",
            "observaciones", "x", "y", "activo",
        ],
        "leer": None,
        "escribir": {"admin"},
        "requerido": "codigo",
    },
    "valvulas": {
        "columnas": [
            "codigo", "subtipo", "descripcion", "fabricante", "modelo", "numero_serie",
            "imagen", "diametro", "material_cuerpo", "tipo_actuador", "señal_control",
            "presion_trabajo", "temperatura_trabajo", "fluido",
            "fecha_instalacion", "ultimo_mantenimiento", "frecuencia_mantenimiento_dias",
            "estado", "refacciones_almacen", "refacciones_taller", "observaciones",
            "x", "y", "activo",
        ],
        "leer": None,
        "escribir": {"admin"},
        "requerido": "codigo",
    },
    "sensores": {
        "columnas": [
            "codigo", "subtipo", "descripcion", "fabricante", "modelo", "numero_serie",
            "imagen", "rango", "unidad", "señal_salida", "precision", "alimentacion_v",
            "fecha_instalacion", "ultima_calibracion", "frecuencia_calibracion_dias",
            "estado", "refacciones_almacen", "refacciones_taller", "observaciones",
            "x", "y", "activo",
        ],
        "leer": None,
        "escribir": {"admin"},
        "requerido": "codigo",
    },
    "usuarios": {
        "columnas": ["usuario", "nombre", "rol", "activo"],
        "leer": {"admin"},
        "escribir": {"admin"},
        "requerido": "usuario",
    },
}

# Semaforo de estado operativo (separado de la ficha tecnica): lo pueden
# cambiar admin y operador (consulta solo lo ve), y cada cambio queda
# registrado en semaforo_historial (quien, cuando, de que color a que color).
COLORES_SEMAFORO = {"verde", "amarillo", "rojo"}
PERMISOS_SEMAFORO = {"admin", "operador"}

# mimetypes no trae estos tipos por defecto en todas las instalaciones de Python/Windows.
mimetypes.add_type("image/avif", ".avif")
mimetypes.add_type("application/javascript", ".js")


def conectar():
    con = sqlite3.connect(str(DB_PATH), timeout=5)
    con.row_factory = sqlite3.Row
    return con


def columnas_select(tipo):
    """'*' normalmente, pero para usuarios una lista explicita que excluye
    password_salt/password_hash: esos nunca deben salir en una respuesta."""
    if tipo == "usuarios":
        return "id, usuario, nombre, rol, activo, creado_en"
    return "*"


def campos_validos(tipo, body):
    """Filtra el body del cliente a solo las columnas conocidas de ese recurso
    (lista blanca), para no poder inyectar columnas via SQL dinamico."""
    permitidas = set(RECURSOS[tipo]["columnas"])
    return {k: v for k, v in body.items() if k in permitidas}


def hash_password(password, salt_hex=None):
    salt_hex = salt_hex or secrets.token_hex(16)
    derivado = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 100_000
    )
    return salt_hex, derivado.hex()


def verificar_password(password, salt_hex, hash_esperado):
    _, derivado = hash_password(password, salt_hex)
    return secrets.compare_digest(derivado, hash_esperado)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        # directory=ROOT hace que SimpleHTTPRequestHandler sirva los archivos del
        # proyecto y bloquee automaticamente cualquier intento de salirse de esa
        # carpeta (path traversal tipo "../../").
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        # Log con fecha/hora en vez del formato por defecto (mas facil de leer en consola).
        print("[%s] %s" % (self.log_date_time_string(), format % args))

    def end_headers(self):
        # Mientras el sistema esta en desarrollo activo, evita que el navegador
        # cachee HTML/CSS/JS viejos y esconda cambios recien hechos.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _partes_ruta(self):
        return [p for p in urlsplit(self.path).path.split("/") if p]

    def _send_json(self, status, payload, cookie_header=None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if cookie_header:
            self.send_header("Set-Cookie", cookie_header)
        self.end_headers()
        self.wfile.write(body)

    def _leer_json_body(self):
        """Lee y valida el body como JSON. Si falla, ya responde el error y
        devuelve None (el llamador debe simplemente 'return' en ese caso)."""
        try:
            length = int(self.headers.get("Content-Length", 0))
            raw = self.rfile.read(length).decode("utf-8-sig")
            return json.loads(raw)
        except (ValueError, UnicodeDecodeError):
            self._send_json(400, {"ok": False, "error": "JSON invalido"})
            return None

    # ---------- sesion / auth ----------

    def _token_cookie(self):
        header = self.headers.get("Cookie")
        if not header:
            return None
        cookie = SimpleCookie()
        cookie.load(header)
        if SESSION_COOKIE not in cookie:
            return None
        return cookie[SESSION_COOKIE].value

    def usuario_actual(self):
        token = self._token_cookie()
        if not token:
            return None
        con = conectar()
        try:
            fila = con.execute(
                "SELECT u.id, u.usuario, u.nombre, u.rol FROM sesiones s "
                "JOIN usuarios u ON u.id = s.usuario_id "
                "WHERE s.token = ? AND s.expira_en > ? AND u.activo = 1",
                (token, datetime.now(timezone.utc).isoformat()),
            ).fetchone()
            return dict(fila) if fila else None
        finally:
            con.close()

    def _requerir_sesion(self, roles=None):
        """Exige sesion valida (y, si se da 'roles', que el rol este ahi).
        Si falla, ya responde 401/403 y devuelve None (el llamador debe
        simplemente 'return' en ese caso)."""
        usuario = self.usuario_actual()
        if usuario is None:
            self._send_json(401, {"ok": False, "error": "No autenticado"})
            return None
        if roles is not None and usuario["rol"] not in roles:
            self._send_json(403, {"ok": False, "error": "No autorizado para este rol"})
            return None
        return usuario

    def _cookie_sesion(self, token, max_age):
        cookie = SimpleCookie()
        cookie[SESSION_COOKIE] = token
        cookie[SESSION_COOKIE]["path"] = "/"
        cookie[SESSION_COOKIE]["httponly"] = True
        cookie[SESSION_COOKIE]["samesite"] = "Lax"
        cookie[SESSION_COOKIE]["max-age"] = max_age
        return cookie[SESSION_COOKIE].OutputString()

    def _login(self):
        body = self._leer_json_body()
        if body is None:
            return

        usuario_str = str(body.get("usuario", "")).strip()
        password = str(body.get("password", ""))

        con = conectar()
        try:
            fila = con.execute(
                "SELECT * FROM usuarios WHERE usuario = ? AND activo = 1", (usuario_str,)
            ).fetchone()
            if fila is None or not verificar_password(password, fila["password_salt"], fila["password_hash"]):
                self._send_json(401, {"ok": False, "error": "Usuario o contraseña incorrectos"})
                return

            token = secrets.token_hex(32)
            ahora = datetime.now(timezone.utc)
            expira = ahora + timedelta(hours=SESSION_HORAS)
            con.execute(
                "INSERT INTO sesiones (token, usuario_id, creado_en, expira_en) VALUES (?, ?, ?, ?)",
                (token, fila["id"], ahora.isoformat(), expira.isoformat()),
            )
            con.commit()

            cookie_header = self._cookie_sesion(token, SESSION_HORAS * 3600)
            self._send_json(200, {
                "ok": True, "usuario": fila["usuario"], "nombre": fila["nombre"], "rol": fila["rol"],
            }, cookie_header=cookie_header)
        finally:
            con.close()

    def _logout(self):
        token = self._token_cookie()
        if token:
            con = conectar()
            try:
                con.execute("DELETE FROM sesiones WHERE token = ?", (token,))
                con.commit()
            finally:
                con.close()
        cookie_header = self._cookie_sesion("", 0)
        self._send_json(200, {"ok": True}, cookie_header=cookie_header)

    def _me(self):
        usuario = self.usuario_actual()
        if usuario is None:
            self._send_json(401, {"ok": False, "error": "No autenticado"})
        else:
            self._send_json(200, {"ok": True, **usuario})

    # ---------- GET ----------

    def do_GET(self):
        partes = self._partes_ruta()

        if partes == ["api", "me"]:
            self._me()
            return

        if (len(partes) == 5 and partes[0] == "api" and partes[1] in ("motores", "valvulas", "sensores")
                and partes[3] == "semaforo" and partes[4] == "historial"):
            if self._requerir_sesion(RECURSOS[partes[1]]["leer"]) is None:
                return
            con = conectar()
            try:
                filas = con.execute(
                    "SELECT h.color_anterior, h.color_nuevo, h.fecha, u.usuario, u.nombre "
                    "FROM semaforo_historial h JOIN usuarios u ON u.id = h.usuario_id "
                    "WHERE h.tipo_activo = ? AND h.activo_id = ? "
                    "ORDER BY h.id DESC",
                    (partes[1], partes[2]),
                ).fetchall()
                self._send_json(200, [dict(f) for f in filas])
            finally:
                con.close()
            return

        if partes[:1] == ["api"] and len(partes) in (2, 3) and partes[1] in RECURSOS:
            tipo = partes[1]
            if self._requerir_sesion(RECURSOS[tipo]["leer"]) is None:
                return

            con = conectar()
            try:
                cols = columnas_select(tipo)
                if len(partes) == 3:
                    fila = con.execute(
                        f'SELECT {cols} FROM "{tipo}" WHERE id = ?', (partes[2],)
                    ).fetchone()
                    if fila is None:
                        self._send_json(404, {"ok": False, "error": "No encontrado"})
                    else:
                        self._send_json(200, dict(fila))
                else:
                    # La lista general solo muestra activos; los dados de baja
                    # siguen en la tabla pero no aparecen en visor ni editores.
                    filas = con.execute(
                        f'SELECT {cols} FROM "{tipo}" WHERE activo = 1 ORDER BY id'
                    ).fetchall()
                    self._send_json(200, [dict(f) for f in filas])
            finally:
                con.close()
            return

        super().do_GET()

    # ---------- POST ----------

    def do_POST(self):
        if self.path == "/api/login":
            self._login()
            return
        if self.path == "/api/logout":
            self._logout()
            return
        if self.path == "/guardar-equipos":
            self._guardar_equipos_legacy()
            return

        partes = self._partes_ruta()
        if len(partes) == 2 and partes[0] == "api" and partes[1] in RECURSOS:
            tipo = partes[1]
            usuario = self._requerir_sesion(RECURSOS[tipo]["escribir"])
            if usuario is None:
                return

            body = self._leer_json_body()
            if body is None:
                return

            campo_req = RECURSOS[tipo]["requerido"]
            if not str(body.get(campo_req, "")).strip():
                self._send_json(400, {"ok": False, "error": f"El campo '{campo_req}' es obligatorio"})
                return

            datos = campos_validos(tipo, body)
            if tipo == "usuarios":
                self._alta_usuario(body)
                return
            datos.setdefault("activo", 1)
            if tipo in ("motores", "valvulas", "sensores"):
                datos.setdefault("x", 0)
                datos.setdefault("y", 0)
                datos.setdefault("semaforo", "verde")

            columnas_sql = ", ".join(f'"{c}"' for c in datos)
            placeholders = ", ".join("?" for _ in datos)

            con = conectar()
            try:
                cursor = con.execute(
                    f'INSERT INTO "{tipo}" ({columnas_sql}) VALUES ({placeholders})',
                    list(datos.values()),
                )
                con.commit()
                fila = con.execute(
                    f'SELECT * FROM "{tipo}" WHERE id = ?', (cursor.lastrowid,)
                ).fetchone()
                self._send_json(201, dict(fila))
            finally:
                con.close()
            return

        self._send_json(404, {"ok": False, "error": "No encontrado"})

    def _alta_usuario(self, body):
        """POST /api/usuarios: caso especial porque hay que hashear la
        contraseña, no guardarla tal cual como cualquier otra columna."""
        usuario_str = str(body.get("usuario", "")).strip()
        password = str(body.get("password", ""))
        nombre = str(body.get("nombre", "")).strip()
        rol = str(body.get("rol", "")).strip()

        if rol not in ("admin", "operador", "consulta"):
            self._send_json(400, {"ok": False, "error": "Rol invalido"})
            return
        if len(password) < 6:
            self._send_json(400, {"ok": False, "error": "La contraseña debe tener al menos 6 caracteres"})
            return

        salt, hash_ = hash_password(password)
        con = conectar()
        try:
            try:
                cursor = con.execute(
                    "INSERT INTO usuarios (usuario, nombre, rol, password_salt, password_hash, activo, creado_en) "
                    "VALUES (?, ?, ?, ?, ?, 1, ?)",
                    (usuario_str, nombre, rol, salt, hash_,
                     datetime.now(timezone.utc).isoformat(timespec="seconds")),
                )
            except sqlite3.IntegrityError:
                self._send_json(400, {"ok": False, "error": "Ese usuario ya existe"})
                return
            con.commit()
            fila = con.execute(
                "SELECT id, usuario, nombre, rol, activo FROM usuarios WHERE id = ?",
                (cursor.lastrowid,),
            ).fetchone()
            self._send_json(201, dict(fila))
        finally:
            con.close()

    # ---------- PUT ----------

    def do_PUT(self):
        partes = self._partes_ruta()

        if (len(partes) == 4 and partes[0] == "api" and partes[1] in ("motores", "valvulas", "sensores")
                and partes[3] == "semaforo"):
            self._cambiar_semaforo(partes[1], partes[2])
            return

        if len(partes) == 3 and partes[0] == "api" and partes[1] in RECURSOS:
            tipo = partes[1]
            if self._requerir_sesion(RECURSOS[tipo]["escribir"]) is None:
                return

            try:
                id_ = int(partes[2])
            except ValueError:
                self._send_json(400, {"ok": False, "error": "id invalido"})
                return

            body = self._leer_json_body()
            if body is None:
                return

            datos = campos_validos(tipo, body)

            con = conectar()
            try:
                existente = con.execute(
                    f'SELECT id FROM "{tipo}" WHERE id = ?', (id_,)
                ).fetchone()
                if existente is None:
                    self._send_json(404, {"ok": False, "error": "No encontrado"})
                    return

                if datos:
                    set_sql = ", ".join(f'"{c}" = ?' for c in datos)
                    con.execute(
                        f'UPDATE "{tipo}" SET {set_sql} WHERE id = ?',
                        [*datos.values(), id_],
                    )
                    con.commit()

                fila = con.execute(
                    f'SELECT {columnas_select(tipo)} FROM "{tipo}" WHERE id = ?', (id_,)
                ).fetchone()
                self._send_json(200, dict(fila))
            finally:
                con.close()
            return

        self._send_json(404, {"ok": False, "error": "No encontrado"})

    def _cambiar_semaforo(self, tipo, id_str):
        usuario = self._requerir_sesion(PERMISOS_SEMAFORO)
        if usuario is None:
            return

        try:
            id_ = int(id_str)
        except ValueError:
            self._send_json(400, {"ok": False, "error": "id invalido"})
            return

        body = self._leer_json_body()
        if body is None:
            return

        color = str(body.get("color", "")).strip().lower()
        if color not in COLORES_SEMAFORO:
            self._send_json(400, {"ok": False, "error": "color debe ser verde, amarillo o rojo"})
            return

        con = conectar()
        try:
            fila = con.execute(f'SELECT semaforo FROM "{tipo}" WHERE id = ?', (id_,)).fetchone()
            if fila is None:
                self._send_json(404, {"ok": False, "error": "No encontrado"})
                return

            color_anterior = fila["semaforo"]
            ahora = datetime.now(timezone.utc).isoformat(timespec="seconds")

            con.execute(f'UPDATE "{tipo}" SET semaforo = ? WHERE id = ?', (color, id_))
            con.execute(
                "INSERT INTO semaforo_historial "
                "(tipo_activo, activo_id, color_anterior, color_nuevo, usuario_id, fecha) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (tipo, id_, color_anterior, color, usuario["id"], ahora),
            )
            con.commit()

            self._send_json(200, {
                "ok": True, "semaforo": color, "cambiado_por": usuario["usuario"], "fecha": ahora,
            })
        finally:
            con.close()

    # ---------- DELETE ----------

    def do_DELETE(self):
        partes = self._partes_ruta()
        if len(partes) == 3 and partes[0] == "api" and partes[1] in RECURSOS:
            tipo = partes[1]
            if self._requerir_sesion(RECURSOS[tipo]["escribir"]) is None:
                return

            try:
                id_ = int(partes[2])
            except ValueError:
                self._send_json(400, {"ok": False, "error": "id invalido"})
                return

            con = conectar()
            try:
                # Baja logica: la fila se queda en la tabla, solo se marca
                # como inactiva. Nada se borra fisicamente.
                cursor = con.execute(
                    f'UPDATE "{tipo}" SET activo = 0, eliminado_en = ? WHERE id = ?',
                    (datetime.now(timezone.utc).isoformat(timespec="seconds"), id_),
                )
                con.commit()
                if cursor.rowcount == 0:
                    self._send_json(404, {"ok": False, "error": "No encontrado"})
                else:
                    self._send_json(200, {"ok": True})
            finally:
                con.close()
            return

        self._send_json(404, {"ok": False, "error": "No encontrado"})

    # ---------- legacy ----------

    def _guardar_equipos_legacy(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            raw = self.rfile.read(length).decode("utf-8-sig")
            datos = json.loads(raw)
        except (ValueError, UnicodeDecodeError):
            self._send_json(400, {"ok": False, "error": "JSON invalido"})
            return

        try:
            EQUIPOS_PATH.parent.mkdir(parents=True, exist_ok=True)
            EQUIPOS_PATH.write_text(
                json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8"
            )
        except OSError as exc:
            self._send_json(500, {"ok": False, "error": f"No se pudo guardar: {exc}"})
            return

        self._send_json(200, {"ok": True})


def ip_local():
    # Truco clasico: "conectar" un socket UDP a una IP externa no envia trafico
    # real, pero obliga al SO a elegir la interfaz de red correcta, de la cual
    # leemos la IP local (la de la red de la empresa, no 127.0.0.1).
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def main():
    if not DB_PATH.exists():
        print(f"No se encontro {DB_PATH}.")
        print("Corre primero: python migrar_a_sqlite.py  y  python crear_auth.py")
        sys.exit(1)

    port = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PORT
    # ThreadingHTTPServer: cada request en su propio hilo, para que varias
    # personas de la planta puedan ver/editar equipos a la vez sin bloquearse.
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)

    print(f"Sirviendo {ROOT}")
    print(f"  Base de datos: {DB_PATH}")
    print(f"  Local:     http://localhost:{port}/")
    print(f"  Red local: http://{ip_local()}:{port}/")
    print("Presiona Ctrl+C para detener.")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
        server.shutdown()


if __name__ == "__main__":
    main()
