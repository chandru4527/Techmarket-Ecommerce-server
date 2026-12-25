// models
import Orders from "../../models/order.model.js";
import Users from "../../models/user.model.js";

// utils
import asyncHandler from "../../utils/asyncHandler.js";

// Get All Transactions
export const getTransactions = asyncHandler(async (req, res) => {
    const {
        search = "",
        paymentStatus = "",
        paymentMethod = "",
        fromDate = "",
        toDate = "",
        page = 1,
        limit = 10,
    } = req.query;

    const filter = {};

    // Search
    if (search.trim()) {
        const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        const regex = {
            $regex: escapedSearch,
            $options: "i",
        };

        const matchingUsers = await Users.find({
            $or: [
                { name: regex },
                { email: regex },
            ],
        }).distinct("_id");

        filter.$or = [
            { orderNumber: regex },
            { "paymentDetails.razorpayPaymentId": regex },
            { "paymentDetails.razorpayOrderId": regex },
            { user: { $in: matchingUsers } },
        ];
    }

    // Payment Status
    if (paymentStatus === "paid") {
        filter.paymentStatus = "paid";
        filter["refundDetails.refundStatus"] = { $ne: "processed" };
    }

    if (paymentStatus === "pending") {
        filter.paymentStatus = "pending";
    }

    if (paymentStatus === "failed") {
        filter.paymentStatus = "failed";
    }

    if (paymentStatus === "refunded") {
        filter.$or = [
            { paymentStatus: "refunded" },
            { "refundDetails.refundStatus": "processed" },
        ];
    }

    // Payment Method
    if (paymentMethod === "razorpay" || paymentMethod === "cod") {
        filter.paymentMethod = paymentMethod;
    }

    // Date Range
    if (fromDate || toDate) {
        const startDate = fromDate ? new Date(fromDate) : null;
        const endDate = toDate ? new Date(toDate) : null;

        if (startDate && !isNaN(startDate)) {
            startDate.setHours(0, 0, 0, 0);
        }

        if (endDate && !isNaN(endDate)) {
            endDate.setHours(23, 59, 59, 999);
        }

        const dateFilter = {};

        if (startDate && !isNaN(startDate)) {
            dateFilter.$gte = startDate;
        }

        if (endDate && !isNaN(endDate)) {
            dateFilter.$lte = endDate;
        }

        if (Object.keys(dateFilter).length) {
            filter.$or = [
                { paidAt: dateFilter },
                {
                    paidAt: null,
                    createdAt: dateFilter,
                },
            ];
        }
    }

    // Pagination
    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    // Fetch Transactions
    const [orders, totalTransactions] = await Promise.all([
        Orders.find(filter)
            .populate("user", "name email")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(pageSize)
            .lean(),

        Orders.countDocuments(filter),
    ]);

    // Format Transactions
    const transactions = orders.map((order) => {
        const refundProcessed =
            order.refundDetails?.refundStatus === "processed";

        const refundAmount = refundProcessed
            ? Number(order.refundDetails?.refundAmount || 0)
            : 0;

        const amount = Number(order.totalAmount || 0);

        return {
            id: order._id,
            transactionId:
                order.paymentDetails?.razorpayPaymentId ||
                order.paymentDetails?.razorpayOrderId ||
                order.orderNumber,
            orderId: order.orderNumber,
            customerName: order.user?.name || "Unknown Customer",
            customerEmail: order.user?.email || "-",
            paymentMethod: order.paymentMethod,
            paymentProvider:
                order.paymentMethod === "razorpay" ? "Razorpay" : "COD",
            amount,
            netAmount: Math.max(0, amount - refundAmount),
            paymentStatus:
                refundProcessed || order.paymentStatus === "refunded"
                    ? "refunded"
                    : order.paymentStatus,
            transactionDate: order.paidAt || order.createdAt,
            refundAmount,
            refundStatus: order.refundDetails?.refundStatus || "none",
        };
    });

    res.status(200).json({
        success: true,
        message: "Transactions fetched successfully.",
        result: {
            transactions,
            totalTransactions,
            currentPage,
            totalPages: Math.ceil(totalTransactions / pageSize),
            limit: pageSize,
        },
    });
});