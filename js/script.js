const imagenes = [
  "ALTA PRESION.jpg",
  "CUARTOMAQUINAS.jpg",
  "EVAPORADOR.jpg",
  "PRECAMARA.jpg",
  "SECADOR.jpg"
];

// Datos de equipos por imagen, cargados desde equipos.json.
// x/y son porcentajes (0-100) sobre la imagen. tipo: "motor" | "valvula" | "sensor"
let equipos = {};

// Que tipos se muestran en el diagrama actual (checkboxes de la barra de filtros).
const filtroTipos = { motor: true, valvula: true, sensor: true };
let archivoActual = null;
let usuarioActual = null;

const menu = document.getElementById("menu");
const imagenGrande = document.getElementById("imagenGrande");
const viewerWrap = document.getElementById("viewerWrap");
const panelOverlay = document.getElementById("panelOverlay");
const panel = document.getElementById("panel");
const panelTag = document.getElementById("panelTag");
const panelNombre = document.getElementById("panelNombre");
const panelDatosIzq = document.getElementById("panelDatosIzq");
const panelDatosDer = document.getElementById("panelDatosDer");
const panelSemaforo = document.getElementById("panelSemaforo");

// Grupos del esquema que van en la columna derecha del panel (el resto cae
// en la izquierda: general, mecanico, mantenimiento, etc.).
const GRUPOS_COLUMNA_DERECHA = ["Eléctrico"];
const vistaViewer = document.getElementById("vistaViewer");
const vistaHome = document.getElementById("vistaHome");
const homeContenido = document.getElementById("homeContenido");
const btnHome = document.getElementById("btnHome");

function nombreSinExtension(archivo) {
  return archivo.replace(/\.[^/.]+$/, "");
}

function limpiarMarcadores() {
  viewerWrap.querySelectorAll(".marcador").forEach(m => m.remove());
}

function pintarMarcadores(archivo) {
  limpiarMarcadores();
  const lista = (equipos[archivo] || []).filter(equipo => filtroTipos[equipo.tipo]);
  lista.forEach(equipo => {
    const marcador = document.createElement("button");
    marcador.className = `marcador ${equipo.semaforo || "sin-definir"}`;
    marcador.style.left = equipo.x + "%";
    marcador.style.top = equipo.y + "%";

    const etiqueta = document.createElement("span");
    etiqueta.className = "etiqueta";
    etiqueta.textContent = equipo.datos["Código"];
    marcador.appendChild(etiqueta);

    marcador.addEventListener("click", (e) => {
      e.stopPropagation();
      abrirPanel(equipo);
    });
    viewerWrap.appendChild(marcador);
  });
}

function renderGrupoEnPanel(contenedor, grupo) {
  const tituloGrupo = document.createElement("h4");
  tituloGrupo.className = "panel-grupo-titulo";
  tituloGrupo.textContent = grupo.titulo;
  contenedor.appendChild(tituloGrupo);

  const dl = document.createElement("dl");
  grupo.campos.forEach(({ etiqueta, valor, nivel, nivelTexto }) => {
    const dt = document.createElement("dt");
    dt.textContent = etiqueta;
    const dd = document.createElement("dd");
    if (nivel) {
      dd.className = `valor-stock valor-stock-${nivel}`;
      dd.textContent = `${valor} — ${nivelTexto}`;
    } else {
      dd.textContent = valor;
    }
    dl.appendChild(dt);
    dl.appendChild(dd);
  });
  contenedor.appendChild(dl);
}

const ETIQUETA_COLOR = { verde: "Operativo normal", amarillo: "Atención", rojo: "Crítico" };

