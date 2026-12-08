import mongoose from "mongoose";
import { z } from "zod";

// Models
import Carts from "../../models/cart.model.js";
import Products from "../../models/product.model.js";

// utils
import AppError from "../../utils/AppError.js";
import asyncHandler from "../../utils/asyncHandler.js";

const productIdSchema = z.string().refine(
    value => mongoose.Types.ObjectId.isValid(value),
    "Invalid product ID."
);

const quantitySchema = z.coerce.number().int().min(1, "Quantity must be at least 1.");

const cartPopulate = {
    path: "items.product",
    select: "name slug brand images price discountPrice stock isActive"
};

// Add Product to Cart
export const addToCart = asyncHandler(async (req, res) => {
    const { productId, quantity = 1 } = req.body;
    const userId = req.user._id;

    const validProductId = productIdSchema.safeParse(productId);
    const validQuantity = quantitySchema.safeParse(quantity);

    if (!validProductId.success) {
        throw new AppError(validProductId.error.issues[0].message, 400);
    }

    if (!validQuantity.success) {
        throw new AppError(validQuantity.error.issues[0].message, 400);
    }

    const product = await Products.findOne({
        _id: productId,
        isActive: true
    });

    if (!product) {
        throw new AppError("Product not found or unavailable.", 404);
    }

    let cart = await Carts.findOne({ user: userId });

    const existingItem = cart?.items.find(
        item => item.product.toString() === productId
    );

    const newQuantity = existingItem
        ? existingItem.quantity + quantity
        : quantity;

    if (newQuantity > product.stock) {
        throw new AppError("Requested quantity exceeds available stock.", 400);
    }

    if (!cart) {
        cart = await Carts.create({
            user: userId,
            items: [{ product: productId, quantity }]
        });
    } else if (existingItem) {
        existingItem.quantity = newQuantity;
        await cart.save();
    } else {
        cart.items.push({ product: productId, quantity });
        await cart.save();
    }

    await cart.populate(cartPopulate);

    res.status(200).json({
        success: true,
        message: "Product added to cart successfully.",
        result: cart
    });
});

// Get User Cart
export const getCart = asyncHandler(async (req, res) => {
    const userId = req.user._id;

    const cart = await Carts.findOne({ user: userId })
        .populate(cartPopulate);

    res.status(200).json({
        success: true,
        message: "Cart fetched successfully.",
        result: cart || {
            user: userId,
            items: []
        }
    });
});

// Update Cart Product Quantity
export const updateCartQuantity = asyncHandler(async (req, res) => {

    const { id } = req.params;
    const { quantity } = req.body;

    const userId = req.user._id;

    const validProductId = productIdSchema.safeParse(id);
    const validQuantity = quantitySchema.safeParse(quantity);

    if (!validProductId.success) {
        throw new AppError(validProductId.error.issues[0].message, 400);
    }

    if (!validQuantity.success) {
        throw new AppError(validQuantity.error.issues[0].message, 400);
    }

    const cart = await Carts.findOne({ user: userId });

    if (!cart) {
        throw new AppError("Cart not found.", 404);
    }

    const cartItem = cart.items.find(
        item => item.product.toString() === id
    );

    if (!cartItem) {
        throw new AppError("Product not found in cart.", 404);
    }

    const product = await Products.findOne({
        _id: id,
        isActive: true
    });

    if (!product) {
        throw new AppError("Product is no longer available.", 404);
    }

    if (quantity > product.stock) {
        throw new AppError("Requested quantity exceeds available stock.", 400);
    }

    cartItem.quantity = quantity;
    await cart.save();
    await cart.populate(cartPopulate);

    res.status(200).json({
        success: true,
        message: "Cart quantity updated successfully.",
        result: cart
    });
});

// Remove Product from Cart
export const removeFromCart = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const userId = req.user._id;

    const validProductId = productIdSchema.safeParse(id);

    if (!validProductId.success) {
        throw new AppError(validProductId.error.issues[0].message, 400);
    }

    const cart = await Carts.findOne({ user: userId });

    if (!cart) {
        throw new AppError("Cart not found.", 404);
    }

    const itemExists = cart.items.some(
        item => item.product.toString() === id
    );

    if (!itemExists) {
        throw new AppError("Product not found in cart.", 404);
    }

    cart.items = cart.items.filter(
        item => item.product.toString() !== id
    );

    await cart.save();
    await cart.populate(cartPopulate);

    res.status(200).json({
        success: true,
        message: "Product removed from cart successfully.",
        result: cart
    });
});

// Clear Cart
export const clearCart = asyncHandler(async (req, res) => {
    const userId = req.user._id;

    const cart = await Carts.findOne({ user: userId });

    if (!cart) {
        throw new AppError("Cart not found.", 404);
    }

    cart.items = [];
    await cart.save();

    res.status(200).json({
        success: true,
        message: "Cart cleared successfully.",
        result: cart
    });
});