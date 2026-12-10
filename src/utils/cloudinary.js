const cloudinary = require("cloudinary").v2;

// Lee CLOUDINARY_URL del .env automáticamente
// (formato: cloudinary://API_KEY:API_SECRET@CLOUD_NAME)
const isConfigured = () => Boolean(process.env.CLOUDINARY_URL);

const uploadBuffer = (buffer, folder) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        transformation: [{ width: 1200, height: 1200, crop: "limit" }],
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(buffer);
  });

const deleteImage = async (publicId) => {
  if (!publicId || !isConfigured()) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (error) {
    console.error("No se pudo borrar la foto de Cloudinary", error);
  }
};

module.exports = {
  isConfigured,
  uploadBuffer,
  deleteImage,
};
