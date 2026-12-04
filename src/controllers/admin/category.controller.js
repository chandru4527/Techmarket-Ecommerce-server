import mongoose from "mongoose";
import { z } from "zod";

// Models
import Categories from "../../models/category.model.js";
import Products from "../../models/product.model.js";

// Utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import generateSlug from "../../utils/generateSlug.js";

// Validation Schemas
const createCategorySchema = z.object({
    name: z.string()
        .trim()
        .min(2, "Category name must be at least 2 characters")
        .max(50, "Category name cannot exceed 50 characters"),

    description: z.string()
        .trim()
        .max(500, "Description cannot exceed 500 characters")
        .default(""),

    order: z.coerce.number()
        .int("Order must be an integer")
        .min(0, "Order cannot be negative")
        .default(0),

    isActive: z.boolean().default(true),
});

const updateCategorySchema = z.object({
    name: z.string()
        .trim()
        .min(2, "Category name must be at least 2 characters")
        .max(50, "Category name cannot exceed 50 characters")
        .optional(),

    description: z.string()
        .trim()
        .max(500, "Description cannot exceed 500 characters")
        .optional(),

    order: z.coerce.number()
        .int("Order must be an integer")
        .min(0, "Order cannot be negative")
        .optional(),

    isActive: z.boolean().optional(),
}).strict();

// Validate Category ID
const validateCategoryId = (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError("Invalid category ID", 400);
    }
};

// Check Duplicate Category
const checkDuplicateCategory = async (name, slug, excludeId = null) => {
    const filter = {
        $or: [
            { name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } },
            { slug },
        ],
    };

    if (excludeId) {
        filter._id = { $ne: excludeId };
    }

    const existingCategory = await Categories.findOne(filter);

    if (existingCategory) {
        throw new AppError("Category name already exists", 409);
    }
};

// Add Category
export const addCategory = asyncHandler(async (req, res) => {
    const validation = createCategorySchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const { name, description, order, isActive } = validation.data;

    const slug = generateSlug(name);

    await checkDuplicateCategory(name, slug);

    const category = await Categories.create({
        name,
        slug,
        description,
        order,
        isActive,
    });

    return res.status(201).json({
        success: true,
        message: "Category created successfully",
        result: category,
    });
});

// Get All Categories
export const getAllCategories = asyncHandler(async (req, res) => {
    const { search = "", status = "", page = 1, limit = 10, } = req.query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));

    const filter = {};

    // Search
    if (search.trim()) {
        filter.name = {
            $regex: search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            $options: "i",
        };
    }

    // Status Filter
    if (status === "active") {
        filter.isActive = true;
    } else if (status === "inactive") {
        filter.isActive = false;
    }

    const skip = (currentPage - 1) * pageSize;

    const [categories, total] = await Promise.all([
        Categories.find(filter)
            .sort({ order: 1, createdAt: -1 })
            .skip(skip)
            .limit(pageSize),

        Categories.countDocuments(filter),
    ]);

    return res.status(200).json({
        success: true,
        message: "Categories fetched successfully",
        result: {
            categories,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            limit: pageSize,
        },
    });
});

// Update Category
export const updateCategory = asyncHandler(async (req, res) => {
    const { id } = req.params;

    validateCategoryId(id);

    const validation = updateCategorySchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const updates = validation.data;

    if (!Object.keys(updates).length) {
        throw new AppError("Please provide at least one field to update", 400);
    }

    const category = await Categories.findById(id);

    if (!category) {
        throw new AppError("Category not found", 404);
    }

    // Update name and slug
    if (updates.name !== undefined) {
        const slug = generateSlug(updates.name);

        await checkDuplicateCategory(updates.name, slug, id);

        category.name = updates.name;
        category.slug = slug;
    }

    // Update other fields
    if (updates.description !== undefined) {
        category.description = updates.description;
    }

    if (updates.order !== undefined) {
        category.order = updates.order;
    }

    if (updates.isActive !== undefined) {
        category.isActive = updates.isActive;
    }

    await category.save();

    return res.status(200).json({
        success: true,
        message: "Category updated successfully",
        result: category,
    });
});

// Delete Category
export const deleteCategory = asyncHandler(async (req, res) => {
    const { id } = req.params;

    validateCategoryId(id);

    const category = await Categories.findById(id);

    if (!category) {
        throw new AppError("Category not found", 404);
    }

    // Check Associated Products
    const productExists = await Products.exists({
        category: id,
    });

    if (productExists) {
        throw new AppError(
            "Cannot delete category because products are associated with it",
            400
        );
    }

    await Categories.findByIdAndDelete(id);

    return res.status(200).json({
        success: true,
        message: "Category deleted successfully",
    });
});

