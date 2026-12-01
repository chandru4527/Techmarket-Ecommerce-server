import mongoose from "mongoose";
import { z } from "zod";

// Models
import Categories from "../../models/category.model.js";
import Products from "../../models/product.model.js";

// Utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import generateSlug from "../../utils/generateSlug.js";

// Validation
const categorySchema = z.object({
    name: z.string()
        .trim()
        .min(2, "Category name must be at least 2 characters")
        .max(50, "Category name cannot exceed 50 characters"),

    description: z.string()
        .trim()
        .min(1, "Description is required")
        .max(500, "Description cannot exceed 500 characters"),

    order: z.number()
        .int("Order must be an integer")
        .min(1, "Order must be at least 1"),

    isActive: z.boolean().default(true)
});

// Add Category
export const addCategory = asyncHandler(async (req, res) => {
    const validation = categorySchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const { name, description, order, isActive } = validation.data;

    const slug = generateSlug(name);

    // Check duplicate category
    const existingCategory = await Categories.findOne({
        $or: [
            { name: { $regex: `^${name}$`, $options: "i" } },
            { slug }
        ]
    });

    if (existingCategory) {
        throw new AppError("Category already exists", 409);
    }

    const category = await Categories.create({
        name,
        slug,
        description,
        order,
        isActive
    });

    res.status(201).json({
        success: true,
        message: "Category created successfully",
        result: category
    });
});

// Get All Categories
export const getAllCategories = asyncHandler(async (req, res) => {
    const { search, status, page = 1, limit = 10 } = req.query;

    const filter = {};

    // Search by category name
    if (search) {
        filter.name = { $regex: search, $options: "i" };
    }

    // Filter by status
    if (status === "active") filter.isActive = true;
    if (status === "inactive") filter.isActive = false;

    // Pagination
    const skip = (Number(page) - 1) * Number(limit);

    const [categories, total] = await Promise.all([
        Categories.find(filter)
            .sort({ order: 1, createdAt: -1 })
            .skip(skip)
            .limit(Number(limit)),
        Categories.countDocuments(filter),
    ]);

    res.status(200).json({
        success: true,
        message: "Categories fetched successfully",
        result: {
            categories,
            total,
            page: Number(page),
            limit: Number(limit),
            totalPages: Math.ceil(total / Number(limit)),
        },
    });
});

// Update Category
export const updateCategory = asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError("Invalid category ID", 400);
    }

    const validation = categorySchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const { name, description, order, isActive } = validation.data;

    const category = await Categories.findById(id);

    if (!category) {
        throw new AppError("Category not found", 404);
    }

    const slug = generateSlug(name);

    // Check duplicate category
    const existingCategory = await Categories.findOne({
        _id: { $ne: id },
        $or: [
            { name: { $regex: `^${name}$`, $options: "i" } },
            { slug }
        ]
    });

    if (existingCategory) {
        throw new AppError("Category name already exists", 409);
    }

    category.name = name;
    category.slug = slug;
    category.description = description;
    category.order = order;
    category.isActive = isActive;

    await category.save();

    res.status(200).json({
        success: true,
        message: "Category updated successfully",
        result: category
    });
});

// Delete Category (Permanent Delete)
export const deleteCategory = asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError("Invalid category ID", 400);
    }

    const category = await Categories.findById(id);

    if (!category) {
        throw new AppError("Category not found", 404);
    }

    const productExists = await Products.exists({
        category: id
    });

    if (productExists) {
        throw new AppError(
            "Cannot delete category because products are associated with it",
            400
        );
    }

    await Categories.findByIdAndDelete(id);

    res.status(200).json({
        success: true,
        message: "Category deleted successfully"
    });
});