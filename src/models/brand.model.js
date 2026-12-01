import mongoose from "mongoose";

const { Schema, model } = mongoose;

const brandSchema = new Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ""
    },
    isActive: {
        type: Boolean,
        default: true
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    order: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true,
    versionKey: false
});

brandSchema.index({ name: 1 });
brandSchema.index({ isActive: 1, isDeleted: 1 });

const Brands = model("Brand", brandSchema);

export default Brands;