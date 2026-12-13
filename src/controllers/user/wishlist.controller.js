import mongoose from "mongoose";

// models
import Wishlists from "../../models/wishlist.model.js";
import Products from "../../models/product.model.js";

// utils
import AppError from "../../utils/AppError.js";
import asyncHandler from "../../utils/asyncHandler.js";

export const getWishlist = asyncHandler(async (req, res) => {
    const wishlist = await Wishlists.findOne({
        user: req.user._id
    }).populate({
        path: "products",
        populate: {
            path: "category",
            select: "name slug"
        }
    });

    res.status(200).json({
        success: true,
        message: "Wishlist fetched successfully!",
        result: wishlist?.products || []
    });
});

export const toggleWishlist = asyncHandler(async (req, res) => {
    const { id: productId } = req.params;
    const userId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(productId)) {
        throw new AppError("Invalid product ID.", 400);
    }

    const product = await Products.findOne({
        _id: productId,
        isActive: true
    });

    if (!product) {
        throw new AppError("Product not found.", 404);
    }

    let wishlist = await Wishlists.findOne({ user: userId });

    if (!wishlist) {
        await Wishlists.create({
            user: userId,
            products: [productId]
        });

        return res.status(201).json({
            success: true,
            message: "Product added to wishlist!",
            isWishlisted: true
        });
    }

    const exists = wishlist.products.some(
        (itemId) => itemId.toString() === productId
    );

    if (exists) {
        wishlist.products = wishlist.products.filter(
            (itemId) => itemId.toString() !== productId
        );
    } else {
        wishlist.products.push(productId);
    }

    await wishlist.save();

    res.status(200).json({
        success: true,
        message: exists
            ? "Product removed from wishlist!"
            : "Product added to wishlist!",
        isWishlisted: !exists
    });
});

export const clearWishlist = asyncHandler(async (req, res) => {
    await Wishlists.findOneAndUpdate(
        { user: req.user._id },
        { $set: { products: [] } }
    );

    res.status(200).json({
        success: true,
        message: "Wishlist cleared successfully!"
    });
});