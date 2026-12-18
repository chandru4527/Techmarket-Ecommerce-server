import crypto from "crypto";
import mongoose from "mongoose";

// config
import Razorpay from "../../config/razorpay.js";

// models
import Carts from "../../models/cart.model.js";
import Orders from "../../models/order.model.js";
import Products from "../../models/product.model.js";

// utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";

// Create Razorpay Order
export const createRazorpayOrder = asyncHandler(async (req, res) => {
    const userId = req.user._id;
    const user = req.user;

    const cart = await Carts.findOne({ user: userId }).populate("items.product");

    if (!cart || cart.items.length === 0) {
        throw new AppError("Your cart is empty", 400);
    }

    if (
        !user.address?.street ||
        !user.address?.city ||
        !user.address?.state ||
        !user.address?.pincode
    ) {
        throw new AppError("Please update your delivery address", 400);
    }

    const orderItems = [];
    let subtotal = 0;

    for (const item of cart.items) {
        const product = item.product;

        if (!product || !product.isActive) {
            throw new AppError("One or more products are unavailable", 400);
        }

        if (product.stock < item.quantity) {
            throw new AppError(`${product.name} has insufficient stock`, 400);
        }

        const price =
            product.discountPrice != null && product.discountPrice < product.price
                ? product.discountPrice
                : product.price;

        const itemSubtotal = price * item.quantity;
        subtotal += itemSubtotal;

        orderItems.push({
            product: product._id,
            name: product.name,
            image: product.images?.[0]?.url || "",
            price,
            quantity: item.quantity,
            subtotal: itemSubtotal
        });
    }

    const shippingCharge = 0;
    const discount = 0;

    const totalAmount = Number(
        (subtotal + shippingCharge - discount).toFixed(2)
    );

    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
        throw new AppError("Invalid order amount", 400);
    }

    const orderNumber = `TM${Date.now()}${crypto.randomBytes(3).toString("hex")}`;

    const razorpayOrder = await Razorpay.orders.create({
        amount: Math.round(totalAmount * 100),
        currency: "INR",
        receipt: orderNumber,
        notes: {
            userId: userId.toString(),
            orderNumber
        }
    });

    const order = await Orders.create({
        orderNumber,
        user: userId,
        items: orderItems,
        shippingAddress: {
            name: user.name,
            mobile: user.mobile,
            street: user.address.street,
            city: user.address.city,
            state: user.address.state,
            pincode: user.address.pincode,
            country: user.address.country || "India"
        },
        subtotal,
        shippingCharge,
        discount,
        totalAmount,
        paymentMethod: "razorpay",
        paymentStatus: "pending",
        orderStatus: "pending",
        paymentDetails: {
            razorpayOrderId: razorpayOrder.id
        }
    });

    return res.status(201).json({
        success: true,
        message: "Payment order created successfully",
        order,
        razorpay: {
            key: process.env.RAZORPAY_KEY_ID,
            orderId: razorpayOrder.id,
            amount: razorpayOrder.amount,
            currency: razorpayOrder.currency
        }
    });
});

