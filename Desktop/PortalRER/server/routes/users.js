const express = require("express");
const multer = require("multer");

const supabase = require("../config/supabase");
const verifyToken = require("../middleware/auth");

const router = express.Router();

// Guardamos el archivo en memoria (no en disco) para subirlo directo a Supabase
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB máximo
    }
});


/* ==========================
   GET /api/users
   Listar TODOS los usuarios (para la página de Miembros)
========================== */

router.get("/", async (req, res) => {

    try {

        const { data: usuarios, error } = await supabase
            .from("users")
            .select("id, nombre, avatar_url")
            .order("nombre");

        if (error) {
            return res.status(500).json({ error: error.message });
        }

        // Le agregamos su grupo/rango a cada uno

        const { data: memberships } = await supabase
            .from("group_members")
            .select(`
                user_id,
                rango,
                groups (
                    nombre
                )
            `);

        const mapaMemberships = {};

        if (memberships) {
            for (const m of memberships) {
                mapaMemberships[m.user_id] = {
                    grupo: m.groups ? m.groups.nombre : null,
                    rango: m.rango
                };
            }
        }

        const usuariosConGrupo = usuarios.map(u => ({
            ...u,
            grupo: mapaMemberships[u.id]?.grupo || null,
            rango: mapaMemberships[u.id]?.rango || null
        }));

        res.json(usuariosConGrupo);

    } catch (error) {

        res.status(500).json({ error: error.message });

    }

});


/* ==========================
   GET /api/users/online
   Usuarios activos en los últimos 5 minutos
   (debe ir ANTES de /:id)
========================== */

router.get("/online", async (req, res) => {

    try {

        const desde = new Date(Date.now() - 5 * 60 * 1000).toISOString();

        const { data, error } = await supabase
            .from("users")
            .select("id, nombre, rol, avatar_url")
            .gt("last_seen", desde)
            .order("nombre");

        // Si todavía no existe la columna last_seen, devolvemos listas vacías
        // en vez de romper la página.

        if (error) {
            return res.json({ staff: [], miembros: [] });
        }

        const lista = data || [];

        res.json({
            staff: lista.filter(u => u.rol && u.rol.toLowerCase() === "admin"),
            miembros: lista
        });

    } catch (error) {

        res.json({ staff: [], miembros: [] });

    }

});


/* ==========================
   GET /api/users/stats
   Números para el cuadro "Estadísticas del foro"
   (debe ir ANTES de /:id)
========================== */

router.get("/stats", async (req, res) => {

    try {

        const { count: mensajes } = await supabase
            .from("chat_messages")
            .select("id", { count: "exact", head: true });

        const { count: miembros } = await supabase
            .from("users")
            .select("id", { count: "exact", head: true });

        const { count: noticias } = await supabase
            .from("news")
            .select("id", { count: "exact", head: true });

        // Último miembro: consulta aparte, por si la tabla users no tiene created_at

        const { data: ultimo } = await supabase
            .from("users")
            .select("id, nombre")
            .order("created_at", { ascending: false })
            .limit(1);

        res.json({
            mensajes: mensajes || 0,
            miembros: miembros || 0,
            noticias: noticias || 0,
            ultimoMiembro: ultimo && ultimo[0] ? ultimo[0] : null
        });

    } catch (error) {

        res.status(500).json({ error: error.message });

    }

});


/* ==========================
   GET /api/users/:id
   Ver el perfil PÚBLICO de cualquier usuario
========================== */

router.get("/:id", async (req, res) => {

    try {

        const { id } = req.params;

        const { data: usuario, error } = await supabase
            .from("users")
            .select("id, nombre, rol, avatar_url, banner_url, descripcion")
            .eq("id", id)
            .maybeSingle();

        if (error) {
            return res.status(500).json({ error: error.message });
        }

        if (!usuario) {
            return res.status(404).json({ error: "Usuario no encontrado" });
        }

        // De paso, le agregamos su grupo/rango si tiene

        const { data: membership } = await supabase
            .from("group_members")
            .select(`
                rango,
                groups (
                    nombre,
                    slug,
                    icono
                )
            `)
            .eq("user_id", id)
            .maybeSingle();

        // Cantidad de mensajes que ha escrito en el chat (si falla, queda en 0)

        const { count: totalMensajes } = await supabase
            .from("chat_messages")
            .select("id", { count: "exact", head: true })
            .eq("user_id", id);

        // Sus últimos mensajes (si falla, lista vacía)

        const { data: ultimosMensajes } = await supabase
            .from("chat_messages")
            .select("mensaje, created_at")
            .eq("user_id", id)
            .order("created_at", { ascending: false })
            .limit(10);

        // Fecha de ingreso: consulta aparte, por si la columna created_at no existe en users.
        // Si da error, simplemente no se muestra.

        const { data: fechaData } = await supabase
            .from("users")
            .select("created_at")
            .eq("id", id)
            .maybeSingle();

        res.json({
            ...usuario,
            grupo: membership && membership.groups ? membership.groups.nombre : null,
            grupoSlug: membership && membership.groups ? membership.groups.slug : null,
            grupoIcono: membership && membership.groups ? membership.groups.icono : null,
            rango: membership ? membership.rango : null,
            totalMensajes: totalMensajes || 0,
            ultimosMensajes: ultimosMensajes || [],
            miembroDesde: fechaData ? fechaData.created_at : null
        });

    } catch (error) {

        res.status(500).json({ error: error.message });

    }

});


