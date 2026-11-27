// Catalogo de imagenes de planta disponibles (compartido por el visor y los editores).
const IMAGENES = [
  "ALTA PRESION.jpg",
  "CUARTOMAQUINAS.jpg",
  "EVAPORADOR.jpg",
  "PRECAMARA.jpg",
  "SECADOR.jpg"
];

// Mapa entre el "tipo" singular usado en el visor (clases CSS .motor/.valvula/.sensor)
// y el nombre plural del recurso/archivo (data/<plural>.txt, /api/<plural>).
const TIPO_A_PLURAL = { motor: "motores", valvula: "valvulas", sensor: "sensores" };

// Definicion de campos especificos por tipo de activo, pensada para un
// departamento de mantenimiento (datos electricos/mecanicos/de calibracion,
// no solo el dato generico que se manejaba antes).
const ESQUEMAS = {
  motores: {
    etiqueta: "motor",
    etiquetaPlural: "Motores",
    grupos: [
      {
        titulo: "Generales",
        campos: [
          { clave: "descripcion", etiqueta: "Descripción", tipo: "text" },
          { clave: "fabricante", etiqueta: "Fabricante", tipo: "text" },
          { clave: "modelo", etiqueta: "Modelo", tipo: "text" },
          { clave: "numero_serie", etiqueta: "Número de serie", tipo: "text" },
        ],
      },
      {
        titulo: "Eléctrico",
        campos: [
          { clave: "potencia_hp", etiqueta: "Potencia (HP)", tipo: "text" },
          { clave: "voltaje_v", etiqueta: "Voltaje (V)", tipo: "text" },
          { clave: "corriente_nominal_a", etiqueta: "Corriente nominal (A)", tipo: "text" },
          { clave: "frecuencia_hz", etiqueta: "Frecuencia (Hz)", tipo: "text" },
          { clave: "factor_potencia", etiqueta: "Factor de potencia", tipo: "text" },
          { clave: "tipo_conexion", etiqueta: "Tipo de conexión", tipo: "select", opciones: ["", "Delta", "Estrella", "Delta-Estrella"] },
          { clave: "clase_aislamiento", etiqueta: "Clase de aislamiento", tipo: "text" },
          { clave: "tiene_variador", etiqueta: "Tiene variador", tipo: "checkbox" },
          { clave: "clave_variador", etiqueta: "Clave de variador", tipo: "text" },
          { clave: "variador_marca", etiqueta: "Marca del variador", tipo: "text" },
          { clave: "variador_modelo", etiqueta: "Modelo del variador", tipo: "text" },
          { clave: "variador_refacciones_stock", etiqueta: "Repuestos del variador (stock)", tipo: "number", esStock: true },
        ],
      },
      {
        titulo: "Mecánico",
        campos: [
          { clave: "velocidad_rpm", etiqueta: "Velocidad (RPM)", tipo: "text" },
          { clave: "tipo_rodamiento_delantero", etiqueta: "Rodamiento delantero", tipo: "text" },
          { clave: "tipo_rodamiento_trasero", etiqueta: "Rodamiento trasero", tipo: "text" },
          { clave: "tipo_sello", etiqueta: "Tipo de sello", tipo: "text" },
          { clave: "tipo_transmision", etiqueta: "Transmisión", tipo: "select", opciones: ["", "Acople directo", "Banda", "Engranaje", "Otro"] },
          { clave: "lubricacion", etiqueta: "Lubricación", tipo: "text" },
          { clave: "peso_kg", etiqueta: "Peso (kg)", tipo: "text" },
        ],
      },
      {
        titulo: "Mantenimiento",
        campos: [
          { clave: "fecha_instalacion", etiqueta: "Fecha de instalación", tipo: "date" },
          { clave: "ultimo_mantenimiento", etiqueta: "Último mantenimiento", tipo: "date" },
          { clave: "frecuencia_mantenimiento_dias", etiqueta: "Frecuencia de mantenimiento (días)", tipo: "number" },
          { clave: "horometro_horas", etiqueta: "Horómetro (h)", tipo: "number" },
          { clave: "estado", etiqueta: "Estado", tipo: "select", opciones: ["Operativo", "En mantenimiento", "Fuera de servicio"] },
          { clave: "refacciones_almacen", etiqueta: "Repuestos almacén", tipo: "number", esStock: true },
          { clave: "refacciones_taller", etiqueta: "Repuestos taller", tipo: "number", esStock: true },
          { clave: "observaciones", etiqueta: "Observaciones", tipo: "textarea" },
        ],
      },
    ],
  },

  valvulas: {
    etiqueta: "válvula",
    etiquetaPlural: "Válvulas",
    grupos: [
      {
        titulo: "Generales",
        campos: [
          { clave: "subtipo", etiqueta: "Subtipo", tipo: "select", opciones: ["", "Válvula automática", "Válvula de control de flujo", "Válvula de control de presión", "Válvula de alta presión", "Válvula desviadora", "Electroválvula"] },
          { clave: "descripcion", etiqueta: "Descripción", tipo: "text" },
          { clave: "fabricante", etiqueta: "Fabricante", tipo: "text" },
          { clave: "modelo", etiqueta: "Modelo", tipo: "text" },
          { clave: "numero_serie", etiqueta: "Número de serie", tipo: "text" },
        ],
      },
      {
        titulo: "Técnico",
        campos: [
          { clave: "diametro", etiqueta: "Diámetro", tipo: "text" },
          { clave: "material_cuerpo", etiqueta: "Material del cuerpo", tipo: "text" },
          { clave: "tipo_actuador", etiqueta: "Tipo de actuador", tipo: "select", opciones: ["", "Neumático", "Eléctrico", "Manual", "Solenoide"] },
          { clave: "señal_control", etiqueta: "Señal de control", tipo: "select", opciones: ["", "4-20mA", "0-10V", "Digital/Discreta", "Manual", "N/A"] },
          { clave: "presion_trabajo", etiqueta: "Presión de trabajo", tipo: "text" },
          { clave: "temperatura_trabajo", etiqueta: "Temperatura de trabajo", tipo: "text" },
          { clave: "fluido", etiqueta: "Fluido que maneja", tipo: "text" },
        ],
      },
      {
        titulo: "Mantenimiento",
        campos: [
          { clave: "fecha_instalacion", etiqueta: "Fecha de instalación", tipo: "date" },
          { clave: "ultimo_mantenimiento", etiqueta: "Último mantenimiento", tipo: "date" },
          { clave: "frecuencia_mantenimiento_dias", etiqueta: "Frecuencia de mantenimiento (días)", tipo: "number" },
          { clave: "estado", etiqueta: "Estado", tipo: "select", opciones: ["Operativo", "En mantenimiento", "Fuera de servicio"] },
          { clave: "refacciones_almacen", etiqueta: "Repuestos almacén", tipo: "number", esStock: true },
          { clave: "refacciones_taller", etiqueta: "Repuestos taller", tipo: "number", esStock: true },
          { clave: "observaciones", etiqueta: "Observaciones", tipo: "textarea" },
        ],
      },
    ],
  },

  sensores: {
    etiqueta: "sensor",
    etiquetaPlural: "Sensores",
    grupos: [
      {
        titulo: "Generales",
        campos: [
          { clave: "subtipo", etiqueta: "Subtipo", tipo: "select", opciones: ["", "Transmisor de presión", "Transmisor de temperatura", "Transmisor de flujo", "Transmisor de presión diferencial", "Sensor de nivel alto", "Sensor de nivel medio", "Sensor de nivel bajo", "Indicador de posición"] },
          { clave: "descripcion", etiqueta: "Descripción", tipo: "text" },
          { clave: "fabricante", etiqueta: "Fabricante", tipo: "text" },
          { clave: "modelo", etiqueta: "Modelo", tipo: "text" },
          { clave: "numero_serie", etiqueta: "Número de serie", tipo: "text" },
        ],
      },
      {
        titulo: "Técnico",
        campos: [
          { clave: "rango", etiqueta: "Rango", tipo: "text" },
          { clave: "unidad", etiqueta: "Unidad", tipo: "text" },
          { clave: "señal_salida", etiqueta: "Señal de salida", tipo: "select", opciones: ["", "4-20mA", "0-10V", "Digital", "HART", "Profibus", "RTD", "Otro"] },
          { clave: "precision", etiqueta: "Precisión", tipo: "text" },
          { clave: "alimentacion_v", etiqueta: "Alimentación (V)", tipo: "text" },
        ],
      },
      {
        titulo: "Mantenimiento",
        campos: [
          { clave: "fecha_instalacion", etiqueta: "Fecha de instalación", tipo: "date" },
          { clave: "ultima_calibracion", etiqueta: "Última calibración", tipo: "date" },
          { clave: "frecuencia_calibracion_dias", etiqueta: "Frecuencia de calibración (días)", tipo: "number" },
          { clave: "estado", etiqueta: "Estado", tipo: "select", opciones: ["Operativo", "Requiere calibración", "Fuera de servicio"] },
          { clave: "refacciones_almacen", etiqueta: "Repuestos almacén", tipo: "number", esStock: true },
          { clave: "refacciones_taller", etiqueta: "Repuestos taller", tipo: "number", esStock: true },
          { clave: "observaciones", etiqueta: "Observaciones", tipo: "textarea" },
        ],
      },
    ],
  },
};

