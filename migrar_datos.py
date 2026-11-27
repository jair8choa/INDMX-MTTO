"""
Migracion unica: separa data/equipos.json (generico) en 3 archivos
independientes por tipo de activo, con campos especificos de mantenimiento:

    data/motores.txt
    data/valvulas.txt
    data/sensores.txt

No borra equipos.json (queda como respaldo/legacy). Se puede volver a correr
las veces que haga falta; cada corrida reconstruye los 3 archivos desde cero
a partir de equipos.json (no acumula duplicados).

Uso:
    python migrar_datos.py
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ORIGEN = ROOT / "data" / "equipos.json"


def extraer_numero(texto):
    # De cadenas como "7.5 HP" o "1,778 RPM" saca solo la parte numerica.
    if not texto:
        return ""
    m = re.search(r"[\d,.]+", texto)
    return m.group(0).replace(",", "") if m else ""


def extraer_vdf(texto):
    # De "1,778 RPM (VDF-03)" saca "VDF-03".
    if not texto:
        return ""
    m = re.search(r"VDF-\d+", texto)
    return m.group(0) if m else ""


def subtipo_sensor(descripcion):
    # Los datos viejos no traian un campo "Tipo" util para sensores; el
    # subtipo real esta implicito en la Descripcion. Lo normalizamos aqui.
    d = (descripcion or "").lower()
    if "nivel alto" in d:
        return "Sensor de nivel alto"
    if "nivel medio" in d:
        return "Sensor de nivel medio"
    if "nivel bajo" in d:
        return "Sensor de nivel bajo"
    if "presión diferencial" in d or "presion diferencial" in d:
        return "Transmisor de presión diferencial"
    if "temperatura" in d:
        return "Transmisor de temperatura"
    if "flujo" in d:
        return "Transmisor de flujo"
    if "presión" in d or "presion" in d:
        return "Transmisor de presión"
    if "posición" in d or "posicion" in d:
        return "Indicador de posición"
    return ""


def main():
    datos = json.loads(ORIGEN.read_text(encoding="utf-8-sig"))

    motores, valvulas, sensores = [], [], []
    siguiente_id = {"motor": 0, "valvula": 0, "sensor": 0}

    for imagen, items in datos.items():
        for item in items:
            tipo = item.get("tipo")
            d = item.get("datos", {})
            comun = {"imagen": imagen, "x": item.get("x"), "y": item.get("y")}
            codigo = d.get("Código", "")

            if tipo == "motor":
                siguiente_id["motor"] += 1
                motores.append({
                    "id": siguiente_id["motor"],
                    "codigo": codigo,
                    "descripcion": d.get("Descripción", ""),
                    **comun,
                    # Generales
                    "fabricante": "",
                    "modelo": "",
                    "numero_serie": "",
                    # Electrico
                    "potencia_hp": extraer_numero(d.get("Potencia", "")),
                    "voltaje_v": "",
                    "corriente_nominal_a": "",
                    "frecuencia_hz": "",
                    "factor_potencia": "",
                    "tipo_conexion": "",
                    "clase_aislamiento": "",
                    "variador_vdf": extraer_vdf(d.get("Velocidad", "")),
                    # Mecanico
                    "velocidad_rpm": extraer_numero(d.get("Velocidad", "")),
                    "tipo_rodamiento_delantero": "",
                    "tipo_rodamiento_trasero": "",
                    "tipo_sello": "",
                    "tipo_transmision": "",
                    "lubricacion": "",
                    "peso_kg": "",
                    # Mantenimiento
                    "fecha_instalacion": "",
                    "ultimo_mantenimiento": "",
                    "frecuencia_mantenimiento_dias": "",
                    "horometro_horas": "",
                    "estado": "Operativo",
                    "observaciones": "",
                })

            elif tipo == "valvula":
                siguiente_id["valvula"] += 1
                valvulas.append({
                    "id": siguiente_id["valvula"],
                    "codigo": codigo,
                    "subtipo": d.get("Tipo", ""),
                    "descripcion": d.get("Descripción", ""),
                    **comun,
                    "fabricante": "",
                    "modelo": "",
                    "numero_serie": "",
                    "diametro": "",
                    "material_cuerpo": "",
                    "tipo_actuador": "",
                    "señal_control": "",
                    "presion_trabajo": "",
                    "temperatura_trabajo": "",
                    "fluido": "",
                    "fecha_instalacion": "",
                    "ultimo_mantenimiento": "",
                    "frecuencia_mantenimiento_dias": "",
                    "estado": "Operativo",
                    "observaciones": "",
                })

            elif tipo == "sensor":
                siguiente_id["sensor"] += 1
                sensores.append({
                    "id": siguiente_id["sensor"],
                    "codigo": codigo,
                    "subtipo": subtipo_sensor(d.get("Descripción", "")),
                    "descripcion": d.get("Descripción", ""),
                    **comun,
                    "fabricante": "",
                    "modelo": "",
                    "numero_serie": "",
                    "rango": d.get("Rango", ""),
                    "unidad": "",
                    "señal_salida": "",
                    "precision": "",
                    "alimentacion_v": "",
                    "fecha_instalacion": "",
                    "ultima_calibracion": "",
                    "frecuencia_calibracion_dias": "",
                    "estado": "Operativo",
                    "observaciones": "",
                })

    salidas = {
        "motores": motores,
        "valvulas": valvulas,
        "sensores": sensores,
    }
    for nombre, lista in salidas.items():
        destino = ROOT / "data" / f"{nombre}.txt"
        destino.write_text(json.dumps(lista, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Motores: {len(motores)}  Valvulas: {len(valvulas)}  Sensores: {len(sensores)}")
    print("Archivos generados en data/motores.txt, data/valvulas.txt, data/sensores.txt")


if __name__ == "__main__":
    main()
