import Orders from "../../models/order.model.js";

// Get Revenue Overview
export const getRevenueOverview = async (req, res) => {
    try {
        // Fetch Orders
        const orders = await Orders.find()
            .populate("user", "name email")
            .sort({ createdAt: -1 })
            .lean();

        // Summary Calculations
        const successfulOrders = orders.filter(
            order => order.paymentStatus === "paid"
        );

        const pendingOrders = orders.filter(
            order => order.paymentStatus === "pending"
        );

        const failedOrders = orders.filter(
            order => order.paymentStatus === "failed"
        );

        const refundedOrders = orders.filter(
            order => order.refundDetails?.refundStatus === "processed"
        );

        // Revenue
        const totalRevenue = successfulOrders.reduce(
            (total, order) => total + order.totalAmount,
            0
        );

        const refundedAmount = refundedOrders.reduce(
            (total, order) => total + (order.refundDetails?.refundAmount || 0),
            0
        );

        const totalTax = successfulOrders.reduce(
            (total, order) => total + (order.tax || 0),
            0
        );

        const averageTransaction = successfulOrders.length
            ? totalRevenue / successfulOrders.length
            : 0;

        // Summary
        const summary = {
            totalRevenue,
            totalTransactions: orders.length,
            successfulPayments: successfulOrders.length,
            pendingPayments: pendingOrders.length,
            failedPayments: failedOrders.length,
            refundedAmount,
            averageTransaction,
            totalTax,
            netRevenue: totalRevenue - refundedAmount
        };

        // Monthly Comparison
        const now = new Date();

        const currentMonthStart = new Date(
            now.getFullYear(),
            now.getMonth(),
            1
        );

        const previousMonthStart = new Date(
            now.getFullYear(),
            now.getMonth() - 1,
            1
        );

        const currentMonthOrders = orders.filter(
            order => new Date(order.createdAt) >= currentMonthStart
        );

        const previousMonthOrders = orders.filter(order => {
            const date = new Date(order.createdAt);

            return date >= previousMonthStart && date < currentMonthStart;
        });

        // Calculate Monthly Metrics
        const getMetrics = (monthOrders) => {
            const paid = monthOrders.filter(
                order => order.paymentStatus === "paid"
            );

            const refunded = monthOrders.filter(
                order => order.refundDetails?.refundStatus === "processed"
            );

            const revenue = paid.reduce(
                (sum, order) => sum + order.totalAmount,
                0
            );

            return {
                revenue,
                transactions: monthOrders.length,
                successful: paid.length,
                pending: monthOrders.filter(
                    order => order.paymentStatus === "pending"
                ).length,
                failed: monthOrders.filter(
                    order => order.paymentStatus === "failed"
                ).length,
                refunded: refunded.reduce(
                    (sum, order) => sum + (order.refundDetails?.refundAmount || 0),
                    0
                ),
                average: paid.length ? revenue / paid.length : 0,
                tax: paid.reduce(
                    (sum, order) => sum + (order.tax || 0),
                    0
                )
            };
        };

        const current = getMetrics(currentMonthOrders);
        const previous = getMetrics(previousMonthOrders);

        // Growth Percentage
        const calculateGrowth = (currentValue, previousValue) => {
            if (previousValue === 0) return null;

            return Number(
                (((currentValue - previousValue) / previousValue) * 100).toFixed(1)
            );
        };

        const growth = Object.fromEntries(
            Object.keys(current).map(key => [
                key,
                calculateGrowth(current[key], previous[key])
            ])
        );

        // Monthly Revenue - Last 12 Months
        const monthlyRevenue = [];

        for (let i = 11; i >= 0; i--) {
            const date = new Date(
                now.getFullYear(),
                now.getMonth() - i,
                1
            );

            const nextMonth = new Date(
                date.getFullYear(),
                date.getMonth() + 1,
                1
            );

            const revenue = successfulOrders
                .filter(order => {
                    const paidDate = order.paidAt
                        ? new Date(order.paidAt)
                        : new Date(order.createdAt);

                    return paidDate >= date && paidDate < nextMonth;
                })
                .reduce(
                    (total, order) => total + order.totalAmount,
                    0
                );

            monthlyRevenue.push({
                month: date.toLocaleString("en-US", {
                    month: "short"
                }),
                revenue
            });
        }

        // Payment Methods
        const paymentMethods = [
            {
                name: "Razorpay",
                transactions: orders.filter(
                    order => order.paymentMethod === "razorpay"
                ).length
            },
            {
                name: "Cash on Delivery",
                transactions: orders.filter(
                    order => order.paymentMethod === "cod"
                ).length
            }
        ];

        // Payment Status
        const paymentStatus = [
            {
                name: "Successful",
                value: successfulOrders.length
            },
            {
                name: "Pending",
                value: pendingOrders.length
            },
            {
                name: "Failed",
                value: failedOrders.length
            }
        ];

        // Recent Transactions
        const recentTransactions = orders.slice(0, 5).map(order => ({
            id: order._id,
            transactionId:
                order.paymentDetails?.razorpayPaymentId ||
                order.paymentDetails?.razorpayOrderId ||
                order.orderNumber,
            orderId: order.orderNumber,
            customerName: order.user?.name || "Unknown Customer",
            customerEmail: order.user?.email || "-",
            paymentMethod: order.paymentMethod === "razorpay"
                ? "Razorpay"
                : "Cash on Delivery",
            paymentProvider: order.paymentMethod === "razorpay"
                ? "Razorpay"
                : "COD",
            amount: order.totalAmount,
            paymentStatus: {
                paid: "Success",
                pending: "Pending",
                failed: "Failed",
                refunded: "Refunded"
            }[order.paymentStatus] || order.paymentStatus,
            transactionDate: order.paidAt || order.createdAt
        }));

        // Response
        return res.status(200).json({
            success: true,
            message: "Revenue overview fetched successfully",
            summary,
            growth,
            monthlyRevenue,
            paymentMethods,
            paymentStatus,
            recentTransactions
        });

    } catch (error) {
        console.error("Revenue Overview Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch revenue overview",
            error: error.message
        });
    }
};