// De donde sale la fecha "proxima" de cada tipo: ultima fecha conocida +
// frecuencia en dias. Sensores se calibran (no tienen "ultimo_mantenimiento"),
// motores/valvulas se les da mantenimiento; el resto es igual.
const CALCULO_PROXIMO = {
  motores: { fechaClave: "ultimo_mantenimiento", diasClave: "frecuencia_mantenimiento_dias", etiqueta: "Próximo mantenimiento" },
  valvulas: { fechaClave: "ultimo_mantenimiento", diasClave: "frecuencia_mantenimiento_dias", etiqueta: "Próximo mantenimiento" },
  sensores: { fechaClave: "ultima_calibracion", diasClave: "frecuencia_calibracion_dias", etiqueta: "Próxima calibración" },
};

// Suma "dias" a una fecha "YYYY-MM-DD" (la que entrega <input type="date">).
// Devuelve null si falta la fecha, falta la frecuencia, o la fecha no es valida.
function sumarDias(fechaISO, dias) {
  if (!fechaISO || !dias) return null;
  const fecha = new Date(fechaISO + "T00:00:00");
  if (isNaN(fecha.getTime())) return null;
  fecha.setDate(fecha.getDate() + Number(dias));
  return fecha.toISOString().slice(0, 10);
}

// Calcula la proxima fecha (mantenimiento o calibracion, segun el tipo) de un
// registro. Devuelve null si no hay suficiente informacion para calcularla.
function proximaFecha(tipoPlural, registro) {
  const cfg = CALCULO_PROXIMO[tipoPlural];
  if (!cfg) return null;
  const fecha = sumarDias(registro[cfg.fechaClave], registro[cfg.diasClave]);
  return fecha ? { etiqueta: cfg.etiqueta, valor: fecha } : null;
}

