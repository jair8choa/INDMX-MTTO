// Alta de usuarios y activar/desactivar cuentas. No hay edicion de
// contraseña ni de rol desde aqui todavia (solo alta + activo/inactivo) para
// mantener esto simple por ahora.
(function () {
  const cuerpoTabla = document.getElementById("cuerpoTabla");
  const estado = document.getElementById("estado");
  const formOverlay = document.getElementById("formOverlay");
  const form = document.getElementById("formUsuario");

  const ETIQUETA_ROL = { admin: "Admin", operador: "Operador", consulta: "Consulta" };

  let usuarios = [];

  function setEstado(texto, clase) {
    estado.textContent = texto;
    estado.className = "estado" + (clase ? " " + clase : "");
  }

  function renderTabla() {
    cuerpoTabla.innerHTML = "";
    usuarios.forEach(u => {
      const tr = document.createElement("tr");
      const tdUsuario = document.createElement("td");
      tdUsuario.textContent = u.usuario;
      const tdNombre = document.createElement("td");
      tdNombre.textContent = u.nombre || "";
      const tdRol = document.createElement("td");
      tdRol.textContent = ETIQUETA_ROL[u.rol] || u.rol;
      const tdEstado = document.createElement("td");
      tdEstado.textContent = u.activo ? "Activo" : "Inactivo";

      const tdAcciones = document.createElement("td");
      const btnToggle = document.createElement("button");
      btnToggle.textContent = u.activo ? "Desactivar" : "Activar";
      if (u.usuario === "admin") {
        btnToggle.disabled = true;
        btnToggle.title = "No se puede desactivar al admin principal";
      } else {
        btnToggle.addEventListener("click", () => alternarActivo(u));
      }
      tdAcciones.appendChild(btnToggle);

      tr.append(tdUsuario, tdNombre, tdRol, tdEstado, tdAcciones);
      cuerpoTabla.appendChild(tr);
    });
  }

  function cargarUsuarios() {
    return fetch("/api/usuarios")
      .then(res => res.json())
      .then(data => { usuarios = data; renderTabla(); })
      .catch(err => setEstado("No se pudo cargar la lista: " + err, "error"));
  }

  function alternarActivo(usuario) {
    fetch(`/api/usuarios/${usuario.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activo: usuario.activo ? 0 : 1 }),
    })
      .then(res => res.json().then(data => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ok) {
          setEstado("Actualizado correctamente.", "ok");
          cargarUsuarios();
        } else {
          setEstado("Error: " + (data.error || "desconocido"), "error");
        }
      })
      .catch(err => setEstado("No se pudo conectar con el servidor: " + err, "error"));
  }

  document.getElementById("btnNuevo").addEventListener("click", () => {
    form.reset();
    formOverlay.classList.add("visible");
  });
  document.getElementById("btnCancelar").addEventListener("click", () => {
    formOverlay.classList.remove("visible");
  });
  formOverlay.addEventListener("click", (e) => {
    if (e.target === formOverlay) formOverlay.classList.remove("visible");
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const datos = {};
    new FormData(form).forEach((valor, clave) => { datos[clave] = valor; });

    setEstado("Creando...");
    fetch("/api/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datos),
    })
      .then(res => res.json().then(data => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ok) {
          setEstado("Usuario creado correctamente.", "ok");
          formOverlay.classList.remove("visible");
          form.reset();
          cargarUsuarios();
        } else {
          setEstado("Error al crear: " + (data.error || "desconocido"), "error");
        }
      })
      .catch(err => setEstado("No se pudo conectar con el servidor: " + err, "error"));
  });

  requerirSesion(["admin"]).then(usuario => {
    if (!usuario) return;
    pintarBarraUsuario(usuario);
    cargarUsuarios();
  });
})();
