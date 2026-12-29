const cloudinary = require('cloudinary').v2;

function initCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    console.warn('[Cloudinary] Credentials missing in backend/.env — image upload endpoints will require configuration.');
    return false;
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true
  });
  console.log('[Cloudinary] Configured successfully');
  return true;
}

function isConfigured() {
  return !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

async function uploadProductImage(dataUriOrPath, publicIdHint = '') {
  if (!isConfigured()) {
    throw new Error('Cloudinary credentials are not configured in backend/.env');
  }
  const options = {
    folder: 'sabzibazar/products',
    resource_type: 'image',
    transformation: [
      { width: 640, height: 640, crop: 'limit', quality: 'auto', fetch_format: 'auto' }
    ]
  };
  if (publicIdHint) options.public_id = publicIdHint;
  const result = await cloudinary.uploader.upload(dataUriOrPath, options);
  return {
    url: result.secure_url,
    publicId: result.public_id
  };
}

async function deleteProductImage(publicId) {
  if (!publicId || !isConfigured()) return null;
  return cloudinary.uploader.destroy(publicId);
}

module.exports = {
  initCloudinary,
  isConfigured,
  uploadProductImage,
  deleteProductImage
};
