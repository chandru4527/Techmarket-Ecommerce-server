import mongoose from "mongoose";

const { Schema, model } = mongoose;

const productSchema = new Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    slug: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    description: {
        type: String,
        required: true
    },
    brand: {
        type: String,
        required: true,
        trim: true
    },
    category: {
        type: Schema.Types.ObjectId,
        ref: "Category",
        required: true
    },
    subCategory: {
        type: String,
        trim: true
    },
    images: [{
        url: {
            type: String,
            required: true
        },
        alt: {
            type: String,
            default: ""
        }
    }],
    price: {
        type: Number,
        required: true,
        min: 0
    },
    discountPrice: {
        type: Number,
        min: 0,
        default: null
    },
    stock: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    specifications: {
        type: Schema.Types.Mixed,
        default: {}
    },
    warranty: {
        type: String,
        default: "6 Month Warranty"
    },
    highlights: [{
        type: String,
        trim: true
    }],
    tags: [{
        type: String,
        lowercase: true,
        trim: true
    }],
    isFeatured: {
        type: Boolean,
        default: false
    },
    isActive: {
        type: Boolean,
        default: true
    },
}, {
    timestamps: true,
    versionKey: false
});

productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ brand: 1 });
productSchema.index({ price: 1 });
productSchema.index({ name: "text", description: "text", tags: "text" });

const Products = model("Product", productSchema);

export default Products;