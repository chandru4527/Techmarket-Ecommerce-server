import Users from "../../models/user.model.js";
import Products from "../../models/product.model.js";
import Orders from "../../models/order.model.js";

const getPercentageChange = (current, previous) => {
    if (previous === 0) {
        return current === 0 ? 0 : null;
    }

    return Number(
        (((current - previous) / previous) * 100).toFixed(2)
    );
};

export const getDashboardStats = async (req, res, next) => {
    try {
        const now = new Date();

        const currentStart = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
        );

        const previousStart = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
        );

        // Compare equivalent elapsed periods.
        const currentEnd = now;

        const previousEnd = new Date(
            previousStart.getTime() +
            (currentEnd.getTime() - currentStart.getTime())
        );

        const currentPeriod = {
            $gte: currentStart,
            $lte: currentEnd
        };

        const previousPeriod = {
            $gte: previousStart,
            $lte: previousEnd
        };

        const [
            totalUsers,
            activeUsers,
            inactiveUsers,
            totalProducts,
            totalOrders,
            pendingOrders,
            currentStats,
            previousStats
        ] = await Promise.all([
            Users.countDocuments({ role: "user" }),

            Users.countDocuments({
                role: "user",
                isActive: true
            }),

            Users.countDocuments({
                role: "user",
                isActive: false
            }),

            Products.countDocuments(),

            Orders.countDocuments(),

            Orders.countDocuments({
                orderStatus: "pending"
            }),

            Promise.all([
                Users.countDocuments({
                    role: "user",
                    createdAt: currentPeriod
                }),

                Products.countDocuments({
                    createdAt: currentPeriod
                }),

                Orders.countDocuments({
                    createdAt: currentPeriod
                }),

                Orders.countDocuments({
                    paymentStatus: "paid",
                    paidAt: currentPeriod
                }),

                Orders.aggregate([
                    {
                        $match: {
                            paymentStatus: "paid",
                            paidAt: currentPeriod
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            revenue: { $sum: "$totalAmount" }
                        }
                    }
                ]),

                Orders.countDocuments({
                    orderStatus: "pending",
                    createdAt: currentPeriod
                })
            ]),

            Promise.all([
                Users.countDocuments({
                    role: "user",
                    createdAt: previousPeriod
                }),

                Products.countDocuments({
                    createdAt: previousPeriod
                }),

                Orders.countDocuments({
                    createdAt: previousPeriod
                }),

                Orders.countDocuments({
                    paymentStatus: "paid",
                    paidAt: previousPeriod
                }),

                Orders.aggregate([
                    {
                        $match: {
                            paymentStatus: "paid",
                            paidAt: previousPeriod
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            revenue: { $sum: "$totalAmount" }
                        }
                    }
                ]),

                Orders.countDocuments({
                    orderStatus: "pending",
                    createdAt: previousPeriod
                })
            ])
        ]);

        const current = {
            newUsers: currentStats[0],
            newProducts: currentStats[1],
            newOrders: currentStats[2],
            transactions: currentStats[3],
            revenue: currentStats[4][0]?.revenue || 0,
            pendingOrders: currentStats[5]
        };

        const previous = {
            newUsers: previousStats[0],
            newProducts: previousStats[1],
            newOrders: previousStats[2],
            transactions: previousStats[3],
            revenue: previousStats[4][0]?.revenue || 0,
            pendingOrders: previousStats[5]
        };

        const stats = {
            totalUsers,
            activeUsers,
            inactiveUsers,
            totalProducts,
            totalOrders,
            totalTransactions: current.transactions,
            totalRevenue: totalOrders >= 0
                ? (await Orders.aggregate([
                    {
                        $match: {
                            paymentStatus: "paid"
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            revenue: { $sum: "$totalAmount" }
                        }
                    }
                ]))[0]?.revenue || 0
                : 0,
            pendingOrders
        };

        const comparison = {
            users: getPercentageChange(
                current.newUsers,
                previous.newUsers
            ),
            products: getPercentageChange(
                current.newProducts,
                previous.newProducts
            ),
            orders: getPercentageChange(
                current.newOrders,
                previous.newOrders
            ),
            transactions: getPercentageChange(
                current.transactions,
                previous.transactions
            ),
            revenue: getPercentageChange(
                current.revenue,
                previous.revenue
            ),
            pendingOrders: getPercentageChange(
                current.pendingOrders,
                previous.pendingOrders
            )
        };

        res.status(200).json({
            success: true,
            message: "Dashboard statistics fetched successfully",
            stats,
            comparison,
            period: {
                current: {
                    start: currentStart,
                    end: currentEnd
                },
                previous: {
                    start: previousStart,
                    end: previousEnd
                }
            }
        });
    } catch (error) {
        next(error);
    }
};