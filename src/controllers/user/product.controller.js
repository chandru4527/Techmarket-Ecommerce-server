import mongoose from "mongoose";

// models
import Products from "../../models/product.model.js";
import Category from "../../models/category.model.js";

// utils
import AppError from "../../utils/AppError.js";
import asyncHandler from "../../utils/asyncHandler.js";

// Get All Active Products
export const getAllProducts = asyncHandler(async (req, res) => {
    const {
        search = "",
        category = "",
        brand = "",
        minPrice,
        maxPrice,
        sort = "",
        inStock = "",
        page = 1,
        limit = 12
    } = req.query;

    const filter = {
        isActive: true
    };

    // Search by product name
    if (search.trim()) {
        const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        filter.name = {
            $regex: escapedSearch,
            $options: "i"
        };
    }

    // Category filter
    if (category) {
        let categoryData;

        if (mongoose.Types.ObjectId.isValid(category)) {
            categoryData = await Category.findOne({
                _id: category,
                isActive: true
            }).select("_id");
        } else {
            categoryData = await Category.findOne({
                slug: category,
                isActive: true
            }).select("_id");
        }

        if (!categoryData) {
            return res.status(200).json({
                success: true,
                message: "Products fetched successfully.",
                result: {
                    products: [],
                    totalProducts: 0,
                    currentPage: Math.max(1, Number(page) || 1),
                    totalPages: 0,
                    limit: Math.min(100, Math.max(1, Number(limit) || 12))
                }
            });
        }

        filter.category = categoryData._id;
    } else {
        // Only products from active categories
        const activeCategories = await Category.find({
            isActive: true
        }).distinct("_id");

        filter.category = { $in: activeCategories };
    }

    // Brand Search
    if (brand.trim()) {
        const escapedBrand = brand.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        filter.brand = {
            $regex: escapedBrand,
            $options: "i"
        };
    }

    // Price Range
    if (minPrice !== undefined || maxPrice !== undefined) {
        const min = minPrice !== undefined ? Number(minPrice) : undefined;
        const max = maxPrice !== undefined ? Number(maxPrice) : undefined;

        if (
            (min !== undefined && (!Number.isFinite(min) || min < 0)) ||
            (max !== undefined && (!Number.isFinite(max) || max < 0)) ||
            (min !== undefined && max !== undefined && min > max)
        ) {
            throw new AppError("Invalid price range.", 400);
        }

        filter.price = {};

        if (min !== undefined) filter.price.$gte = min;
        if (max !== undefined) filter.price.$lte = max;
    }

    // Stock Filter
    if (inStock === "true") {
        filter.stock = { $gt: 0 };
    }

    if (inStock === "false") {
        filter.stock = { $lte: 0 };
    }

    // Sorting
    const sortOptions = {
        "price-low-high": { price: 1 },
        "price-high-low": { price: -1 },
        newest: { createdAt: -1 },
        oldest: { createdAt: 1 },
        "name-a-z": { name: 1 },
        "name-z-a": { name: -1 }
    };

    const sortOption = sortOptions[sort] || { createdAt: -1 };

    // Pagination
    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 12));
    const skip = (currentPage - 1) * pageSize;

    // Fetch Products
    const [products, totalProducts] = await Promise.all([
        Products.find(filter)
            .populate("category", "name slug")
            .sort(sortOption)
            .skip(skip)
            .limit(pageSize)
            .lean(),

        Products.countDocuments(filter)
    ]);

    res.status(200).json({
        success: true,
        message: "Products fetched successfully.",
        result: {
            products,
            totalProducts,
            currentPage,
            totalPages: Math.ceil(totalProducts / pageSize),
            limit: pageSize
        }
    });
});

// Get single product
// export const getProduct = asyncHandler(async (req, res) => {
//     const { id } = req.params;

//     if (!mongoose.Types.ObjectId.isValid(id)) {
//         throw new AppError("Invalid product ID", 400);
//     }

//     const product = await Products.findById(id)
//         .populate("category", "name slug");

//     if (!product) {
//         throw new AppError("Product not found", 404);
//     }

//     res.status(200).json({
//         success: true,
//         message: "Product fetched successfully",
//         result: product
//     });
// });

// Get single product by slug
export const getProduct = asyncHandler(async (req, res) => {
    const { slug } = req.params;

    if (!slug) {
        throw new AppError("Product slug is required", 400);
    }

    const product = await Products.findOne({ slug })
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