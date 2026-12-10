import { Router } from "express";

// middleware
import { authMiddleware } from "../middleware/auth.middleware.js";

// controllers
import { updateProfile, updatePassword } from "../controllers/user/profile.controllers.js";
import { getActiveBanners, getActiveCategories } from "../controllers/user/banner.controller.js";
import { getAllProducts, getProduct } from "../controllers/user/product.controller.js";
import {getWishlist,toggleWishlist,clearWishlist } from "../controllers/user/wishlist.controller.js";
import { addToCart, getCart, updateCartQuantity, removeFromCart, clearCart } from "../controllers/user/cart.controller.js";

import { createRazorpayOrder, verifyRazorpayPayment, getUserOrders } from "../controllers/user/order.controller.js";


const router = Router();

// profile
router.route("/profile").patch(authMiddleware, updateProfile);
router.route("/change-password").patch(authMiddleware, updatePassword);

// banner
router.route("/banners").get(getActiveBanners);

// products
router.route("/products").get(getAllProducts);
router.route("/products/:slug").get(getProduct);

// categories
router.route("/categories").get(getActiveCategories);

// wishlist
router.route("/wishlist")
    .get(authMiddleware, getWishlist)
    .delete(authMiddleware, clearWishlist);
router.route("/wishlist/:id")
    .post(authMiddleware, toggleWishlist);

// cart
router.route("/cart")
    .get(authMiddleware, getCart)
    .post(authMiddleware, addToCart)
    .delete(authMiddleware, clearCart);
router.route("/cart/:id")
    .patch(authMiddleware, updateCartQuantity)
    .delete(authMiddleware, removeFromCart);

// orders
router.post("/orders/create", authMiddleware, createRazorpayOrder);
router.post("/orders/verify", authMiddleware, verifyRazorpayPayment);
router.get("/orders", authMiddleware, getUserOrders);

export default router;