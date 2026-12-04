// configs
import cloudinary from "../config/cloudinary.js";

// utils
import asyncHandler from "../utils/asyncHandler.js";
import AppError from "../utils/AppError.js";

const uploadToCloudinary = (file) => {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            {
                folder: "Teckmarket/uploads",
                resource_type: "image",
            },
            (error, result) => {
                if (error) return reject(error);
                resolve(result);
            }
        );

        stream.end(file.buffer);
    });
};

export const uploadMedia = asyncHandler(async (req, res) => {
    let files = [];

    if (req.file) {
        files = [req.file];
    } else if (Array.isArray(req.files)) {
        files = req.files;
    } else if (req.files && typeof req.files === "object") {
        files = Object.values(req.files).flat();
    }

    if (!files.length) {
        throw new AppError("No files uploaded", 400);
    }

    const results = await Promise.all(
        files.map(async (file) => {
            const result = await uploadToCloudinary(file);

            return {
                url: result.secure_url,
                publicId: result.public_id,
            };
        })
    );

    return res.status(200).json({
        success: true,
        message: "Media uploaded successfully",
        result: req.file || !Array.isArray(req.files) ? results[0] : results,
    });
});