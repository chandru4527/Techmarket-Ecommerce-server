import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { z } from "zod";

// models
import Users from "../../models/user.model.js";

// utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";

// response
import { userRes } from "../../utils/responses.js";

// validation
const updateProfileSchema = z.object({
    name: z.string()
        .trim()
        .min(3, "Name must be at least 3 characters")
        .max(50, "Name cannot exceed 50 characters"),

    mobile: z.string()
        .trim()
        .regex(/^[0-9]{10}$/, "Mobile number must be 10 digits")
        .or(z.literal("")),

    gender: z.enum(["male", "female", "other"]).optional(),

    dateOfBirth: z.string().nullable().optional(),

    address: z.object({
        street: z.string().trim().optional(),
        city: z.string().trim().optional(),
        state: z.string().trim().optional(),
        pincode: z.string().trim().optional(),
        country: z.string().trim().optional(),
    }).optional(),
});

// validation password
const updatePasswordSchema = z.object({
    currentPassword: z.string()
        .min(1, "Current password is required"),

    newPassword: z.string()
        .min(6, "Password must be at least 6 characters")
        .max(64, "Password cannot exceed 64 characters"),

    confirmPassword: z.string()
        .min(1, "Confirm password is required"),
}).refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
});

// validate user ID
const validateUserId = (id) => {
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError("Invalid user ID.", 400);
    }
};

// update profile
export const updateProfile = asyncHandler(async (req, res) => {
    validateUserId(req.user?._id);

    const validation = updateProfileSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const { name, mobile, gender, dateOfBirth, address } = validation.data;

    const user = await Users.findById(req.user._id);

    if (!user || !user.isActive) {
        throw new AppError("User not found", 404);
    }

    user.name = name;
    user.mobile = mobile || "";
    user.gender = gender || "";
    user.dateOfBirth = dateOfBirth || null;

    if (address) {
        user.address = {
            street: address.street || "",
            city: address.city || "",
            state: address.state || "",
            pincode: address.pincode || "",
            country: address.country || "India",
        };
    }

    await user.save();

    return res.status(200).json({
        success: true,
        message: "Profile updated successfully!",
        result: userRes(user),
    });
});

// update admin password
export const updatePassword = asyncHandler(async (req, res) => {
    validateUserId(req.user?._id);

    const validation = updatePasswordSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const { currentPassword, newPassword } = validation.data;

    const user = await Users.findById(req.user._id).select("+password");

    if (!user || !user.isActive) {
        throw new AppError("User not found", 404);
    }

    if (!user.password) {
        throw new AppError("Your account does not have a password.", 400);
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);

    if (!isMatch) {
        throw new AppError("Current password is incorrect", 400);
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.password);

    if (isSamePassword) {
        throw new AppError("New password must be different from current password", 400);
    }

    user.password = await bcrypt.hash(newPassword, 12);
    user.passwordChangedAt = new Date();

    await user.save();

    return res.status(200).json({
        success: true,
        message: "Password updated successfully!",
    });
});