import crypto from "crypto";
import mongoose from "mongoose";

// config
import Razorpay from "../../config/razorpay.js";

// models
import Carts from "../../models/cart.model.js";
import Orders from "../../models/orderModel.js";
import Products from "../../models/product.model.js";

// utils
import asyncHandler from "../../utils/asyncHandler.js";
import AppError from "../../utils/AppError.js";

// create razorpay order
export const createRazorpayOrder = asyncHandler(async (req, res) => {
    try {
        console.log("1. CREATE ORDER STARTED");

        const userId = req.user._id;
        const user = req.user;

        console.log("2. USER:", userId);

        const cart = await Carts.findOne({ user: userId })
            .populate("items.product");

        console.log("3. CART:", cart?._id);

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
                product.discountPrice != null &&
                    product.discountPrice < product.price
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

        console.log("4. PRODUCTS VALIDATED");

        const shippingCharge = 0;
        const discount = 0;
        const totalAmount = Number(
            (subtotal + shippingCharge - discount).toFixed(2)
        );

        if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
            throw new AppError("Invalid order amount", 400);
        }

        const orderNumber = `TM${Date.now()}${crypto.randomBytes(3).toString("hex")}`;

        console.log("5. RAZORPAY REQUEST:", {
            amount: Math.round(totalAmount * 100),
            currency: "INR"
        });

        const razorpayOrder = await Razorpay.orders.create({
            amount: Math.round(totalAmount * 100),
            currency: "INR",
            receipt: orderNumber,
            notes: {
                userId: userId.toString(),
                orderNumber
            }
        });

        console.log("6. RAZORPAY ORDER CREATED:", razorpayOrder.id);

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

        console.log("7. DATABASE ORDER CREATED:", order._id);

        res.status(201).json({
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
    } catch (error) {
        console.error("CREATE RAZORPAY ORDER ERROR:", error);
        throw error;
    }
});

// verify razorpay payment
export const verifyRazorpayPayment = asyncHandler(async (req, res) => {
    const userId = req.user._id;

    const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature
    } = req.body;

    // validate payment details
    if (
        !razorpay_order_id ||
        !razorpay_payment_id ||
        !razorpay_signature
    ) {
        throw new AppError("Payment details are missing", 400);
    }

    // find order
    const order = await Orders.findOne({
        user: userId,
        "paymentDetails.razorpayOrderId": razorpay_order_id
    });

    if (!order) {
        throw new AppError("Order not found", 404);
    }

    // prevent duplicate verification
    if (order.paymentStatus === "paid") {
        return res.status(200).json({
            success: true,
            message: "Payment already verified",
            order
        });
    }

    // verify signature
    const generatedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");

    const signatureBuffer = Buffer.from(generatedSignature, "hex");
    const receivedBuffer = Buffer.from(razorpay_signature, "hex");

    if (
        signatureBuffer.length !== receivedBuffer.length ||
        !crypto.timingSafeEqual(signatureBuffer, receivedBuffer)
    ) {
        throw new AppError("Invalid payment signature", 400);
    }

    // fetch payment from razorpay
    const payment = await Razorpay.payments.fetch(razorpay_payment_id);

    if (
        payment.order_id !== razorpay_order_id ||
        payment.status !== "captured"
    ) {
        throw new AppError("Payment has not been captured", 400);
    }

    // verify payment amount
    if (payment.amount !== Math.round(order.totalAmount * 100)) {
        throw new AppError("Payment amount mismatch", 400);
    }

    // verify currency
    if (payment.currency !== "INR") {
        throw new AppError("Invalid payment currency", 400);
    }

    // database transaction
    const session = await mongoose.startSession();

    let updatedOrder;

    try {
        await session.withTransaction(async () => {
            // check order again inside transaction
            const currentOrder = await Orders.findOne({
                _id: order._id,
                paymentStatus: "pending"
            }).session(session);

            if (!currentOrder) {
                throw new AppError(
                    "Order is already being processed",
                    409
                );
            }

            // reduce product stock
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
                        new: true,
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

            // update order payment status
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
                    new: true,
                    session
                }
            );

            if (!updatedOrder) {
                throw new AppError("Unable to update order payment status", 409);
            }

            // preserve products added after checkout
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

                cart.items = cart.items.filter(
                    item => item.quantity > 0
                );

                await cart.save({ session });
            }
        });
    } finally {
        await session.endSession();
    }

    res.status(200).json({
        success: true,
        message: "Payment verified and order placed successfully",
        order: updatedOrder
    });
});