function renderSemaforo(equipo) {
  panelSemaforo.innerHTML = "";
  const color = equipo.semaforo;
  const puedeCambiar = usuarioActual && (usuarioActual.rol === "admin" || usuarioActual.rol === "operador");

  const filaEstado = document.createElement("div");
  filaEstado.className = "semaforo-estado";
  const punto = document.createElement("span");
  punto.className = `semaforo-punto ${color || "sin-definir"}`;
  const texto = document.createElement("span");
  texto.textContent = color ? ETIQUETA_COLOR[color] : "Sin definir";
  filaEstado.append(punto, texto);

  if (puedeCambiar) {
    const botones = document.createElement("div");
    botones.className = "semaforo-botones";
    ["verde", "amarillo", "rojo"].forEach(c => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `semaforo-boton ${c}` + (c === color ? " activo" : "");
      btn.title = ETIQUETA_COLOR[c];
      btn.addEventListener("click", () => cambiarSemaforo(equipo, c));
      botones.appendChild(btn);
    });
    filaEstado.appendChild(botones);
  }
  panelSemaforo.appendChild(filaEstado);

  const info = document.createElement("div");
  info.className = "semaforo-info";
  panelSemaforo.appendChild(info);

  fetch(`/api/${equipo.tipoPlural}/${equipo.id}/semaforo/historial`)
    .then(res => (res.ok ? res.json() : []))
    .then(historial => {
      if (historial.length > 0) {
        const ultimo = historial[0];
        const fecha = (ultimo.fecha || "").slice(0, 16).replace("T", " ");
        info.textContent = `Último cambio: ${ultimo.nombre || ultimo.usuario} · ${fecha}`;
      }
    })
    .catch(() => {});
}

function cambiarSemaforo(equipo, color) {
  fetch(`/api/${equipo.tipoPlural}/${equipo.id}/semaforo`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ color }),
  })
    .then(res => res.json().then(data => ({ ok: res.ok, data })))
    .then(({ ok, data }) => {
      if (ok) {
        equipo.semaforo = color;
        renderSemaforo(equipo);
        if (archivoActual) pintarMarcadores(archivoActual);
      } else {
        alert("No se pudo cambiar el semáforo: " + (data.error || "error desconocido"));
      }
    })
    .catch(err => alert("No se pudo conectar con el servidor: " + err));
}

function abrirPanel(equipo) {
  panelTag.textContent = equipo.tipo.toUpperCase();
  panelTag.className = `tag ${equipo.tipo}`;
  panelNombre.textContent = equipo.datos["Código"];
  renderSemaforo(equipo);
  panelDatosIzq.innerHTML = "";
  panelDatosDer.innerHTML = "";

  let hayColumnaDerecha = false;
  equipo.grupos.forEach(grupo => {
    if (GRUPOS_COLUMNA_DERECHA.includes(grupo.titulo)) {
      renderGrupoEnPanel(panelDatosDer, grupo);
      hayColumnaDerecha = true;
    } else {
      renderGrupoEnPanel(panelDatosIzq, grupo);
    }
  });

  // Válvulas y sensores no tienen grupo "Eléctrico": la columna derecha se
  // esconde y el panel se queda angosto, como antes.
  panelDatosDer.classList.toggle("oculta", !hayColumnaDerecha);
  panel.classList.toggle("panel-dos-columnas", hayColumnaDerecha);

  panelOverlay.classList.add("visible");
}

function cerrarPanel() {
  panelOverlay.classList.remove("visible");
}

document.getElementById("panelCerrar").addEventListener("click", cerrarPanel);
panelOverlay.addEventListener("click", (e) => {
  if (e.target === panelOverlay) cerrarPanel();
});

function mostrarImagen(archivo, boton) {
  archivoActual = archivo;
  vistaHome.classList.add("oculta");
  vistaViewer.classList.remove("oculta");
  imagenGrande.src = "imagenes/" + archivo;
  imagenGrande.alt = nombreSinExtension(archivo);
  document.querySelectorAll("nav button").forEach(b => b.classList.remove("active"));
  boton.classList.add("active");
  pintarMarcadores(archivo);
}

document.querySelectorAll('#filtroTipos input[type="checkbox"]').forEach(chk => {
  chk.addEventListener("change", () => {
    filtroTipos[chk.dataset.tipo] = chk.checked;
    if (archivoActual) pintarMarcadores(archivoActual);
  });
});

function mostrarHome() {
  vistaViewer.classList.add("oculta");
  vistaHome.classList.remove("oculta");
  document.querySelectorAll("nav button").forEach(b => b.classList.remove("active"));
  btnHome.classList.add("active");
  renderizarHome();
}

