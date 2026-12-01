import Banners from "../../models/banners.model.js";
import asyncHandler from "../../utils/asyncHandler.js";

// create banner
export const createBanner = asyncHandler(async (req, res) => {

    const { image, title, description, order, isActive } = req.body;

    const banner = await Banners.create({
        image,
        title,
        description,
        order,
        isActive,
    });

    res.status(201).json({
        success: true,
        message: "Banner created successfully",
        result: { banner },
    });
});

// get banner
export const getBanners = asyncHandler(async (req, res) => {
    const { search, status } = req.query;

    const filter = {};

    if (search) {
        filter.$or = [
            { title: { $regex: search, $options: "i" } },
        ];
    }

    if (status === "active") filter.isActive = true;
    if (status === "inactive") filter.isActive = false;

    const banners = await Banners.find(filter).sort({ order: 1, createdAt: -1 });

    res.status(200).json({
        success: true,
        message: "Banners fetched successfully",
        result: {
            banners,
            total: banners.length,
        },
    });
});

// get single banner 
export const getBannerById = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const banner = await Banners.findById(id);

    if (!banner) {
        return res.status(404).json({
            success: false,
            message: "Banner not found",
        });
    }

    res.status(200).json({
        success: true,
        message: "Banner fetched successfully",
        result: { banner },
    });
});

// update banner
export const updateBanner = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const updateData = { ...req.body };

    const banner = await Banners.findOneAndUpdate(
        { _id: id }, updateData,
        { returnDocument: "after", runValidators: true }
    );

    if (!banner) {
        return res.status(404).json({
            success: false,
            message: "Banner not found",
        });
    }

    res.status(200).json({
        success: true,
        message: "Banner updated successfully",
        result: { banner },
    });
});

// delete banner
export const deleteBanner = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const banner = await Banners.findByIdAndDelete(id);

    if (!banner) {
        return res.status(404).json({
            success: false,
            message: "Banner not found",
        });
    }

    res.status(200).json({
        success: true,
        message: "Banner deleted successfully",
        result: { banner },
    });
});

// get active banner
export const getActiveBanners = asyncHandler(async (req, res) => {

    const banners = await Banners.find({ isActive: true })
        .sort({ order: 1, createdAt: -1 })
        .select("image badge title highlight description order");

    res.status(200).json({
        success: true,
        message: "Active banners fetched successfully",
        result: {
            banners,
            total: banners.length,
        },
    });
});