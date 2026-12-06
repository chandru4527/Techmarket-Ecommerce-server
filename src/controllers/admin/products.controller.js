import mongoose from "mongoose";
import { z } from "zod";

// Models
import Products from "../../models/product.model.js";
import Categories from "../../models/category.model.js";

// Utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import generateSlug from "../../utils/generateSlug.js";

// Common validation fields
const productFields = {
    name: z.string().trim().min(3, "Product name must be at least 3 characters").max(150, "Product name cannot exceed 150 characters"),
    brand: z.string().trim().min(1, "Brand is required"),
    category: z.string().refine(
        (value) => mongoose.Types.ObjectId.isValid(value),
        "Invalid category ID"
    ),
    subCategory: z.string().trim().optional().default(""),
    description: z.string().trim().min(20, "Description must be at least 20 characters"),
    images: z.array(
        z.object({
            url: z.string().url("Invalid image URL"),
            alt: z.string().optional().default(""),
        })
    ).min(1, "At least one product image is required").max(4, "Maximum 4 images are allowed"),
    price: z.coerce.number().min(0, "Price cannot be negative"),
    discountPrice: z.preprocess(
        (value) => value === "" || value === null || value === undefined
            ? null
            : Number(value),
        z.number().positive("Discount price must be greater than 0").nullable()
    ),
    stock: z.coerce.number().int("Stock must be a whole number").min(0, "Stock cannot be negative"),
    specifications: z.record(z.string(), z.record(z.string(), z.string())).optional().default({}),
    warranty: z.string().trim().optional().default("6 Month Warranty"),
    highlights: z.array(z.string().trim()).optional().default([]),
    tags: z.array(z.string().trim().toLowerCase()).optional().default([]),
    isFeatured: z.boolean().optional().default(false),
    isActive: z.boolean().optional().default(true),
};

// Create product validation
const createProductSchema = z.object(productFields).superRefine((data, ctx) => {
    if (data.discountPrice !== null && data.discountPrice >= data.price) {
        ctx.addIssue({
            code: "custom",
            path: ["discountPrice"],
            message: "Discount price must be less than regular price",
        });
    }
});

// Update product validation
const updateProductSchema = z.object(productFields).partial();

// Generate unique slug
const createUniqueSlug = async (name, excludeId = null) => {
    const baseSlug = generateSlug(name);
    let slug = baseSlug;
    let count = 1;

    while (true) {
        const filter = { slug };

        if (excludeId) {
            filter._id = { $ne: excludeId };
        }

        const exists = await Products.exists(filter);

        if (!exists) break;

        slug = `${baseSlug}-${count}`;
        count++;
    }

    return slug;
};

// Validate category
const validateCategory = async (categoryId) => {
    const category = await Categories.findById(categoryId);

    if (!category) {
        throw new AppError("Selected category does not exist", 404);
    }

    return category;
};

// Add product
export const addProduct = asyncHandler(async (req, res) => {
    const validation = createProductSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const productData = validation.data;

    await validateCategory(productData.category);

    productData.slug = await createUniqueSlug(productData.name);

    const product = await Products.create(productData);

    res.status(201).json({
        success: true,
        message: "Product created successfully",
        result: product,
    });
});

// Get all products
export const getAllProducts = asyncHandler(async (req, res) => {
    const { search = "", status = "", category = "", brand = "", page = 1, limit = 10, } = req.query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.max(1, Math.min(100, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter = {};

    // Search
    if (search.trim()) {
        const searchRegex = new RegExp(
            search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            "i"
        );

        filter.$or = [
            { name: searchRegex },
            { brand: searchRegex },
            { description: searchRegex },
            { tags: searchRegex },
            { slug: searchRegex },
        ];
    }

    // Status
    if (status === "active") {
        filter.isActive = true;
    } else if (status === "inactive") {
        filter.isActive = false;
    }

    // Category
    if (category) {
        if (!mongoose.Types.ObjectId.isValid(category)) {
            throw new AppError("Invalid category ID", 400);
        }

        filter.category = category;
    }

    // Brand
    if (brand.trim()) {
        filter.brand = {
            $regex: `^${brand.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
            $options: "i",
        };
    }

    const [products, total] = await Promise.all([
        Products.find(filter)
            .populate("category", "name slug")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(pageSize)
            .lean(),
        Products.countDocuments(filter),
    ]);

    res.status(200).json({
        success: true,
        message: "Products fetched successfully",
        result: {
            products,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            pageSize,
        },
    });
});

// Update product
export const updateProduct = asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError("Invalid product ID", 400);
    }

    const product = await Products.findById(id);

    if (!product) {
        throw new AppError("Product not found", 404);
    }

    const validation = updateProductSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const updates = validation.data;

    if (Object.keys(updates).length === 0) {
        throw new AppError("Please provide at least one field to update", 400);
    }

    // Validate category
    if (updates.category) {
        await validateCategory(updates.category);
    }

    // Validate final price and discount price
    const finalPrice = updates.price ?? product.price;

    const finalDiscountPrice = updates.discountPrice !== undefined
        ? updates.discountPrice
        : product.discountPrice;

    if (
        finalDiscountPrice !== null &&
        finalDiscountPrice !== undefined &&
        finalDiscountPrice >= finalPrice
    ) {
        throw new AppError(
            "Discount price must be less than regular price",
            400
        );
    }

    // Generate new slug when name changes
    if (updates.name && updates.name !== product.name) {
        updates.slug = await createUniqueSlug(updates.name, id);
    }

    Object.assign(product, updates);

    if (updates.specifications !== undefined) {
        product.markModified("specifications");
    }

    await product.save();

    res.status(200).json({
        success: true,
        message: "Product updated successfully",
        result: product,
    });
});

// Delete product
export const deleteProduct = asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError("Invalid product ID", 400);
    }

    const product = await Products.findById(id);

    if (!product) {
        throw new AppError("Product not found", 404);
    }

    await Products.findByIdAndDelete(id);

    res.status(200).json({
        success: true,
        message: "Product deleted successfully",
    });
});