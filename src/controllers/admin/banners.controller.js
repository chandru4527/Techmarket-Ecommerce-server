import mongoose from "mongoose";
import { z } from "zod";

// Models
import Banners from "../../models/banners.model.js";

// Utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";

// Validation fields
const bannerFields = {
    image: z.string()
        .trim()
        .url("Please provide a valid banner image URL."),

    title: z.string()
        .trim()
        .min(3, "Title must be at least 3 characters.")
        .max(150, "Title cannot exceed 150 characters."),

    description: z.string()
        .trim()
        .min(10, "Description must be at least 10 characters.")
        .max(500, "Description cannot exceed 500 characters."),

    link: z.string()
        .trim()
        .min(1, "Banner link is required.")
        .default("/shop"),

    order: z.coerce.number()
        .int("Order must be an integer.")
        .min(0, "Order cannot be negative.")
        .default(0),

    isActive: z.boolean().default(true),
};

// Create schema
const createBannerSchema = z.object(bannerFields);

// Update schema
const updateBannerSchema = z.object({
    image: bannerFields.image.optional(),
    title: bannerFields.title.optional(),
    description: bannerFields.description.optional(),
    link: bannerFields.link.optional(),
    order: z.coerce.number()
        .int("Order must be an integer.")
        .min(0, "Order cannot be negative.")
        .optional(),
    isActive: z.boolean().optional(),
}).strict();

// Validate banner ID
const validateBannerId = (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError("Invalid banner ID.", 400);
    }
};

// Create banner
export const createBanner = asyncHandler(async (req, res) => {
    const validation = createBannerSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const banner = await Banners.create(validation.data);

    res.status(201).json({
        success: true,
        message: "Banner created successfully.",
        result: { banner },
    });
});

// Get all banners
export const getBanners = asyncHandler(async (req, res) => {
    const { search = "", status = "", page = 1, limit = 10, } = req.query;

    const filter = {};

    if (search.trim()) {
        const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        filter.title = {
            $regex: escapedSearch,
            $options: "i",
        };
    }

    if (status === "active") filter.isActive = true;
    if (status === "inactive") filter.isActive = false;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const [banners, totalBanners] = await Promise.all([
        Banners.find(filter)
            .sort({ order: 1, createdAt: -1 })
            .skip(skip)
            .limit(pageSize),

        Banners.countDocuments(filter),
    ]);

    res.status(200).json({
        success: true,
        message: "Banners fetched successfully.",
        result: {
            banners,
            totalBanners,
            currentPage,
            totalPages: Math.ceil(totalBanners / pageSize),
            limit: pageSize,
        },
    });
});

// Update banner
export const updateBanner = asyncHandler(async (req, res) => {
    const { id } = req.params;

    validateBannerId(id);

    const validation = updateBannerSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    if (Object.keys(validation.data).length === 0) {
        throw new AppError("Please provide at least one field to update.", 400);
    }

    const banner = await Banners.findByIdAndUpdate(
        id,
        validation.data,
        {
            new: true,
            runValidators: true,
        }
    );

    if (!banner) {
        throw new AppError("Banner not found.", 404);
    }

    res.status(200).json({
        success: true,
        message: "Banner updated successfully.",
        result: { banner },
    });
});

// Delete banner
export const deleteBanner = asyncHandler(async (req, res) => {
    const { id } = req.params;

    validateBannerId(id);

    const banner = await Banners.findByIdAndDelete(id);

    if (!banner) {
        throw new AppError("Banner not found.", 404);
    }

    res.status(200).json({
        success: true,
        message: "Banner deleted successfully.",
        result: { banner },
    });
});

// Get active banners
export const getActiveBanners = asyncHandler(async (req, res) => {
    const banners = await Banners.find({ isActive: true })
        .sort({ order: 1, createdAt: -1 })
        .select("image title description link order");

    res.status(200).json({
        success: true,
        message: "Active banners fetched successfully.",
        result: {
            banners,
            total: banners.length,
        },
    });
});