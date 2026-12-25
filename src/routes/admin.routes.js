import { Router } from "express";

// middlewares
import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

import { getDashboardStats } from "../controllers/admin/dashboard.controller.js";
import { getAllUsers, updateUser, deleteUser } from '../controllers/admin/users.controller.js';
import { getAllSubAdmins, createSubAdmin, updateSubAdmin, deleteSubAdmin } from "../controllers/admin/subAdmin.controller.js";
import { getAllProducts, addProduct, updateProduct, deleteProduct } from "../controllers/admin/products.controller.js";
import { addCategory, getAllCategories, updateCategory, deleteCategory } from "../controllers/admin/category.controller.js";
import { createBanner, getBanners, updateBanner, deleteBanner } from '../controllers/admin/banners.controller.js';
import { updateProfile, updatePassword } from "../controllers/admin/adminProfile.controller.js";
import { getOrders } from "../controllers/admin/orders.controller.js";
import { getRevenueOverview } from "../controllers/admin/revenue.controller.js";
import { getTransactions } from "../controllers/admin/transaction.controller.js";

const router = Router();

// Protect every admin endpoint
router.use(authMiddleware);

// Dashboard
router.route("/dashboard").get(adminMiddleware("dashboard"), getDashboardStats);

// Users
router.route("/users").get(adminMiddleware("users"), getAllUsers);
router.route("/users/:id")
    .patch(adminMiddleware("users"), updateUser)
    .delete(adminMiddleware("users"), deleteUser);

// sub-admins
router.route("/sub-admins")
    .get(adminMiddleware("sub-admins"), getAllSubAdmins)
    .post(adminMiddleware("sub-admins"), createSubAdmin);
router.route("/sub-admins/:id")
    .patch(adminMiddleware("sub-admins"), updateSubAdmin)
    .delete(adminMiddleware("sub-admins"), deleteSubAdmin);

// products
router.route("/products")
    .get(adminMiddleware("products"), getAllProducts)
    .post(adminMiddleware("products"), addProduct);
router.route("/products/:id")
    .patch(adminMiddleware("products"), updateProduct)
    .delete(adminMiddleware("products"), deleteProduct);

// orders
router.route("/orders").get(adminMiddleware("orders"), getOrders);

// revenue
router.route("/revenue").get(adminMiddleware("revenue"), getRevenueOverview);
router.route("/transactions").get(adminMiddleware("transactions"), getTransactions);

// categories
router.route("/categories")
    .get(adminMiddleware("categories"), getAllCategories)
    .post(adminMiddleware("categories"), addCategory);
router.route("/categories/:id")
    .patch(adminMiddleware("categories"), updateCategory)
    .delete(adminMiddleware("categories"), deleteCategory);

// Banners
router.route("/banners")
    .get(adminMiddleware("banners"), getBanners)
    .post(adminMiddleware("banners"), createBanner);
router.route("/banners/:id")
    .patch(adminMiddleware("banners"), updateBanner)
    .delete(adminMiddleware("banners"), deleteBanner);

router.route("/profile").patch(adminMiddleware("profile"), updateProfile);
router.route("/change-password").patch(adminMiddleware("profile"), updatePassword);

export default router;