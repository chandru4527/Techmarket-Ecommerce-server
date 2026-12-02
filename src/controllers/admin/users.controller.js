import mongoose from "mongoose";
import { z } from "zod";

// models
import Users from "../../models/user.model.js";

// utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";

// Update user schema
const updateUserSchema = z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").optional(),
    email: z.string().trim().email("Invalid email address").transform(value => value.toLowerCase()).optional(),
    mobile: z.string().trim().optional(),
    gender: z.string().trim().optional(),
    address: z.object({
        street: z.string().trim().optional(),
        city: z.string().trim().optional(),
        state: z.string().trim().optional(),
        pincode: z.string().trim().optional(),
        country: z.string().trim().optional(),
    }).optional(),
    dateOfBirth: z.coerce.date({ message: "Invalid date of birth" }).optional(),
    profileImage: z.object({
        url: z.string().url("Invalid profile image URL"),
        publicId: z.string().min(1, "Profile image ID is required"),
    }).optional(),
    isActive: z.boolean().optional(),
}).refine(data => Object.keys(data).length > 0, {
    message: "At least one field is required",
});

// Get all users
export const getAllUsers = asyncHandler(async (req, res) => {
    const { name = "", email = "", status = "", page = 1, limit = 10 } = req.query;

    const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 10));
    const skip = (currentPage - 1) * perPage;

    const filter = { role: "user" };

    if (name.trim()) {
        const escapedName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.name = new RegExp(escapedName, "i");
    }

    if (email.trim()) {
        const escapedEmail = email.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.email = new RegExp(escapedEmail, "i");
    }

    if (status === "active") {
        filter.isActive = true;
    } else if (status === "inactive") {
        filter.isActive = false;
    }

    const [users, totalUsers] = await Promise.all([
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
        message: "Users fetched successfully",
        result: {
            users,
            currentPage,
            limit: perPage,
            totalUsers,
            totalPages: Math.ceil(totalUsers / perPage),
        },
    });
});

// Update user
export const updateUser = asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
        throw new AppError("Invalid user ID", 400);
    }

    const validation = updateUserSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const updates = validation.data;

    // Check email uniqueness
    if (updates.email) {
        const existingUser = await Users.findOne({
            email: updates.email,
            _id: { $ne: id },
        });

        if (existingUser) {
            throw new AppError("Email already exists", 409);
        }
    }

    const user = await Users.findOneAndUpdate(
        { _id: id, role: "user" },
        { $set: updates },
        {
            returnDocument: "after",
            runValidators: true,
        }
    ).select("name email role isActive profileImage mobile gender address dateOfBirth createdAt updatedAt");

    if (!user) {
        throw new AppError("User not found", 404);
    }

    res.status(200).json({
        success: true,
        message: "User updated successfully",
        result: { user },
    });
});

// Delete user
export const deleteUser = asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
        throw new AppError("Invalid user ID", 400);
    }

    const user = await Users.findOneAndDelete({
        _id: id,
        role: "user",
    });

    if (!user) {
        throw new AppError("User not found", 404);
    }

    res.status(200).json({
        success: true,
        message: "User deleted successfully",
    });
});