import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { z } from "zod";

// models
import Users from "../../models/user.model.js";

// utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";

// Create schema
const createSubAdminSchema = z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters"),
    email: z.string().trim().email("Invalid email address").transform(value => value.toLowerCase()),
    password: z.string().min(6, "Password must be at least 6 characters"),
    mobile: z.string().trim().default(""),
    permissions: z.array(z.string().trim().min(1, "Permission cannot be empty")).default([]),
});

// Update schema
const updateSubAdminSchema = z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").optional(),
    email: z.string().trim().email("Invalid email address").transform(value => value.toLowerCase()).optional(),
    password: z.string().min(6, "Password must be at least 6 characters").optional(),
    mobile: z.string().trim().optional(),
    permissions: z.array(z.string().trim().min(1, "Permission cannot be empty")).optional(),
    isActive: z.boolean().optional(),
}).refine(data => Object.keys(data).length > 0, {
    message: "At least one field is required",
});

// Get all sub-admins
export const getAllSubAdmins = asyncHandler(async (req, res) => {
    const { name = "", email = "", status = "", page = 1, limit = 10 } = req.query;

    const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 10));
    const skip = (currentPage - 1) * perPage;

    const filter = { role: "sub-admin" };

    if (name.trim()) {
        const escapedName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.name = new RegExp(escapedName, "i");
    }

    if (email.trim()) {
        const escapedEmail = email.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.email = new RegExp(escapedEmail, "i");
    }

    if (status === "active") filter.isActive = true;
    else if (status === "inactive") filter.isActive = false;

    const [subAdmins, totalSubAdmins] = await Promise.all([
        Users.find(filter)
            .select("-password -refreshToken")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(perPage)
            .lean(),
        Users.countDocuments(filter),
    ]);

    res.status(200).json({
        success: true,
        message: "Sub-admins fetched successfully",
        result: {
            subAdmins,
            currentPage,
            limit: perPage,
            totalSubAdmins,
            totalPages: Math.ceil(totalSubAdmins / perPage),
        },
    });
});

// Create sub-admin
export const createSubAdmin = asyncHandler(async (req, res) => {
    const validation = createSubAdminSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const { name, email, password, mobile, permissions } = validation.data;

    const existingUser = await Users.findOne({ email });

    if (existingUser) {
        throw new AppError("Email already exists", 409);
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const subAdmin = await Users.create({
        name,
        email,
        password: hashedPassword,
        mobile,
        role: "sub-admin",
        permissions,
    });

    const result = subAdmin.toObject();
    delete result.password;
    delete result.refreshToken;

    res.status(201).json({
        success: true,
        message: "Sub-admin created successfully",
        result: { subAdmin: result },
    });
});

// Update sub-admin
export const updateSubAdmin = asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
        throw new AppError("Invalid sub-admin ID", 400);
    }

    const validation = updateSubAdminSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const updates = validation.data;

    if (updates.email) {
        const existingUser = await Users.findOne({
            email: updates.email,
            _id: { $ne: id },
        });

        if (existingUser) {
            throw new AppError("Email already exists", 409);
        }
    }

    // Hash new password if provided
    if (updates.password) {
        updates.password = await bcrypt.hash(updates.password, 12);
    }

    const subAdmin = await Users.findOneAndUpdate(
        { _id: id, role: "sub-admin" },
        { $set: updates },
        { returnDocument: "after", runValidators: true }
    ).select("name email role isActive permissions mobile createdAt updatedAt");

    if (!subAdmin) {
        throw new AppError("Sub-admin not found", 404);
    }

    res.status(200).json({
        success: true,
        message: "Sub-admin updated successfully",
        result: { subAdmin },
    });
});

// Delete sub-admin
export const deleteSubAdmin = asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
        throw new AppError("Invalid sub-admin ID", 400);
    }

    const subAdmin = await Users.findOneAndDelete({
        _id: id,
        role: "sub-admin",
    });

    if (!subAdmin) {
        throw new AppError("Sub-admin not found", 404);
    }

    res.status(200).json({
        success: true,
        message: "Sub-admin deleted successfully",
    });
});