/* ==========================
   PUT /api/users/me
   Actualizar tu propia descripción
========================== */

router.put("/me", verifyToken, async (req, res) => {

    try {

        const { descripcion } = req.body;

        if (typeof descripcion !== "string") {
            return res.status(400).json({ error: "Descripción inválida" });
        }

        if (descripcion.length > 300) {
            return res.status(400).json({ error: "La descripción no puede superar 300 caracteres" });
        }

        const { data, error } = await supabase
            .from("users")
            .update({ descripcion })
            .eq("id", req.userId)
            .select("id, nombre, descripcion, avatar_url")
            .single();

        if (error) {
            return res.status(500).json({ error: error.message });
        }

        res.json(data);

    } catch (error) {

        res.status(500).json({ error: error.message });

    }

});


/* ==========================
   POST /api/users/me/avatar
   Subir/cambiar tu foto de perfil
   (el cliente ya la manda recortada cuadrada, ej. 256x256)
========================== */

router.post("/me/avatar", verifyToken, upload.single("avatar"), async (req, res) => {

    try {

        if (!req.file) {
            return res.status(400).json({ error: "No se envió ninguna imagen" });
        }

        const tiposPermitidos = ["image/png", "image/jpeg", "image/webp"];

        if (!tiposPermitidos.includes(req.file.mimetype)) {
            return res.status(400).json({ error: "Formato no soportado. Usa PNG, JPG o WEBP." });
        }

        const extension = req.file.mimetype === "image/png" ? "png"
            : req.file.mimetype === "image/webp" ? "webp"
            : "jpg";

        const nombreArchivo = `${req.userId}.${extension}`;

        // Subimos a Supabase Storage, sobreescribiendo si ya existe (upsert)

        const { error: uploadError } = await supabase
            .storage
            .from("avatars")
            .upload(nombreArchivo, req.file.buffer, {
                contentType: req.file.mimetype,
                upsert: true
            });

        if (uploadError) {
            return res.status(500).json({ error: uploadError.message });
        }

        const { data: urlData } = supabase
            .storage
            .from("avatars")
            .getPublicUrl(nombreArchivo);

        // Le agregamos un timestamp al final para "romper" el caché del navegador
        // cada vez que cambie la foto

        const avatarUrl = `${urlData.publicUrl}?t=${Date.now()}`;

        const { data, error } = await supabase
            .from("users")
            .update({ avatar_url: avatarUrl })
            .eq("id", req.userId)
            .select("id, nombre, avatar_url")
            .single();

        if (error) {
            return res.status(500).json({ error: error.message });
        }

        res.json(data);

    } catch (error) {

        res.status(500).json({ error: error.message });

    }

});


/* ==========================
   POST /api/users/me/banner
   Subir/cambiar tu banner de perfil
   (el cliente ya lo manda recortado, ej. 960x300)
========================== */

router.post("/me/banner", verifyToken, upload.single("banner"), async (req, res) => {

    try {

        if (!req.file) {
            return res.status(400).json({ error: "No se envió ninguna imagen" });
        }

        const tiposPermitidos = ["image/png", "image/jpeg", "image/webp"];

        if (!tiposPermitidos.includes(req.file.mimetype)) {
            return res.status(400).json({ error: "Formato no soportado. Usa PNG, JPG o WEBP." });
        }

        const extension = req.file.mimetype === "image/png" ? "png"
            : req.file.mimetype === "image/webp" ? "webp"
            : "jpg";

        const nombreArchivo = `${req.userId}-banner.${extension}`;

        const { error: uploadError } = await supabase
            .storage
            .from("avatars")
            .upload(nombreArchivo, req.file.buffer, {
                contentType: req.file.mimetype,
                upsert: true
            });

        if (uploadError) {
            return res.status(500).json({ error: uploadError.message });
        }

        const { data: urlData } = supabase
            .storage
            .from("avatars")
            .getPublicUrl(nombreArchivo);

        const bannerUrl = `${urlData.publicUrl}?t=${Date.now()}`;

        const { data, error } = await supabase
            .from("users")
            .update({ banner_url: bannerUrl })
            .eq("id", req.userId)
            .select("id, nombre, banner_url")
            .single();

        if (error) {
            return res.status(500).json({ error: error.message });
        }

        res.json(data);

    } catch (error) {

        res.status(500).json({ error: error.message });

    }

});


module.exports = router;
