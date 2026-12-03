import Products from "../../models/product.model";
import AppError from "../../utils/AppError";

// Get single product
export const getProduct = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { slug } = req.query;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError("Invalid product ID", 400);
    }

    const product = await Products.findById(id)
        .populate("category", "name slug");

    if (!product) {
        throw new AppError("Product not found", 404);
    }

    res.status(200).json({
        success: true,
        message: "Product fetched successfully",
        result: product
    });
});