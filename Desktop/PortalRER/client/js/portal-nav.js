(() => {
    const nombre = document.getElementById("portalNombre");
    const avatar = document.getElementById("portalAvatar");
    const token = localStorage.getItem("token");
    const usuario = localStorage.getItem("usuarioNombre");
    if (nombre) {
        nombre.textContent = token && usuario ? usuario : "Invitado";
        avatar.textContent = token && usuario ? usuario.charAt(0).toUpperCase() : "?";
        const id = localStorage.getItem("usuarioID");
        if (token && id) {
            fetch("/api/users/" + encodeURIComponent(id))
                .then(r => r.ok ? r.json() : null)
                .then(u => {
                    if (u && u.avatar_url) {
                        avatar.style.backgroundImage = "url(" + JSON.stringify(u.avatar_url) + ")";
                        avatar.textContent = "";
                    }
                }).catch(() => {});
        }
    }
    const admin = document.getElementById("adminLink");
    if (admin && token && (localStorage.getItem("usuarioRol") || "").toLowerCase() === "admin") {
        admin.style.display = "flex";
    }
    const salir = document.getElementById("portalLogout");
    if (salir) {
        salir.textContent = token ? "Cerrar sesión" : "Iniciar sesión";
        salir.addEventListener("click", () => {
            if (token) {
                ["token", "usuarioID", "usuarioNombre", "usuarioEmail", "usuarioRol"]
                    .forEach(k => localStorage.removeItem(k));
            }
            location.href = "/login.html";
        });
    }
    document.addEventListener("click", e => {
        document.querySelectorAll(".portal-menu[open]").forEach(menu => {
            if (!menu.contains(e.target)) menu.open = false;
        });
    });
    document.addEventListener("keydown", e => {
        if (e.key === "Escape") {
            document.querySelectorAll(".portal-menu[open]").forEach(menu => {
                menu.open = false;
                menu.querySelector("summary").focus();
            });
        }
    });
})();
