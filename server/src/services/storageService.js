import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');

function isS3Enabled() {
  return Boolean(
    env.s3.bucket && env.s3.endpoint && env.s3.accessKey && env.s3.secretKey
  );
}

let s3Client = null;
function getS3Client() {
  if (!s3Client && isS3Enabled()) {
    s3Client = new S3Client({
      region: env.s3.region,
      endpoint: env.s3.endpoint,
      credentials: {
        accessKeyId: env.s3.accessKey,
        secretAccessKey: env.s3.secretKey,
      },
      forcePathStyle: true,
    });
  }
  return s3Client;
}

/**
 * Menyimpan buffer file ke S3-compatible atau folder lokal `server/uploads/`.
 * Mengembalikan path/URL publik file.
 */
export async function saveFileBuffer({ buffer, folder = 'general', extension = '.bin', contentType = 'application/octet-stream' }) {
  const cleanFolder = folder.replace(/[^a-z0-9/_-]/gi, '');
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`;
  const key = `${cleanFolder}/${filename}`;

  if (isS3Enabled()) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.s3.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      })
    );
    const basePublic = env.s3.publicUrl || `${env.s3.endpoint.replace(/\/$/, '')}/${env.s3.bucket}`;
    return `${basePublic.replace(/\/$/, '')}/${key}`;
  }

  const targetDir = path.join(UPLOADS_ROOT, cleanFolder);
  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(path.join(targetDir, filename), buffer);
  return `/uploads/${key}`;
}

/**
 * Memproses gambar poster event:
 * 1. Menyimpan poster asli terkompresi (WebP/PNG/JPEG) sebagai `posterUrl`
 * 2. Memotong otomatis ke ukuran standar Open Graph 1200x630 px sebagai `ogImageUrl`
 */
export async function saveEventPosterWithOg(fileBuffer) {
  const posterBuffer = await sharp(fileBuffer)
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();

  const ogBuffer = await sharp(fileBuffer)
    .rotate()
    .resize(1200, 630, {
      fit: 'cover',
      position: 'attention',
    })
    .jpeg({ quality: 86 })
    .toBuffer();

  const [posterUrl, ogImageUrl] = await Promise.all([
    saveFileBuffer({
      buffer: posterBuffer,
      folder: 'posters',
      extension: '.jpg',
      contentType: 'image/jpeg',
    }),
    saveFileBuffer({
      buffer: ogBuffer,
      folder: 'posters-og',
      extension: '.jpg',
      contentType: 'image/jpeg',
    }),
  ]);

  return { posterUrl, ogImageUrl };
}

/**
 * Membuat gambar poster placeholder 1200x630 PNG dari teks untuk seed/demo jika diperlukan.
 */
export async function ensureSeedPosterExists({ filename, title, subtitle, bgHex = '#4F46E5' }) {
  const seedDir = path.join(UPLOADS_ROOT, 'seed');
  await fs.mkdir(seedDir, { recursive: true });
  const targetPath = path.join(seedDir, filename);

  try {
    await fs.access(targetPath);
    return `/uploads/seed/${filename}`;
  } catch {
    const safeTitle = String(title).replace(/[<>&"]/g, '');
    const safeSub = String(subtitle).replace(/[<>&"]/g, '');
    const svg = `
      <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${bgHex}" />
            <stop offset="100%" stop-color="#0F172A" />
          </linearGradient>
        </defs>
        <rect width="1200" height="630" fill="url(#bg)" />
        <circle cx="1050" cy="120" r="180" fill="rgba(255,255,255,0.08)" />
        <circle cx="160" cy="540" r="140" fill="rgba(255,255,255,0.06)" />
        <rect x="80" y="90" width="170" height="44" rx="22" fill="rgba(255,255,255,0.18)" />
        <text x="165" y="119" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#FFFFFF" text-anchor="middle">ENTRIX</text>
        <text x="80" y="290" font-family="Arial, sans-serif" font-size="54" font-weight="bold" fill="#FFFFFF">${safeTitle}</text>
        <text x="80" y="360" font-family="Arial, sans-serif" font-size="30" fill="#E2E8F0">${safeSub}</text>
      </svg>
    `;
    const pngBuffer = await sharp(Buffer.from(svg)).png().toBuffer();
    await fs.writeFile(targetPath, pngBuffer);
    return `/uploads/seed/${filename}`;
  }
}
