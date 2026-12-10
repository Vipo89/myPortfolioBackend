const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const TerrazaCategory = require("../models/terraza/TerrazaCategory");
const TerrazaDish = require("../models/terraza/TerrazaDish");
const { isConfigured, uploadBuffer, deleteImage } = require("../utils/cloudinary");

const IMAGE_FOLDER = "barlaterraza";

/* ---------- Ayudas ---------- */

const isId = (id) => mongoose.Types.ObjectId.isValid(id);

// "4.8" -> "4,80". Si no es un número simple ("6,50 / 8,50", "10–13"), se deja tal cual.
const normalizePrice = (value) => {
  const text = String(value ?? "")
    .replace(/€/g, "")
    .trim();
  if (/^\d+([.,]\d{1,2})?$/.test(text)) {
    return Number(text.replace(",", ".")).toFixed(2).replace(".", ",");
  }
  return text;
};

// Solo dejamos pasar los campos que se pueden editar
const pickDishFields = (body) => {
  const data = {};

  if (body.name !== undefined) data.name = String(body.name).trim();
  if (body.description !== undefined) data.description = String(body.description).trim();
  if (body.category !== undefined) data.category = body.category;
  if (body.suggestion !== undefined) data.suggestion = Boolean(body.suggestion);
  if (body.visible !== undefined) data.visible = Boolean(body.visible);

  if (body.price !== undefined) {
    const price = normalizePrice(body.price);
    if (!price || price.length > 30) {
      throw new Error("Precio no válido");
    }
    data.price = price;
  }

  if (body.allergens !== undefined) {
    const valid = TerrazaDish.ALLERGENS;
    data.allergens = [...new Set([].concat(body.allergens))].filter((a) => valid.includes(a));
  }

  return data;
};

const sameSecret = (a, b) => {
  const hash = (text) => crypto.createHash("sha256").update(String(text)).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
};

/* ---------- Login (con freno a fuerza bruta) ---------- */

const attempts = new Map(); // ip -> { count, until }
const MAX_ATTEMPTS = 8;
const BLOCK_MS = 15 * 60 * 1000;

const clientIp = (req) =>
  (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip;

const login = (req, res) => {
  const ip = clientIp(req);
  const entry = attempts.get(ip);

  if (entry && entry.until > Date.now()) {
    return res.status(429).json({
      message: "Demasiados intentos. Prueba otra vez en 15 minutos.",
    });
  }

  const expected = (process.env.TERRAZA_PASSWORD || "").trim();
  const { password } = req.body || {};

  if (!expected) {
    console.error("Falta TERRAZA_PASSWORD en las variables de entorno");
    return res.status(500).json({
      message: "El panel aún no tiene contraseña configurada en el servidor.",
    });
  }

  if (!password || !sameSecret(String(password).trim(), expected)) {
    const expired = entry && entry.until && entry.until <= Date.now();
    const count = (expired ? 0 : entry?.count || 0) + 1;
    attempts.set(ip, {
      count,
      until: count >= MAX_ATTEMPTS ? Date.now() + BLOCK_MS : 0,
    });
    return res.status(401).json({
      message: "Contraseña incorrecta",
    });
  }

  attempts.delete(ip);

  const token = jwt.sign({ role: "terraza" }, process.env.JWT_SECRET, {
    expiresIn: "30d",
  });

  res.status(200).json({ token });
};

/* ---------- Carta pública ---------- */

const getCarta = async (req, res) => {
  try {
    const [categories, dishes] = await Promise.all([
      TerrazaCategory.find().sort({ order: 1, createdAt: 1 }).lean(),
      TerrazaDish.find({ visible: true }).sort({ order: 1, createdAt: 1 }).lean(),
    ]);

    // Sin caché: si ella cambia algo, se ve al recargar (Express responde 304 si no ha cambiado)
    res.set("Cache-Control", "no-cache");
    res.status(200).json({
      categories: categories.map((c) => ({ id: c._id, name: c.name })),
      dishes: dishes.map((d) => ({
        id: d._id,
        category: d.category,
        name: d.name,
        description: d.description,
        price: d.price,
        allergens: d.allergens,
        suggestion: d.suggestion,
        image: d.image?.url || "",
      })),
      updatedAt: Date.now(),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al cargar la carta" });
  }
};

/* ---------- Panel: todo (incluidos ocultos) ---------- */

const getAdminData = async (req, res) => {
  try {
    const [categories, dishes] = await Promise.all([
      TerrazaCategory.find().sort({ order: 1, createdAt: 1 }).lean(),
      TerrazaDish.find().sort({ order: 1, createdAt: 1 }).lean(),
    ]);

    res.status(200).json({
      categories,
      dishes,
      uploadsEnabled: isConfigured(),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al cargar los datos" });
  }
};

/* ---------- Categorías ---------- */

const createCategory = async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ message: "Pon un nombre" });

    const last = await TerrazaCategory.findOne().sort({ order: -1 });
    const category = await TerrazaCategory.create({
      name,
      order: last ? last.order + 1 : 0,
    });

    res.status(201).json(category);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al crear la sección" });
  }
};

const updateCategory = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: "No existe" });

    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ message: "Pon un nombre" });

    const category = await TerrazaCategory.findByIdAndUpdate(
      req.params.id,
      { name },
      { returnDocument: "after", runValidators: true }
    );
    if (!category) return res.status(404).json({ message: "No existe" });

    res.status(200).json(category);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al guardar la sección" });
  }
};

