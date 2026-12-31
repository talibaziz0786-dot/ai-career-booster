import { v2 as cloudinary } from "cloudinary";
import { randomUUID } from "node:crypto";
import path from "node:path";

export function templateStorageConfigured(): boolean {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

export async function uploadTemplate(file: Express.Multer.File): Promise<string> {
  if (!templateStorageConfigured()) throw new Error("Template storage is not configured.");
  const extension = path.extname(file.originalname).toLowerCase();
  if (![".pdf", ".docx"].includes(extension)) throw new Error("Unsupported template format.");
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      resource_type: "raw",
      public_id: "careerboost/templates/" + randomUUID() + extension,
    }, (error, result) => {
      if (error || !result?.secure_url) { reject(new Error("Template upload failed.")); return; }
      resolve(result.secure_url);
    });
    stream.end(file.buffer);
  });
}
