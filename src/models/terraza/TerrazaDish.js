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

    // En euros, con decimales (4.8 = 4,80 €)
    price: {
      type: Number,
      required: true,
      min: 0,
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
