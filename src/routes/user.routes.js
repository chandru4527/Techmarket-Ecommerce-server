import { Router } from "express";

// middleware
import { authMiddleware } from "../middleware/auth.middleware.js";

// controllers
import { updateProfile,updatePassword } from "../controllers/user/profile.controllers.js";
import { getActiveBanners,getActiveCategories } from "../controllers/user/banner.controller.js";
import { getAllProducts, getProduct } from "../controllers/user/product.controller.js";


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

export default router;