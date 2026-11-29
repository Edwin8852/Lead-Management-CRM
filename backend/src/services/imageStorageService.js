const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { sendError } = require('../utils/responseHandler');

const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_MULTIPART_BODY_BYTES = MAX_PROFILE_IMAGE_BYTES + 64 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const EXTENSION_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
};
const GRIDFS_BUCKET_NAME = 'profile_images';

const isCloudinaryConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

const getGridFsBucket = () => {
  if (!mongoose.connection?.db) {
    const err = new Error('Database connection is not ready for image storage');
    err.statusCode = 503;
    throw err;
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: GRIDFS_BUCKET_NAME
  });
};

const detectImageFormatFromBytes = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG / JPG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WEBP: "RIFF" at 0..3 and "WEBP" at 8..11
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
};

/**
 * Parses a multipart/form-data request safely in memory (max 5 MB image) without temporary disk writes.
 */
const parseProfileImageMultipart = (req, res, next) => {
  const contentType = String(req.headers['content-type'] || '');
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!contentType.toLowerCase().includes('multipart/form-data') || !boundaryMatch) {
    return sendError(res, 400, 'Invalid request content type. Expected multipart/form-data.');
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength && contentLength > MAX_MULTIPART_BODY_BYTES) {
    return sendError(res, 413, 'Profile image size exceeds the maximum limit of 5 MB');
  }

  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const boundaryDelimiter = Buffer.from(`--${boundary}`, 'latin1');
  const headerSeparator = Buffer.from('\r\n\r\n', 'latin1');

  const chunks = [];
  let totalBytes = 0;
  let abortedForSize = false;

  req.on('data', (chunk) => {
    if (abortedForSize) return;
    totalBytes += chunk.length;
    if (totalBytes > MAX_MULTIPART_BODY_BYTES) {
      abortedForSize = true;
      chunks.length = 0;
      req.pause();
      return sendError(res, 413, 'Profile image size exceeds the maximum limit of 5 MB');
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    if (abortedForSize) return;
    try {
      const bodyBuffer = Buffer.concat(chunks);
      let cursor = bodyBuffer.indexOf(boundaryDelimiter);
      let extractedFile = null;

      while (cursor !== -1) {
        const partStart = cursor + boundaryDelimiter.length;
        // Final closing boundary "--boundary--"
        if (bodyBuffer.slice(partStart, partStart + 2).toString('latin1') === '--') {
          break;
        }

        const nextBoundary = bodyBuffer.indexOf(boundaryDelimiter, partStart);
        if (nextBoundary === -1) break;

        let partSliceStart = partStart;
        if (bodyBuffer[partSliceStart] === 0x0d && bodyBuffer[partSliceStart + 1] === 0x0a) {
          partSliceStart += 2;
        }

        const headerEndOffset = bodyBuffer.indexOf(headerSeparator, partSliceStart);
        if (headerEndOffset !== -1 && headerEndOffset < nextBoundary) {
          const headersText = bodyBuffer.slice(partSliceStart, headerEndOffset).toString('latin1');
          const contentStart = headerEndOffset + headerSeparator.length;
          let contentEnd = nextBoundary;
          if (bodyBuffer[contentEnd - 2] === 0x0d && bodyBuffer[contentEnd - 1] === 0x0a) {
            contentEnd -= 2;
          }

          const dispositionMatch = headersText.match(
            /Content-Disposition:\s*form-data;\s*([^;\r\n]+(?:;\s*[^;\r\n]+)*)/i
          );
          const filenameMatch = headersText.match(/filename="([^"]*)"/i);
          const fieldNameMatch = headersText.match(/name="([^"]*)"/i);
          const partTypeMatch = headersText.match(/Content-Type:\s*([^\r\n;]+)/i);

          if (dispositionMatch && filenameMatch) {
            const fieldName = fieldNameMatch ? fieldNameMatch[1] : '';
            const safeOriginalName = path.basename(filenameMatch[1] || '').trim();
            const fileBuffer = bodyBuffer.slice(contentStart, Math.max(contentStart, contentEnd));
            const mimeType = (partTypeMatch ? partTypeMatch[1] : '').trim().toLowerCase();

            if (!extractedFile || fieldName === 'image' || fieldName === 'profileImage') {
              extractedFile = {
                fieldName,
                originalName: safeOriginalName,
                mimeType,
                buffer: fileBuffer,
                size: fileBuffer.length
              };
            }
          }
        }

        cursor = nextBoundary;
      }

      if (!extractedFile) {
        return sendError(res, 400, 'Please attach an image file to upload');
      }

      req.uploadedProfileImage = extractedFile;
      return next();
    } catch (parseErr) {
      return sendError(res, 400, 'Unable to parse uploaded image data');
    }
  });

  req.on('error', () => {
    if (!abortedForSize && !res.headersSent) {
      return sendError(res, 400, 'Upload stream interrupted');
    }
  });
};