// Semaforo de stock: 0 = rojo (sin stock), 1-2 = amarillo (stock bajo),
// 3 o mas = verde (stock ok).
function nivelStock(valor) {
  const n = Number(valor);
  if (n === 0) return { nivel: "rojo", nivelTexto: "Sin stock" };
  if (n <= 2) return { nivel: "amarillo", nivelTexto: "Stock bajo" };
  return { nivel: "verde", nivelTexto: "Stock OK" };
}

// Resuelve el valor de un campo para mostrar (no para editar): los checkbox
// son booleanos que siempre tienen un valor definido (Si/No), a diferencia
// de un texto vacio que se considera "sin dato" y se omite. Los campos de
// stock (esStock) llevan ademas el semaforo de nivelStock.
function valorMostrable(campo, registro) {
  const valor = registro[campo.clave];
  if (campo.tipo === "checkbox") {
    return { presente: true, texto: valor ? "Sí" : "No" };
  }
  const vacio = valor === undefined || valor === null || valor === "";
  if (campo.esStock && !vacio) {
    return { presente: true, texto: valor, ...nivelStock(valor) };
  }
  return { presente: !vacio, texto: valor };
}

// Convierte un registro crudo (tal como esta en data/<tipo>.txt) en un objeto
// ordenado {Etiqueta: valor} listo para mostrar en el panel del visor,
// omitiendo campos vacios. Usado por js/script.js.
function datosParaMostrar(tipoSingular, registro) {
  const esquema = ESQUEMAS[TIPO_A_PLURAL[tipoSingular]];
  const resultado = { "Código": registro.codigo || "" };
  esquema.grupos.forEach(grupo => {
    grupo.campos.forEach(campo => {
      const { presente, texto } = valorMostrable(campo, registro);
      if (presente) resultado[campo.etiqueta] = texto;
    });
  });
  return resultado;
}

// Igual que datosParaMostrar, pero conserva las secciones del esquema
// (Generales, Eléctrico, Mecánico, Mantenimiento, ...) para que el panel del
// visor pueda mostrar la info agrupada por tipo de equipo en vez de una lista
// plana. Los grupos sin ningun campo con valor se omiten.
function datosAgrupados(tipoSingular, registro) {
  const tipoPlural = TIPO_A_PLURAL[tipoSingular];
  const esquema = ESQUEMAS[tipoPlural];
  const grupos = [];
  esquema.grupos.forEach(grupo => {
    const campos = grupo.campos
      .map(campo => ({ etiqueta: campo.etiqueta, ...valorMostrable(campo, registro) }))
      .filter(({ presente }) => presente)
      .map(({ etiqueta, texto, nivel, nivelTexto }) => ({ etiqueta, valor: texto, nivel, nivelTexto }));

    if (grupo.titulo === "Mantenimiento") {
      const calculada = proximaFecha(tipoPlural, registro);
      if (calculada) campos.push(calculada);
    }

    if (campos.length > 0) {
      grupos.push({ titulo: grupo.titulo, campos });
    }
  });
  return grupos;
}