const deleteCategory = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: "No existe" });

    const count = await TerrazaDish.countDocuments({ category: req.params.id });
    if (count > 0) {
      return res.status(409).json({
        message: `Esta sección tiene ${count} platos. Muévelos o bórralos antes.`,
      });
    }

    await TerrazaCategory.findByIdAndDelete(req.params.id);
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al borrar la sección" });
  }
};

// Recibe { ids: [...] } en el orden nuevo
const reorder = (Model) => async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter(isId) : [];
    if (!ids.length) return res.status(400).json({ message: "Falta el orden" });

    await Model.bulkWrite(
      ids.map((id, index) => ({
        updateOne: { filter: { _id: id }, update: { order: index } },
      }))
    );

    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al guardar el orden" });
  }
};

/* ---------- Platos ---------- */

const createDish = async (req, res) => {
  try {
    const data = pickDishFields(req.body || {});

    if (!data.name) return res.status(400).json({ message: "Pon un nombre" });
    if (data.price === undefined) return res.status(400).json({ message: "Pon un precio" });
    if (!isId(data.category) || !(await TerrazaCategory.exists({ _id: data.category }))) {
      return res.status(400).json({ message: "Elige una sección" });
    }

    const last = await TerrazaDish.findOne({ category: data.category }).sort({ order: -1 });
    const dish = await TerrazaDish.create({ ...data, order: last ? last.order + 1 : 0 });

    res.status(201).json(dish);
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Error al crear el plato" });
  }
};

const updateDish = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: "No existe" });

    const data = pickDishFields(req.body || {});

    if (data.name === "") return res.status(400).json({ message: "Pon un nombre" });
    if (data.category !== undefined) {
      if (!isId(data.category) || !(await TerrazaCategory.exists({ _id: data.category }))) {
        return res.status(400).json({ message: "Elige una sección" });
      }
    }

    const dish = await TerrazaDish.findByIdAndUpdate(req.params.id, data, {
      returnDocument: "after",
      runValidators: true,
    });
    if (!dish) return res.status(404).json({ message: "No existe" });

    res.status(200).json(dish);
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Error al guardar el plato" });
  }
};

const deleteDish = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: "No existe" });

    const dish = await TerrazaDish.findByIdAndDelete(req.params.id);
    if (!dish) return res.status(404).json({ message: "No existe" });

    await deleteImage(dish.image?.publicId);
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al borrar el plato" });
  }
};

/* ---------- Fotos ---------- */

const uploadDishImage = async (req, res) => {
  try {
    if (!isConfigured()) {
      return res.status(503).json({ message: "La subida de fotos aún no está activada" });
    }
    if (!isId(req.params.id)) return res.status(404).json({ message: "No existe" });
    if (!req.file) return res.status(400).json({ message: "Falta la foto" });

    const dish = await TerrazaDish.findById(req.params.id);
    if (!dish) return res.status(404).json({ message: "No existe" });

    const result = await uploadBuffer(req.file.buffer, IMAGE_FOLDER);
    const oldPublicId = dish.image?.publicId;

    dish.image = { url: result.secure_url, publicId: result.public_id };
    await dish.save();
    await deleteImage(oldPublicId);

    res.status(200).json(dish);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al subir la foto" });
  }
};

const deleteDishImage = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: "No existe" });

    const dish = await TerrazaDish.findById(req.params.id);
    if (!dish) return res.status(404).json({ message: "No existe" });

    const oldPublicId = dish.image?.publicId;
    dish.image = { url: "", publicId: "" };
    await dish.save();
    await deleteImage(oldPublicId);

    res.status(200).json(dish);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al quitar la foto" });
  }
};

module.exports = {
  login,
  getCarta,
  getAdminData,
  createCategory,
  updateCategory,
  deleteCategory,
  reorderCategories: reorder(TerrazaCategory),
  createDish,
  updateDish,
  deleteDish,
  reorderDishes: reorder(TerrazaDish),
  uploadDishImage,
  deleteDishImage,
};
