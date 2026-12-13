import { validationResult } from 'express-validator';

/**
 * Memeriksa hasil validasi express-validator dan mengembalikan respons 422 yang rapi.
 */
export function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }

  return res.status(422).json({
    success: false,
    message: 'Data yang dikirim tidak valid.',
    errors: errors.array().map((err) => ({
      field: err.path,
      message: err.msg,
    })),
  });
}
