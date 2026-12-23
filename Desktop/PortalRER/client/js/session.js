(() => {
    const claves = ["token", "usuarioID", "usuarioNombre", "usuarioEmail", "usuarioRol", "portalSessionMode"];
    function limpiar() {
        claves.forEach(k => localStorage.removeItem(k));
        document.cookie = "portal_session=; Max-Age=0; Path=/; SameSite=Lax";
    }
    function tokenValido() {
        const token = localStorage.getItem("token");
        if (!token) return false;
        try {
            const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
            return !!payload.exp && payload.exp * 1000 > Date.now();
        } catch { return false; }
    }
    function destinoSeguro(valor) {
        try {
            const url = new URL(valor || "dashboard.html", location.origin + "/");
            const permitidas = /^\/(dashboard|foro|groups|group|noticias|perfil|admin)\.html$/;
            if (url.origin === location.origin && permitidas.test(url.pathname)) return url.pathname + url.search + url.hash;
        } catch {}
        return "/dashboard.html";
    }
    if ((localStorage.getItem("portalSessionMode") === "session" &&
        !document.cookie.split("; ").includes("portal_session=1")) ||
        (localStorage.getItem("token") && !tokenValido())) limpiar();

    window.portalSesion = {
        valida: tokenValido,
        limpiar,
        destinoSeguro,
        recordar(mantener) {
            localStorage.setItem("portalSessionMode", mantener ? "persistent" : "session");
            document.cookie = mantener
                ? "portal_session=; Max-Age=0; Path=/; SameSite=Lax"
                : "portal_session=1; Path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
        },
        pedir(destino) {
            const url = new URL("/index.html", location.origin);
            url.searchParams.set("auth", "required");
            url.searchParams.set("returnTo", destinoSeguro(destino || location.pathname + location.search + location.hash));
            location.replace(url.pathname + url.search);
        }
    };
})();
