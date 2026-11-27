"""
Migracion unica: pasa data/motores.txt, data/valvulas.txt y data/sensores.txt
(JSON plano) a una base SQLite en data/secador.db, con una tabla por tipo.

No borra los .txt (quedan como respaldo/legacy). Se puede volver a correr las
veces que haga falta; cada corrida reconstruye las 3 tablas desde cero a
partir de los .txt (no acumula duplicados).

Uso:
    python migrar_a_sqlite.py
"""

import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "data" / "secador.db"

# Mismas columnas que data/<tipo>.txt, sin contar id/activo/eliminado_en
# (esas las maneja la tabla aparte). Debe mantenerse igual al esquema de
# js/esquemas-equipos.js.
COLUMNAS = {
    "motores": [
        "codigo", "descripcion", "fabricante", "modelo", "numero_serie",
        "imagen", "x", "y",
        "potencia_hp", "voltaje_v", "corriente_nominal_a", "frecuencia_hz",
        "factor_potencia", "tipo_conexion", "clase_aislamiento",
        "tiene_variador", "clave_variador", "variador_marca", "variador_modelo",
        "variador_refacciones_stock",
        "velocidad_rpm", "tipo_rodamiento_delantero", "tipo_rodamiento_trasero",
        "tipo_sello", "tipo_transmision", "lubricacion", "peso_kg",
        "fecha_instalacion", "ultimo_mantenimiento", "frecuencia_mantenimiento_dias",
        "horometro_horas", "estado", "refacciones_almacen", "refacciones_taller",
        "observaciones",
    ],
    "valvulas": [
        "codigo", "subtipo", "descripcion", "fabricante", "modelo", "numero_serie",
        "imagen", "x", "y",
        "diametro", "material_cuerpo", "tipo_actuador", "señal_control",
        "presion_trabajo", "temperatura_trabajo", "fluido",
        "fecha_instalacion", "ultimo_mantenimiento", "frecuencia_mantenimiento_dias",
        "estado", "refacciones_almacen", "refacciones_taller", "observaciones",
    ],
    "sensores": [
        "codigo", "subtipo", "descripcion", "fabricante", "modelo", "numero_serie",
        "imagen", "x", "y",
        "rango", "unidad", "señal_salida", "precision", "alimentacion_v",
        "fecha_instalacion", "ultima_calibracion", "frecuencia_calibracion_dias",
        "estado", "refacciones_almacen", "refacciones_taller", "observaciones",
    ],
}


# Columnas booleanas (0/1): deben ser INTEGER, no TEXT. Con afinidad TEXT,
# SQLite convertiria el 0/1 a los strings "0"/"1", y en JavaScript el string
# "0" es verdadero (cualquier string no vacio lo es) - eso rompe el checkbox.
COLUMNAS_ENTERAS = {"tiene_variador"}


def crear_tabla(con, tabla, columnas):
    con.execute(f'DROP TABLE IF EXISTS "{tabla}"')
    partes_columnas = []
    for c in columnas:
        if c in ("x", "y"):
            continue
        tipo_sql = "INTEGER" if c in COLUMNAS_ENTERAS else "TEXT"
        partes_columnas.append(f'"{c}" {tipo_sql}')
    columnas_sql = ",\n            ".join(partes_columnas)
    con.execute(f'''
        CREATE TABLE "{tabla}" (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            {columnas_sql},
            "x" REAL NOT NULL DEFAULT 0,
            "y" REAL NOT NULL DEFAULT 0,
            activo INTEGER NOT NULL DEFAULT 1,
            eliminado_en TEXT
        )
    ''')


def migrar_tabla(con, tabla, columnas):
    origen = ROOT / "data" / f"{tabla}.txt"
    if not origen.exists():
        print(f"  (sin {origen.name}, se omite)")
        return 0

    registros = json.loads(origen.read_text(encoding="utf-8-sig") or "[]")
    columnas_sql = ", ".join(f'"{c}"' for c in columnas)
    placeholders = ", ".join("?" for _ in columnas)

    def valor_por_defecto(c):
        if c in ("x", "y"):
            return 0
        if c in COLUMNAS_ENTERAS:
            return 0
        return ""

    for r in registros:
        valores = []
        for c in columnas:
            v = r.get(c, valor_por_defecto(c))
            if c in COLUMNAS_ENTERAS:
                v = 1 if v else 0
            valores.append(v)
        con.execute(
            f'INSERT INTO "{tabla}" (id, {columnas_sql}, activo, eliminado_en) '
            f'VALUES (?, {placeholders}, ?, ?)',
            [r.get("id"), *valores, 1 if r.get("activo", True) else 0, r.get("eliminado_en")],
        )
    return len(registros)


def main():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(DB_PATH))
    try:
        for tabla, columnas in COLUMNAS.items():
            crear_tabla(con, tabla, columnas)
            n = migrar_tabla(con, tabla, columnas)
            print(f"{tabla}: {n} registros migrados")
        con.commit()
    finally:
        con.close()

    print(f"Listo -> {DB_PATH}")


if __name__ == "__main__":
    main()