const validateUploadedImageBuffer = (uploadedFile) => {
  if (!uploadedFile || !Buffer.isBuffer(uploadedFile.buffer) || uploadedFile.buffer.length === 0) {
    return { error: 'Please select a valid image file to upload' };
  }

  if (uploadedFile.buffer.length > MAX_PROFILE_IMAGE_BYTES) {
    return { error: 'Profile image cannot exceed 5 MB' };
  }

  const safeName = path.basename(uploadedFile.originalName || '');
  const ext = path.extname(safeName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { error: 'Unsupported file extension. Allowed formats: JPG, JPEG, PNG, WEBP' };
  }

  const rawMime = String(uploadedFile.mimeType || '').toLowerCase().trim();
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    return { error: 'Unsupported file type. Only JPG, JPEG, PNG, and WEBP images are allowed' };
  }

  const detectedMime = detectImageFormatFromBytes(uploadedFile.buffer);
  if (!detectedMime) {
    return { error: 'Invalid image content. File does not match a valid JPG, PNG, or WEBP image' };
  }

  if (detectedMime !== normalizedMime || EXTENSION_TO_MIME[ext] !== detectedMime) {
    return { error: 'File extension and actual image content do not match' };
  }

  return {
    error: null,
    mimeType: detectedMime,
    extension: ext,
    safeName
  };
};

const uploadToCloudinary = async ({ buffer, mimeType, ownerId, role }) => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = process.env.CLOUDINARY_FOLDER || 'flareminds_crm/profile_images';
  const publicId = `${role}_${ownerId}_${timestamp}`;

  const signatureBase = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(signatureBase).digest('hex');

  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), `${publicId}`);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('signature', signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: 'POST',
    body: form
  });
  const payload = await response.json();
  if (!response.ok || !payload.secure_url) {
    const err = new Error(payload?.error?.message || 'Cloudinary image upload failed');
    err.statusCode = 502;
    throw err;
  }

  return {
    storage: 'cloudinary',
    url: payload.secure_url,
    publicId: `cloudinary:${payload.public_id}`
  };
};

const deleteFromCloudinary = async (rawPublicId) => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const timestamp = Math.floor(Date.now() / 1000);

  const signatureBase = `public_id=${rawPublicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(signatureBase).digest('hex');

  const form = new FormData();
  form.append('public_id', rawPublicId);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);

  await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
    method: 'POST',
    body: form
  });
};

const saveProfileImage = async ({ buffer, mimeType, originalName, ownerId, role }) => {
  if (isCloudinaryConfigured()) {
    return uploadToCloudinary({ buffer, mimeType, ownerId, role });
  }

  const bucket = getGridFsBucket();
  const safeFileName = `${role}_${ownerId}_${Date.now()}${path.extname(path.basename(originalName || '')).toLowerCase()}`;

  const fileId = await new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(safeFileName, {
      contentType: mimeType,
      metadata: {
        ownerId: String(ownerId),
        role: String(role),
        size: buffer.length
      }
    });

    uploadStream.on('error', reject);
    uploadStream.on('finish', () => resolve(uploadStream.id.toString()));
    uploadStream.end(buffer);
  });

  return {
    storage: 'gridfs',
    url: `/api/auth/profile-images/${fileId}`,
    publicId: `gridfs:${fileId}`
  };
};

const deleteStoredProfileImage = async (storedPublicId) => {
  if (!storedPublicId || typeof storedPublicId !== 'string') return;
  try {
    if (storedPublicId.startsWith('gridfs:')) {
      const id = storedPublicId.slice('gridfs:'.length);
      if (!mongoose.Types.ObjectId.isValid(id)) return;
      const bucket = getGridFsBucket();
      await bucket.delete(new mongoose.Types.ObjectId(id));
      return;
    }

    if (storedPublicId.startsWith('cloudinary:') && isCloudinaryConfigured()) {
      const rawId = storedPublicId.slice('cloudinary:'.length);
      if (rawId) {
        await deleteFromCloudinary(rawId);
      }
    }
  } catch {
    // Non-fatal cleanup if legacy/missing blob no longer exists
  }
};

const openGridFsImageStream = async (fileId) => {
  if (!fileId || !mongoose.Types.ObjectId.isValid(fileId)) {
    return null;
  }
  const bucket = getGridFsBucket();
  const objectId = new mongoose.Types.ObjectId(fileId);
  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (!files || files.length === 0) {
    return null;
  }
  const fileDoc = files[0];
  const stream = bucket.openDownloadStream(objectId);
  return { fileDoc, stream };
};

module.exports = {
  MAX_PROFILE_IMAGE_BYTES,
  ALLOWED_MIME_TYPES,
  parseProfileImageMultipart,
  validateUploadedImageBuffer,
  saveProfileImage,
  deleteStoredProfileImage,
  openGridFsImageStream
};
