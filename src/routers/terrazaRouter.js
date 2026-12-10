const express = require("express");
const multer = require("multer");
const requireRole = require("../middleware/requireRole");

const {
  login,
  getCarta,
  getAdminData,
  createCategory,
  updateCategory,
  deleteCategory,
  reorderCategories,
  createDish,
  updateDish,
  deleteDish,
  reorderDishes,
  uploadDishImage,
  deleteDishImage,
} = require("../controllers/terrazaController");

const router = express.Router();
const auth = requireRole("terraza");

// Fotos en memoria (máx. 5 MB) y se mandan directas a Cloudinary
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, file.mimetype.startsWith("image/")),
});

// Público
router.get("/carta", getCarta);
router.post("/login", login);

// Panel (solo con el token de La Terraza)
router.get("/admin", auth, getAdminData);

router.post("/categories", auth, createCategory);
router.put("/categories/order", auth, reorderCategories);
router.put("/categories/:id", auth, updateCategory);
router.delete("/categories/:id", auth, deleteCategory);

router.post("/dishes", auth, createDish);
router.put("/dishes/order", auth, reorderDishes);
router.put("/dishes/:id", auth, updateDish);
router.delete("/dishes/:id", auth, deleteDish);
router.post("/dishes/:id/image", auth, upload.single("image"), uploadDishImage);
router.delete("/dishes/:id/image", auth, deleteDishImage);

// Errores de multer (foto demasiado grande, etc.)
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE" ? "La foto pesa demasiado (máx. 5 MB)" : "Error con la foto";
    return res.status(400).json({ message });
  }
  next(err);
});

module.exports = router;
