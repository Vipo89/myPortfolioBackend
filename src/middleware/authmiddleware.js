const requireRole = require("./requireRole");

// Rutas de las placas: solo tu token de admin.
// (Antes valía cualquier token válido; ahora el de La Terraza no entra aquí.)
const authMiddleware = requireRole("admin");

module.exports = authMiddleware;