function renderizarHome() {
  homeContenido.innerHTML = "";

  const grupos = { motor: [], valvula: [], sensor: [] };
  const etiquetasTipo = { motor: "Motores", valvula: "Válvulas", sensor: "Sensores" };

  Object.entries(equipos).forEach(([imagen, lista]) => {
    lista.forEach(equipo => {
      if (grupos[equipo.tipo]) {
        grupos[equipo.tipo].push({ ...equipo, imagen });
      }
    });
  });

  Object.entries(grupos).forEach(([tipo, lista]) => {
    const seccion = document.createElement("div");
    seccion.className = `home-seccion home-seccion-${tipo}`;

    const esAdmin = usuarioActual && usuarioActual.rol === "admin";
    const encabezado = document.createElement("div");
    encabezado.className = "home-encabezado";
    encabezado.innerHTML = `
      <span class="home-tipo-badge ${tipo}">${etiquetasTipo[tipo]}</span>
      <span class="home-conteo-wrap">
        <span class="home-conteo">${lista.length}</span>
        ${esAdmin ? `<a class="home-editar" href="editor-${TIPO_A_PLURAL[tipo]}.html">Editar</a>` : ""}
      </span>
    `;
    seccion.appendChild(encabezado);

    if (lista.length === 0) {
      const vacio = document.createElement("p");
      vacio.className = "home-vacio";
      vacio.textContent = "Sin equipos registrados.";
      seccion.appendChild(vacio);
    } else {
      lista.sort((a, b) => a.datos["Código"].localeCompare(b.datos["Código"]));
      lista.forEach(equipo => {
        const fila = document.createElement("button");
        fila.className = "home-fila";
        fila.innerHTML = `
          <span class="home-codigo">${equipo.datos["Código"]}</span>
          <span class="home-subtipo">${equipo.datos["Subtipo"] || equipo.datos["Descripción"] || ""}</span>
          <span class="home-imagen">${nombreSinExtension(equipo.imagen)}</span>
        `;
        fila.addEventListener("click", () => abrirPanel(equipo));
        seccion.appendChild(fila);
      });
    }

    homeContenido.appendChild(seccion);
  });
}

btnHome.addEventListener("click", mostrarHome);

function pintarNavExtra(usuario) {
  const nav = document.getElementById("navExtra");
  if (usuario.rol === "admin") {
    const linkUsuarios = document.createElement("a");
    linkUsuarios.className = "boton-link";
    linkUsuarios.href = "usuarios.html";
    linkUsuarios.textContent = "Usuarios";
    nav.appendChild(linkUsuarios);
  }
}

async function iniciar() {
  const usuario = await requerirSesion();
  if (!usuario) return; // requerirSesion ya redirigio a login.html

  usuarioActual = usuario;
  pintarBarraUsuario(usuario);
  pintarNavExtra(usuario);

  try {
    const [motores, valvulas, sensores] = await Promise.all([
      fetch("/api/motores").then(r => r.json()).catch(() => []),
      fetch("/api/valvulas").then(r => r.json()).catch(() => []),
      fetch("/api/sensores").then(r => r.json()).catch(() => []),
    ]);
    const registros = [
      ...motores.map(r => ({ ...r, _tipo: "motor" })),
      ...valvulas.map(r => ({ ...r, _tipo: "valvula" })),
      ...sensores.map(r => ({ ...r, _tipo: "sensor" })),
    ];
    equipos = {};
    imagenes.forEach(img => { equipos[img] = []; });
    registros.forEach(r => {
      if (!equipos[r.imagen]) equipos[r.imagen] = [];
      equipos[r.imagen].push({
        id: r.id,
        x: r.x,
        y: r.y,
        tipo: r._tipo,
        tipoPlural: TIPO_A_PLURAL[r._tipo],
        semaforo: r.semaforo,
        datos: datosParaMostrar(r._tipo, r),
        grupos: datosAgrupados(r._tipo, r),
      });
    });
  } catch (err) {
    console.error("No se pudo cargar los datos de equipos:", err);
  } finally {
    imagenes.forEach((archivo, index) => {
      const boton = document.createElement("button");
      boton.textContent = nombreSinExtension(archivo);
      boton.addEventListener("click", () => mostrarImagen(archivo, boton));
      menu.appendChild(boton);
      if (index === 0) mostrarImagen(archivo, boton);
    });
  }
}

iniciar();
