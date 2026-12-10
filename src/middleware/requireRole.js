const jwt = require("jsonwebtoken");

// Comprueba el token y que tenga el rol indicado.
// Acepta "Authorization: <token>" y "Authorization: Bearer <token>".
const requireRole = (role) => (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : header;

  if (!token) {
    return res.status(401).json({
      message: "No autorizado",
    });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    if (payload.role !== role) {
      return res.status(403).json({
        message: "No tienes permiso",
      });
    }

    req.user = payload;
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Token no válido",
    });
  }
};

module.exports = requireRole;
