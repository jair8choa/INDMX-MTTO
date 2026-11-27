// Motor generico de CRUD, reutilizado por editor-motores.html, editor-valvulas.html
// y editor-sensores.html. Cada pagina solo define `TIPO_ACTUAL` (clave plural,
// ej. "motores") antes de cargar este script; los campos especificos salen de
// ESQUEMAS (js/esquemas-equipos.js).
(function () {
  const tipo = window.TIPO_ACTUAL;
  const esquema = ESQUEMAS[tipo];

  const cuerpoTabla = document.getElementById("cuerpoTabla");
  const estado = document.getElementById("estado");
  const formOverlay = document.getElementById("formOverlay");
  const form = document.getElementById("formEquipo");
  const formCampos = document.getElementById("formCampos");
  const formTitulo = document.getElementById("formTitulo");

  let lista = [];
  let editandoId = null;

  function setEstado(texto, clase) {
    estado.textContent = texto;
    estado.className = "estado" + (clase ? " " + clase : "");
  }

  function nombreSinExtension(archivo) {
    return (archivo || "").replace(/\.[^/.]+$/, "");
  }

  // Grupos comunes a los 3 tipos (identificacion + ubicacion en el diagrama),
  // seguidos de los grupos propios del esquema (electrico, mecanico, etc.).
  function todosLosGrupos() {
    return [
      {
        titulo: "Identificación",
        campos: [{ clave: "codigo", etiqueta: "Código", tipo: "text", requerido: true }],
      },
      {
        titulo: "Ubicación",
        campos: [
          { clave: "imagen", etiqueta: "Imagen", tipo: "select", opciones: IMAGENES },
          { clave: "x", etiqueta: "Posición X (%)", tipo: "number" },
          { clave: "y", etiqueta: "Posición Y (%)", tipo: "number" },
        ],
      },
      ...esquema.grupos,
    ];
  }

  function crearCampo(campo, valorActual) {
    const wrap = document.createElement("label");

    if (campo.tipo === "checkbox") {
      wrap.className = "campo campo-checkbox";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = campo.clave;
      input.checked = Boolean(valorActual);
      const span = document.createElement("span");
      span.textContent = campo.etiqueta;
      wrap.append(input, span);
      return wrap;
    }

    wrap.className = "campo";
    const span = document.createElement("span");
    span.textContent = campo.etiqueta;
    wrap.appendChild(span);

    let input;
    if (campo.tipo === "select") {
      input = document.createElement("select");
      campo.opciones.forEach(op => {
        const opt = document.createElement("option");
        opt.value = op;
        opt.textContent = op === "" ? "(sin especificar)" : op;
        input.appendChild(opt);
      });
    } else if (campo.tipo === "textarea") {
      input = document.createElement("textarea");
    } else {
      input = document.createElement("input");
      input.type = campo.tipo;
    }
    input.name = campo.clave;
    input.value = valorActual ?? "";
    if (campo.requerido) input.required = true;
    wrap.appendChild(input);
    return wrap;
  }

  function renderFormulario(registro) {
    formCampos.innerHTML = "";
    todosLosGrupos().forEach(grupo => {
      const fieldset = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = grupo.titulo;
      fieldset.appendChild(legend);
      grupo.campos.forEach(campo => {
        const valorPorDefecto = campo.clave === "imagen" ? IMAGENES[0] : "";
        fieldset.appendChild(crearCampo(campo, registro ? registro[campo.clave] : valorPorDefecto));
      });
      formCampos.appendChild(fieldset);
    });
  }

  function abrirFormulario(registro) {
    editandoId = registro ? registro.id : null;
    formTitulo.textContent = registro ? `Editar ${esquema.etiqueta}` : `Nuevo ${esquema.etiqueta}`;
    renderFormulario(registro);
    formOverlay.classList.add("visible");
  }

  function cerrarFormulario() {
    formOverlay.classList.remove("visible");
    editandoId = null;
    form.reset();
  }

  function renderTabla() {
    cuerpoTabla.innerHTML = "";
    if (lista.length === 0) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td colspan="5" class="tabla-vacia">Todavía no hay ${esquema.etiquetaPlural.toLowerCase()} registrados.</td>`;
      cuerpoTabla.appendChild(tr);
      return;
    }
    lista.forEach(registro => {
      const tr = document.createElement("tr");
      const resumen = registro.subtipo || registro.descripcion || "";
      const tdCodigo = document.createElement("td");
      tdCodigo.textContent = registro.codigo || "";
      const tdResumen = document.createElement("td");
      tdResumen.textContent = resumen;
      const tdImagen = document.createElement("td");
      tdImagen.textContent = nombreSinExtension(registro.imagen);
      const tdEstado = document.createElement("td");
      tdEstado.textContent = registro.estado || "";
      const tdAcciones = document.createElement("td");
      const btnEditar = document.createElement("button");
      btnEditar.textContent = "Editar";
      btnEditar.addEventListener("click", () => abrirFormulario(registro));
      const btnEliminar = document.createElement("button");
      btnEliminar.className = "eliminar";
      btnEliminar.textContent = "Eliminar";
      btnEliminar.addEventListener("click", () => eliminar(registro));
      tdAcciones.append(btnEditar, btnEliminar);
      tr.append(tdCodigo, tdResumen, tdImagen, tdEstado, tdAcciones);
      cuerpoTabla.appendChild(tr);
    });
  }

  function cargarLista() {
    // Via /api (no el archivo .txt directo) para que la API filtre los
    // registros dados de baja logicamente.
    return fetch(`/api/${tipo}`)
      .then(res => res.json())
      .then(data => { lista = data; renderTabla(); })
      .catch(err => setEstado("No se pudo cargar la lista: " + err, "error"));
  }

  function eliminar(registro) {
    if (!confirm(`¿Eliminar ${registro.codigo}?`)) return;
    fetch(`/api/${tipo}/${registro.id}`, { method: "DELETE" })
      .then(res => res.json().then(data => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ok) {
          setEstado("Eliminado correctamente.", "ok");
          cargarLista();
        } else {
          setEstado("Error al eliminar: " + (data.error || "desconocido"), "error");
        }
      })
      .catch(err => setEstado("No se pudo conectar con el servidor: " + err, "error"));
  }

  document.getElementById("btnNuevo").addEventListener("click", () => abrirFormulario(null));
  document.getElementById("btnCancelar").addEventListener("click", cerrarFormulario);
  formOverlay.addEventListener("click", (e) => {
    if (e.target === formOverlay) cerrarFormulario();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const datos = {};
    new FormData(form).forEach((valor, clave) => { datos[clave] = valor; });
    datos.x = Number(datos.x);
    datos.y = Number(datos.y);

    // Un checkbox destildado no aparece en FormData (a diferencia de uno
    // marcado, que llega como "on"), asi que se leen aparte para poder
    // guardar tambien el valor "false" en vez de dejar el campo afuera.
    todosLosGrupos().forEach(grupo => {
      grupo.campos.forEach(campo => {
        if (campo.tipo === "checkbox") {
          datos[campo.clave] = form.elements[campo.clave].checked;
        }
      });
    });

    const url = editandoId ? `/api/${tipo}/${editandoId}` : `/api/${tipo}`;
    const method = editandoId ? "PUT" : "POST";

    setEstado("Guardando...");
    fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datos),
    })
      .then(res => res.json().then(data => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ok) {
          setEstado("Guardado correctamente.", "ok");
          cerrarFormulario();
          cargarLista();
        } else {
          setEstado("Error al guardar: " + (data.error || "desconocido"), "error");
        }
      })
      .catch(err => setEstado("No se pudo conectar con el servidor: " + err, "error"));
  });

  requerirSesion(["admin"]).then(usuario => {
    if (!usuario) return; // requerirSesion ya redirigio
    pintarBarraUsuario(usuario);
    cargarLista();
  });
})();
