import mongoose from "mongoose";

const { Schema, model } = mongoose;

const orderSchema = new Schema({
    orderNumber: {
        type: String,
        required: true,
        unique: true
    },
    user: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    items: [
        {
            product: {
                type: Schema.Types.ObjectId,
                ref: "Product",
                required: true
            },
            name: {
                type: String,
                required: true
            },
            image: {
                type: String,
                default: ""
            },
            price: {
                type: Number,
                required: true
            },
            quantity: {
                type: Number,
                required: true,
                min: 1
            },
            subtotal: {
                type: Number,
                required: true
            }
        }
    ],
    shippingAddress: {
        name: {
            type: String,
            required: true
        },
        mobile: {
            type: String,
            required: true
        },
        street: {
            type: String,
            required: true
        },
        city: {
            type: String,
            required: true
        },
        state: {
            type: String,
            required: true
        },
        pincode: {
            type: String,
            required: true
        },
        country: {
            type: String,
            default: "India"
        }
    },
    subtotal: {
        type: Number,
        required: true
    },
    shippingCharge: {
        type: Number,
        default: 0
    },
    discount: {
        type: Number,
        default: 0
    },
    tax: {
        type: Number,
        default: 0,
        min: 0
    },
    totalAmount: {
        type: Number,
        required: true
    },
    paymentMethod: {
        type: String,
        enum: ["razorpay", "cod"],
        default: "razorpay"
    },
    paymentStatus: {
        type: String,
        enum: ["pending", "paid", "failed", "refunded"],
        default: "pending"
    },
    orderStatus: {
        type: String,
        enum: [
            "pending",
            "confirmed",
            "processing",
            "shipped",
            "delivered",
            "cancelled"
        ],
        default: "pending"
    },
    paymentDetails: {
        razorpayOrderId: {
            type: String,
            default: ""
        },
        razorpayPaymentId: {
            type: String,
            default: ""
        },
        razorpaySignature: {
            type: String,
            default: ""
        }
    },
    refundDetails: {
        refundId: {
            type: String,
            default: ""
        },
        refundAmount: {
            type: Number,
            default: 0,
            min: 0
        },
        refundStatus: {
            type: String,
            enum: ["none", "pending", "processed", "failed"],
            default: "none"
        },
        reason: {
            type: String,
            default: ""
        },
        refundedAt: {
            type: Date,
            default: null
        }
    },
    paidAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true,
    versionKey: false
});

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1 });
orderSchema.index({ paymentStatus: 1 });
orderSchema.index({ "paymentDetails.razorpayPaymentId": 1 });
orderSchema.index({ "refundDetails.refundStatus": 1 });

const Orders = model("Order", orderSchema);

export default Orders;