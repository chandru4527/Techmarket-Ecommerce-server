import asyncHandler from "../../utils/asyncHandler.js";
import Orders from "../../models/order.model.js";

// Get all orders (Admin)
export const getOrders = asyncHandler(async (req, res) => {
    const { search = "", status = "", paymentStatus = "", page = 1, limit = 10, } = req.query;

    const filter = {};

    if (search.trim()) {
        const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        filter.$or = [
            { orderNumber: { $regex: escapedSearch, $options: "i" } },
            { "shippingAddress.name": { $regex: escapedSearch, $options: "i" } },
            { "shippingAddress.mobile": { $regex: escapedSearch, $options: "i" } },
        ];
    }

    if (status) {
        filter.orderStatus = status;
    }

    if (paymentStatus) {
        filter.paymentStatus = paymentStatus;
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const [orders, totalOrders] = await Promise.all([
        Orders.find(filter)
            .populate("user", "name email mobile")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(pageSize)
            .lean(),

        Orders.countDocuments(filter),
    ]);

    res.status(200).json({
        success: true,
        message: "Orders fetched successfully.",
        result: {
            orders,
            totalOrders,
            currentPage,
            totalPages: Math.ceil(totalOrders / pageSize),
            limit: pageSize,
        },
    });
});