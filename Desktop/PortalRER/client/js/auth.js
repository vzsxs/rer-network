(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("auth") === "required" && !portalSesion.valida()) {
        document.getElementById("authRequired").hidden = false;
    }
    document.querySelectorAll("[data-requires-session]").forEach(link => {
        link.addEventListener("click", e => {
            if (!portalSesion.valida()) {
                e.preventDefault();
                portalSesion.pedir(link.getAttribute("href"));
            }
        });
    });
    if (portalSesion.valida()) {
        location.replace(portalSesion.destinoSeguro(params.get("returnTo")));
        return;
    }
    const password = document.getElementById("password");
    const toggle = document.getElementById("togglePassword");
    toggle.addEventListener("click", () => {
        const visible = password.type === "password";
        password.type = visible ? "text" : "password";
        toggle.setAttribute("aria-pressed", String(visible));
        toggle.dataset.i18n = visible ? "inicio_ocultar" : "inicio_mostrar";
        aplicarIdioma(obtenerIdioma());
    });
    const form = document.getElementById("loginForm");
    const mensaje = document.getElementById("mensaje");
    form.addEventListener("submit", async e => {
        e.preventDefault();
        const submit = form.querySelector("button[type=submit]");
        if (submit.disabled) return;
        submit.disabled = true;
        mensaje.textContent = "";
        try {
            const respuesta = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: document.getElementById("email").value.trim(), password: password.value })
            });
            const data = await respuesta.json();
            if (!respuesta.ok || !data.token || !data.usuario) {
                mensaje.textContent = data.error || "No se pudo iniciar sesión.";
                return;
            }
            localStorage.setItem("token", data.token);
            localStorage.setItem("usuarioID", data.usuario.id);
            localStorage.setItem("usuarioNombre", data.usuario.nombre);
            localStorage.setItem("usuarioEmail", data.usuario.email);
            localStorage.setItem("usuarioRol", data.usuario.rol);
            portalSesion.recordar(document.getElementById("remember").checked);
            location.replace(portalSesion.destinoSeguro(params.get("returnTo")));
        } catch {
            mensaje.textContent = "Error conectando con el servidor.";
        } finally {
            submit.disabled = false;
        }
    });
})();
