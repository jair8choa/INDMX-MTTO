const imagenes = [
  "ALTA PRESION.jpg",
  "CUARTOMAQUINAS.jpg",
  "EVAPORADOR.jpg",
  "PRECAMARA.jpg",
  "SECADOR.jpg"
];

const cuerpoTabla = document.getElementById("cuerpoTabla");
const estado = document.getElementById("estado");


// Lista plana en memoria: cada fila trae su imagen de origen.
let filas = [];

function setEstado(texto, clase) {
  estado.textContent = texto;
  estado.className = "estado" + (clase ? " " + clase : "");
}

// Campos fijos de "datos": cada equipo siempre trae estas mismas claves.
// El llenado es directo (sin combinar ni etiquetar valores de otras claves).
const CAMPOS_DATOS = ["Código", "Tipo", "Potencia", "Velocidad", "Rango", "Descripción"];

function migrarDatos(datos = {}) {
  const resultado = {};
  CAMPOS_DATOS.forEach(campo => { resultado[campo] = datos[campo] || ""; });
  return resultado;
}

function aplanarEquipos(equipos) {
  const lista = [];
  Object.entries(equipos).forEach(([imagen, items]) => {
    items.forEach(item => lista.push({ imagen, ...item, datos: migrarDatos(item.datos) }));
  });
  return lista;
}

function agruparEquipos(lista) {
  const equipos = {};
  imagenes.forEach(img => { equipos[img] = []; });
  lista.forEach(({ imagen, ...item }) => {
    if (!equipos[imagen]) equipos[imagen] = [];
    equipos[imagen].push(item);
  });
  return equipos;
}

function crearFila(fila, indice) {
  const tr = document.createElement("tr");

  const tdImagen = document.createElement("td");
  const selectImagen = document.createElement("select");
  imagenes.forEach(img => {
    const opt = document.createElement("option");
    opt.value = img;
    opt.textContent = img;
    if (img === fila.imagen) opt.selected = true;
    selectImagen.appendChild(opt);
  });
  selectImagen.addEventListener("change", () => { fila.imagen = selectImagen.value; });
  tdImagen.appendChild(selectImagen);

  const tdTipo = document.createElement("td");
  const selectTipo = document.createElement("select");
  ["motor", "valvula", "sensor"].forEach(tipo => {
    const opt = document.createElement("option");
    opt.value = tipo;
    opt.textContent = tipo;
    if (tipo === fila.tipo) opt.selected = true;
    selectTipo.appendChild(opt);
  });
  selectTipo.addEventListener("change", () => { fila.tipo = selectTipo.value; });
  tdTipo.appendChild(selectTipo);

  const tdX = document.createElement("td");
  const inputX = document.createElement("input");
  inputX.type = "number";
  inputX.value = fila.x;
  inputX.addEventListener("input", () => { fila.x = Number(inputX.value); });
  tdX.appendChild(inputX);

  const tdY = document.createElement("td");
  const inputY = document.createElement("input");
  inputY.type = "number";
  inputY.value = fila.y;
  inputY.addEventListener("input", () => { fila.y = Number(inputY.value); });
  tdY.appendChild(inputY);

  if (!fila.datos) fila.datos = migrarDatos();

  const celdasDatos = CAMPOS_DATOS.map(campo => {
    const td = document.createElement("td");
    const input = document.createElement(campo === "Descripción" ? "textarea" : "input");
    if (campo !== "Descripción") input.type = "text";
    input.value = fila.datos[campo] || "";
    input.addEventListener("input", () => { fila.datos[campo] = input.value; });
    td.appendChild(input);
    return td;
  });

  const tdAcciones = document.createElement("td");
  const btnEliminar = document.createElement("button");
  btnEliminar.className = "eliminar";
  btnEliminar.textContent = "Eliminar";
  btnEliminar.addEventListener("click", () => {
    filas.splice(indice, 1);
    renderTabla();
  });
  tdAcciones.appendChild(btnEliminar);

  tr.append(tdImagen, tdTipo, tdX, tdY, ...celdasDatos, tdAcciones);
  return tr;
}

function renderTabla() {
  cuerpoTabla.innerHTML = "";
  filas.forEach((fila, indice) => {
    cuerpoTabla.appendChild(crearFila(fila, indice));
  });
}

document.getElementById("btnAgregar").addEventListener("click", () => {
  filas.push({
    imagen: imagenes[0],
    tipo: "motor",
    x: 50,
    y: 50,
    datos: migrarDatos()
  });
  renderTabla();
  setEstado("");
});

document.getElementById("btnGuardar").addEventListener("click", () => {
  const equipos = agruparEquipos(filas);
  setEstado("Guardando...");

  fetch("guardar-equipos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(equipos, null, 2)
  })
    .then(res => res.json())
    .then(data => {
      if (data.ok) {
        setEstado("Cambios guardados correctamente.", "ok");
      } else {
        setEstado("Error al guardar: " + (data.error || "desconocido"), "error");
      }
    })
    .catch(err => {
      setEstado("No se pudo conectar con el servidor: " + err, "error");
    });
});

fetch("data/equipos.json")
  .then(res => res.json())
  .then(data => {
    filas = aplanarEquipos(data);
    renderTabla();
  })
  .catch(err => {
    setEstado("No se pudo cargar equipos.json: " + err, "error");
  });
