import mongoose from "mongoose";
import { z } from "zod";

// Models
import Products from "../../models/product.model.js";
import Categories from "../../models/category.model.js";

// Utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import generateSlug from "../../utils/generateSlug.js";

// Validation
const productSchema = z.object({
    name: z.string()
        .trim()
        .min(2, "Product name must be at least 2 characters")
        .max(150, "Product name cannot exceed 150 characters"),

    description: z.string()
        .trim()
        .min(10, "Description must be at least 10 characters"),

    brand: z.string()
        .trim()
        .min(2, "Brand name is required"),

    category: z.string()
        .refine(
            (value) => mongoose.Types.ObjectId.isValid(value),
            "Invalid category ID"
        ),

    subCategory: z.string().trim().optional().default(""),

    images: z.array(
        z.object({
            url: z.string().url("Invalid image URL"),
            alt: z.string().optional().default("")
        })
    ).min(1, "At least one product image is required"),

    price: z.coerce.number()
        .min(0, "Price cannot be negative"),

    discountPrice: z.preprocess(
        (value) => value === "" || value === null ? null : value,
        z.coerce.number().min(0, "Discount price cannot be negative").nullable()
    ).optional().default(null),

    stock: z.coerce.number()
        .int("Stock must be an integer")
        .min(0, "Stock cannot be negative"),

    specifications: z.any().optional().default({}),

    warranty: z.string()
        .trim()
        .optional()
        .default("No Warranty"),

    highlights: z.array(z.string().trim()).optional().default([]),

    tags: z.array(z.string().trim().toLowerCase()).optional().default([]),

    isFeatured: z.boolean().optional().default(false),

    isActive: z.boolean().optional().default(true)
});

// Generate unique slug
const createUniqueSlug = async (name, excludeId = null) => {
    const baseSlug = generateSlug(name);

    if (!baseSlug) {
        throw new AppError("Invalid product name for slug generation", 400);
    }

    let slug = baseSlug;
    let count = 1;

    while (true) {
        const filter = { slug };

        if (excludeId) {
            filter._id = { $ne: excludeId };
        }

        const existingProduct = await Products.exists(filter);

        if (!existingProduct) break;

        slug = `${baseSlug}-${count}`;
        count++;
    }

    return slug;
};

// Add product
export const addProduct = asyncHandler(async (req, res) => {
    const validation = productSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const data = validation.data;

    // Check category
    const categoryExists = await Categories.findById(data.category);

    if (!categoryExists) {
        throw new AppError("Category not found", 404);
    }

    // Generate unique slug
    const slug = await createUniqueSlug(data.name);

    const product = await Products.create({
        ...data,
        slug
    });

    res.status(201).json({
        success: true,
        message: "Product created successfully",
        result: product
    });
});

// Get all products
export const getAllProducts = asyncHandler(async (req, res) => {
    const {
        search = "",
        status = "",
        category = "",
        brand = "",
        featured = "",
        minPrice,
        maxPrice,
        sort = "newest",
        page = 1,
        limit = 10
    } = req.query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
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
            { slug: searchRegex }
        ];
    }

    // Status filter
    if (status === "active") {
        filter.isActive = true;
    } else if (status === "inactive") {
        filter.isActive = false;
    }

    // Category filter
    if (category && mongoose.Types.ObjectId.isValid(category)) {
        filter.category = category;
    }

    // Brand filter
    if (brand.trim()) {
        filter.brand = new RegExp(
            `^${brand.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
            "i"
        );
    }

    // Featured filter
    if (featured === "true") {
        filter.isFeatured = true;
    } else if (featured === "false") {
        filter.isFeatured = false;
    }

    // Price filter
    if (minPrice !== undefined || maxPrice !== undefined) {
        filter.price = {};

        if (minPrice !== undefined && Number.isFinite(Number(minPrice))) {
            filter.price.$gte = Number(minPrice);
        }

        if (maxPrice !== undefined && Number.isFinite(Number(maxPrice))) {
            filter.price.$lte = Number(maxPrice);
        }
    }

    // Sorting
    const sortOptions = {
        newest: { createdAt: -1 },
        oldest: { createdAt: 1 },
        "price-low": { price: 1 },
        "price-high": { price: -1 },
        "name-asc": { name: 1 },
        "name-desc": { name: -1 }
    };

    const sortBy = sortOptions[sort] || sortOptions.newest;

    const [products, total] = await Promise.all([
        Products.find(filter)
            .populate("category", "name slug")
            .sort(sortBy)
            .skip(skip)
            .limit(pageSize)
            .lean(),

        Products.countDocuments(filter)
    ]);

    res.status(200).json({
        success: true,
        message: "Products fetched successfully",
        result: {
            products,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            pageSize
        }
    });
});

// Get single product
export const getProduct = asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError("Invalid product ID", 400);
    }

    const product = await Products.findById(id)
        .populate("category", "name slug");

    if (!product) {
        throw new AppError("Product not found", 404);
    }

    res.status(200).json({
        success: true,
        message: "Product fetched successfully",
        result: product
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

    const updateSchema = productSchema.partial();

    const validation = updateSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(
            validation.error.issues[0].message,
            400
        );
    }

    const data = validation.data;

    if (Object.keys(data).length === 0) {
        throw new AppError("Please provide at least one field to update", 400);
    }

    // Validate category if changed
    if (data.category) {
        const categoryExists = await Categories.findById(data.category);

        if (!categoryExists) {
            throw new AppError("Category not found", 404);
        }
    }

    // Regenerate slug if product name changes
    if (data.name && data.name !== product.name) {
        data.slug = await createUniqueSlug(data.name, id);
    }

    Object.assign(product, data);

    await product.save();

    res.status(200).json({
        success: true,
        message: "Product updated successfully",
        result: product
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
        message: "Product deleted successfully"
    });
});