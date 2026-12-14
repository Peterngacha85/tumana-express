import { v2 as cloudinary } from 'cloudinary';
import type { RequestHandler } from 'express';
import multer, { MulterError } from 'multer';
import { env } from '../config/env';
import { HttpError } from '../lib/errors';
import { logger } from '../lib/logger';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
}).single('photo');

/** Reads one image from the multipart field `photo` into `req.file`. */
export const photoUpload: RequestHandler = (req, res, next) => {
  upload(req, res, (err: unknown) => {
    if (err instanceof MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE' ? `The photo must be under ${env.MAX_UPLOAD_MB} MB` : 'Send one photo';
      return next(new HttpError(400, 'BAD_UPLOAD', message));
    }
    if (err) return next(err);
    next();
  });
};

/** Looks at the bytes, because the type the browser claims can be anything. */
export function detectImageType(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Stores an image in Cloudinary and returns its URL. */
export async function savePhoto(file: Express.Multer.File | undefined, folder: 'proofs' | 'profiles'): Promise<string> {
  if (!file) throw new HttpError(400, 'BAD_UPLOAD', 'Choose a photo');
  const type = detectImageType(file.buffer);
  if (!type || !env.ALLOWED_IMAGE_TYPES.includes(type)) {
    throw new HttpError(400, 'BAD_UPLOAD', 'Use a JPG, PNG or WebP photo');
  }
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new HttpError(503, 'UPLOADS_NOT_CONFIGURED', 'Photo uploads are not set up yet');
  }
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder: `${env.CLOUDINARY_FOLDER}/${folder}`, resource_type: 'image' }, (err, result) => {
        if (result) return resolve(result.secure_url);
        logger.error({ err }, 'photo upload failed');
        reject(new HttpError(502, 'UPLOAD_FAILED', 'The photo could not be saved. Please try again.'));
      })
      .end(file.buffer);
  });
}
