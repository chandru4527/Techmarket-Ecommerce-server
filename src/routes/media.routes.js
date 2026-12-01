import express from "express";
import multer from "multer";

import { authMiddleware } from "../middleware/auth.middleware.js";
import { uploadMedia } from "../controllers/media.controller.js";

const router = express.Router();

const storage = multer.memoryStorage();

const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

const upload = multer({
    storage,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 10,
    },
    fileFilter: (req, file, callback) => {
        if (allowedTypes.includes(file.mimetype)) {
            return callback(null, true);
        }

        callback(new Error("Only JPG, PNG, and WebP images are allowed"));
    },
});

router.use(authMiddleware);

// Single image upload
router.route("/upload").post(upload.single("file"), uploadMedia);

// Multiple image upload
router.route("/upload-multiple").post(upload.array("files", 10), uploadMedia);

export default router;