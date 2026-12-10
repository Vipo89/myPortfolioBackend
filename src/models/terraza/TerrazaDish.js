const mongoose = require("mongoose");

const ALLERGENS = [
  "gluten",
  "crustaceos",
  "huevo",
  "pescado",
  "cacahuetes",
  "soja",
  "lacteos",
  "frutos",
  "apio",
  "mostaza",
  "sesamo",
  "sulfitos",
  "altramuces",
  "moluscos",
];

const terrazaDishSchema = new mongoose.Schema(
  {
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TerrazaCategory",
      required: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },

    // Texto, para admitir "6,50" y también "6,50 / 8,50" o "10–13"
    price: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },

    allergens: {
      type: [{ type: String, enum: ALLERGENS }],
      default: [],
    },

    // Sale arriba, en "Sugerencias de la casa"
    suggestion: {
      type: Boolean,
      default: false,
    },

    // false = agotado / oculto, sin borrarlo
    visible: {
      type: Boolean,
      default: true,
    },

    image: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },

    order: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

terrazaDishSchema.statics.ALLERGENS = ALLERGENS;

module.exports = mongoose.model("TerrazaDish", terrazaDishSchema);
