import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

// import { getDashboardStats } from "../../controllers/admin/dashboard.controller.js";
import { getAllUsers, updateUser, deleteUser } from '../controllers/admin/users.controller.js';
import { createBanner, getBanners, updateBanner, deleteBanner } from '../controllers/admin/banners.controller.js';

const router = Router();

// Protect every admin endpoint
router.use(authMiddleware);

// Dashboard
// router.route("/dashboard").get(getDashboardStats);

// Users
router.route("/users").get(adminMiddleware("users"), getAllUsers);

router.route("/users/:id")
    .patch(adminMiddleware("users"), updateUser)
    .delete(adminMiddleware("users"), deleteUser)

// Banners
router.route("/banners")
    .get(adminMiddleware("banners"), getBanners)
    .post(adminMiddleware("banners"), createBanner);

router.route("/banners/:id")
    .patch(adminMiddleware("banners"), updateBanner)
    .delete(adminMiddleware("banners"), deleteBanner);

export default router;