// Verify Razorpay Payment
export const verifyRazorpayPayment = asyncHandler(async (req, res) => {
    const userId = req.user._id;

    const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature
    } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        throw new AppError("Payment details are missing", 400);
    }

    const order = await Orders.findOne({
        user: userId,
        "paymentDetails.razorpayOrderId": razorpay_order_id
    });

    if (!order) {
        throw new AppError("Order not found", 404);
    }

    if (order.paymentStatus === "paid") {
        return res.status(200).json({
            success: true,
            message: "Payment already verified",
            order
        });
    }

    if (order.paymentStatus !== "pending") {
        throw new AppError("Order is not pending payment", 400);
    }

    const secret = process.env.RAZORPAY_KEY_SECRET?.trim();

    if (!secret) {
        throw new AppError("Razorpay configuration error", 500);
    }

    // Verify payment signature
    const generatedSignature = crypto
        .createHmac("sha256", secret)
        .update(`${order.paymentDetails.razorpayOrderId}|${razorpay_payment_id}`)
        .digest("hex");

    const signatureBuffer = Buffer.from(generatedSignature, "hex");
    const receivedBuffer = Buffer.from(razorpay_signature, "hex");

    const isSignatureValid =
        /^[a-f0-9]{64}$/i.test(razorpay_signature) &&
        signatureBuffer.length === receivedBuffer.length &&
        crypto.timingSafeEqual(signatureBuffer, receivedBuffer);

    if (!isSignatureValid) {
        throw new AppError("Invalid payment signature", 400);
    }

    // Fetch payment from Razorpay
    let payment;

    try {
        payment = await Razorpay.payments.fetch(razorpay_payment_id);
    } catch {
        throw new AppError("Unable to verify Razorpay payment", 502);
    }

    if (payment.order_id !== order.paymentDetails.razorpayOrderId) {
        throw new AppError("Payment order mismatch", 400);
    }

    if (payment.status !== "captured") {
        throw new AppError(
            `Payment is not captured. Current status: ${payment.status}`,
            400
        );
    }

    if (payment.amount !== Math.round(order.totalAmount * 100)) {
        throw new AppError("Payment amount mismatch", 400);
    }

    if (payment.currency !== "INR") {
        throw new AppError("Invalid payment currency", 400);
    }

    // Start MongoDB transaction
    const session = await mongoose.startSession();
    let updatedOrder;

    try {
        await session.withTransaction(async () => {
            const currentOrder = await Orders.findOne({
                _id: order._id,
                user: userId,
                paymentStatus: "pending"
            }).session(session);

            if (!currentOrder) {
                throw new AppError(
                    "Order is already processed or unavailable",
                    409
                );
            }

            // Update product stock
            for (const item of currentOrder.items) {
                const product = await Products.findOneAndUpdate(
                    {
                        _id: item.product,
                        isActive: true,
                        stock: { $gte: item.quantity }
                    },
                    {
                        $inc: {
                            stock: -item.quantity
                        }
                    },
                    {
                        returnDocument: "after",
                        session
                    }
                );

                if (!product) {
                    throw new AppError(
                        `Insufficient stock for ${item.name}. Payment requires refund or manual attention.`,
                        409
                    );
                }
            }

            // Update order payment status
            updatedOrder = await Orders.findOneAndUpdate(
                {
                    _id: currentOrder._id,
                    paymentStatus: "pending"
                },
                {
                    $set: {
                        paymentStatus: "paid",
                        orderStatus: "confirmed",
                        paidAt: new Date(),
                        "paymentDetails.razorpayPaymentId": razorpay_payment_id,
                        "paymentDetails.razorpaySignature": razorpay_signature
                    }
                },
                {
                    returnDocument: "after",
                    session
                }
            );

            if (!updatedOrder) {
                throw new AppError(
                    "Unable to update order payment status",
                    409
                );
            }

            // Update cart
            const cart = await Carts.findOne({
                user: userId
            }).session(session);

            if (cart) {
                for (const purchasedItem of currentOrder.items) {
                    const cartItem = cart.items.find(
                        item =>
                            item.product.toString() ===
                            purchasedItem.product.toString()
                    );

                    if (cartItem) {
                        cartItem.quantity = Math.max(
                            0,
                            cartItem.quantity - purchasedItem.quantity
                        );
                    }
                }

                cart.items = cart.items.filter(item => item.quantity > 0);

                await cart.save({ session });
            }
        });
    } finally {
        await session.endSession();
    }

    return res.status(200).json({
        success: true,
        message: "Payment verified and order placed successfully",
        order: updatedOrder
    });
});

// Get user all orders
export const getUserOrders = asyncHandler(async (req, res) => {
    const userId = req.user._id;

    const orders = await Orders.find({ user: userId })
        .sort({ createdAt: -1 });

    res.status(200).json({
        success: true,
        message: "Orders fetched successfully",
        result: orders
    });
});