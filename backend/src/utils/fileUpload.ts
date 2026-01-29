import cloudinary from '../config/cloudinary';
import { Readable } from 'stream';

export interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
}

export type CloudinaryUploadOptions = {
  /**
   * Cloudinary folder (ignored if publicId includes a path like "sms/items/foo")
   */
  folder?: string;

  /**
   * Provide a stable public_id to enable overwrite (can include folders via slashes)
   * Example: "sms/items/item-123"
   */
  publicId?: string;

  /**
   * When true and publicId is provided, Cloudinary will overwrite the existing asset
   */
  overwrite?: boolean;

  /**
   * Defaults to "image"
   * Kept here in case you later support PDFs etc.
   */
  resourceType?: 'image' | 'raw' | 'video';
};

/**
 * Uploads an image buffer to Cloudinary
 */
export const uploadToCloudinary = (
  buffer: Buffer,
  options: CloudinaryUploadOptions = {}
): Promise<CloudinaryUploadResult> => {
  return new Promise((resolve, reject) => {
    const {
      folder = 'sms/items',
      publicId,
      overwrite,
      resourceType = 'image',
    } = options;

    // If publicId includes folders (e.g. "sms/items/snacks/simba_chips"), don't also pass `folder`
    // otherwise Cloudinary can nest folders unexpectedly.
    const hasPathInPublicId = typeof publicId === 'string' && publicId.includes('/');

    // If a publicId is provided and overwrite isn't explicitly set, default overwrite to true
    const shouldOverwrite = publicId ? (overwrite ?? true) : false;

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        ...(hasPathInPublicId ? {} : { folder }),
        ...(publicId ? { public_id: publicId } : {}),
        ...(publicId ? { overwrite: shouldOverwrite } : {}),
        ...(publicId ? { invalidate: true } : {}),

        // Important to avoid Cloudinary appending random unique suffixes
        ...(publicId
          ? {
              unique_filename: false,
              use_filename: false,
            }
          : {}),

        resource_type: resourceType,
      },
      (error: any, result: any) => {
        if (error) return reject(error);
        if (!result) return reject(new Error('Upload failed: no result'));

        resolve({
          secure_url: result.secure_url,
          public_id: result.public_id,
        });
      }
    );

    Readable.from(buffer).pipe(uploadStream);
  });
};

export const deleteFromCloudinary = async (publicId: string): Promise<void> => {
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (error) {
    console.error('Failed to delete image from Cloudinary:', error);
    // Non-fatal; orphaned images can be cleaned in Cloudinary dashboard if needed
  }
};