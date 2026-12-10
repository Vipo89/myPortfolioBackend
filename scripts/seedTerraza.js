// Carga la carta actual de La Terraza en MongoDB.
// Uso:  npm run seed:terraza
// Solo funciona si la carta está vacía, para no duplicar platos.
// Para borrarla y cargarla de nuevo: npm run seed:terraza -- --force

require("dotenv").config();

const mongoose = require("mongoose");
const TerrazaCategory = require("../src/models/terraza/TerrazaCategory");
const TerrazaDish = require("../src/models/terraza/TerrazaDish");
const menu = require("./terrazaMenu.json");

const run = async () => {
  await mongoose.connect(process.env.URL_MONGO);

  const force = process.argv.includes("--force");
  const existing = await TerrazaCategory.countDocuments();

  if (existing && !force) {
    console.log(`Ya hay ${existing} secciones en la carta. No toco nada.`);
    console.log("Si quieres borrarla y cargarla de nuevo: npm run seed:terraza -- --force");
    return;
  }

  if (force) {
    await TerrazaDish.deleteMany({});
    await TerrazaCategory.deleteMany({});
    console.log("Carta anterior borrada.");
  }

  let total = 0;

  for (const [sectionIndex, section] of menu.sections.entries()) {
    const category = await TerrazaCategory.create({
      name: section.name,
      order: sectionIndex,
    });

    await TerrazaDish.insertMany(
      section.dishes.map((dish, dishIndex) => ({
        ...dish,
        category: category._id,
        order: dishIndex,
      }))
    );

    total += section.dishes.length;
    console.log(`✔ ${section.name}: ${section.dishes.length} platos`);
  }

  console.log(`Listo: ${menu.sections.length} secciones y ${total} platos.`);
};

run()
  .catch((error) => {
    console.error("Error al cargar la carta", error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
