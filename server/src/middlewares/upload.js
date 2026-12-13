import multer from 'multer';

const memoryStorage = multer.memoryStorage();

export const uploadImageMiddleware = multer({
  storage: memoryStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // Maks 5 MB
  fileFilter(_req, file, cb) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      const err = new Error('Format gambar harus JPG, PNG, atau WebP.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

export const uploadKycDocMiddleware = multer({
  storage: memoryStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.mimetype)) {
      const err = new Error('Dokumen KYC harus berupa JPG, PNG, WebP, atau PDF.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});
