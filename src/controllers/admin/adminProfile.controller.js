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

// validation profile
const updateProfileSchema = z.object({
    name: z.string()
        .trim()
        .min(3, "Name must be at least 3 characters")
        .max(50, "Name cannot exceed 50 characters"),

    email: z.string()
        .trim()
        .email("Please enter a valid email address")
        .toLowerCase(),

    mobile: z.string()
        .trim()
        .regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit mobile number"),

    dateOfBirth: z.string()
        .optional()
        .or(z.literal("")),

    gender: z.enum(["male", "female", "other"])
        .optional()
        .or(z.literal("")),

    profileImage: z.string().trim().url("Invalid profile image URL").optional(),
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

// update admin profile
export const updateProfile = asyncHandler(async (req, res) => {
    
    validateUserId(req.user?._id);

    const validation = updateProfileSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const { name, email, mobile, dateOfBirth, gender, profileImage } = validation.data;

    const currentUser = await Users.findById(req.user._id);

    if (!currentUser) {
        throw new AppError("User not found", 404);
    }

    // Check email uniqueness
    const existingUser = await Users.findOne({
        email,
        _id: { $ne: req.user._id }
    });

    if (existingUser) {
        throw new AppError("Email address is already in use", 409);
    }

    // Prepare update data
    const updateData = {
        name,
        email,
        mobile,
        dateOfBirth: dateOfBirth || null,
        gender: gender || ""
    };

    // Update profile image as a string
    if (profileImage !== undefined) {
        updateData.profileImage = profileImage;
    }

    const user = await Users.findByIdAndUpdate(
        req.user._id,
        { $set: updateData },
        {
            returnDocument: "after",
            runValidators: true
        }
    );

    if (!user) {
        throw new AppError("User not found", 404);
    }

    return res.status(200).json({
        success: true,
        message: "Profile updated successfully!",
        user: userRes(user)
    });
});

// update admin password
export const updatePassword = asyncHandler(async (req, res) => {
    // validate user ID
    validateUserId(req.user?._id);

    // validate request body
    const validation = updatePasswordSchema.safeParse(req.body);

    if (!validation.success) {
        throw new AppError(validation.error.issues[0].message, 400);
    }

    const { currentPassword, newPassword } = validation.data;

    // find user
    const user = await Users.findById(req.user._id).select("+password");

    if (!user || !user.isActive) {
        throw new AppError("User not found", 404);
    }

    if (!user.password) {
        throw new AppError("Your account does not have a password.", 400);
    }

    // verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password);

    if (!isMatch) {
        throw new AppError("Current password is incorrect", 400);
    }

    // check new password
    const isSamePassword = await bcrypt.compare(newPassword, user.password);

    if (isSamePassword) {
        throw new AppError("New password must be different from current password", 400);
    }

    // hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    user.password = hashedPassword;
    user.passwordChangedAt = new Date();

    await user.save();

    return res.status(200).json({
        success: true,
        message: "Password updated successfully!"
    });
});