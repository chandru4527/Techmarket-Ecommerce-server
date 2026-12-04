import Banners from "../../models/banners.model";
import Categories from "../../models/category.model";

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


// Get Active Categories
export const getActiveCategories = asyncHandler(async (req, res) => {
    const categories = await Categories.find({ isActive: true })
        .sort({ order: 1, name: 1 })
        .select("name slug description order");

    return res.status(200).json({
        success: true,
        message: "Active categories fetched successfully",
        result: categories,
    });
});