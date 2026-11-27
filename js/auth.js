// Helpers de sesion compartidos por todas las paginas (menos login.html).
// No es un framework: solo pide /api/me, y si no hay sesion (o el rol no
// alcanza) manda a login.html o de vuelta al visor.

const ETIQUETAS_ROL = { admin: "Administrador", operador: "Operador", consulta: "Consulta" };

// Llama a esto al cargar cualquier pagina protegida. rolesPermitidos=null
// significa "cualquiera con sesion"; si se da una lista y el rol no esta
// adentro, se manda al usuario de vuelta al visor (no tiene por que ver esa
// pagina, aunque si tenga sesion valida en otra parte del sistema).
async function requerirSesion(rolesPermitidos = null) {
  let res;
  try {
    res = await fetch("/api/me");
  } catch (err) {
    document.body.innerHTML = `<p style="padding:40px;color:#f0f0f0;font-family:sans-serif">No se pudo conectar con el servidor.</p>`;
    throw err;
  }

  if (res.status === 401) {
    const volver = encodeURIComponent(location.pathname + location.search);
    location.replace(`login.html?next=${volver}`);
    return null;
  }

  const usuario = await res.json();

  if (rolesPermitidos && !rolesPermitidos.includes(usuario.rol)) {
    alert("Tu usuario no tiene acceso a esta sección.");
    location.replace("index.html");
    return null;
  }

  return usuario;
}

async function cerrarSesion() {
  await fetch("/api/logout", { method: "POST" });
  location.replace("login.html");
}

// Inserta "Nombre (Rol)" + boton de Cerrar sesion en cualquier <nav> que
// tenga un contenedor con id="barraUsuario".
function pintarBarraUsuario(usuario) {
  const contenedor = document.getElementById("barraUsuario");
  if (!contenedor) return;
  contenedor.innerHTML = "";

  const info = document.createElement("span");
  info.className = "usuario-info";
  info.textContent = `${usuario.nombre || usuario.usuario} · ${ETIQUETAS_ROL[usuario.rol] || usuario.rol}`;

  const btnSalir = document.createElement("button");
  btnSalir.className = "btn-salir";
  btnSalir.textContent = "Cerrar sesión";
  btnSalir.addEventListener("click", cerrarSesion);

  contenedor.append(info, btnSalir);
}
