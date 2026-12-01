import mongoose from "mongoose";

const { Schema, model } = mongoose;

const wishlistSchema = new Schema({
    user: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true
    },
    products: [
        {
            type: Schema.Types.ObjectId,
            ref: "Product"
        }
    ]
}, {
    timestamps: true,
    versionKey: false
});

const Wishlists = model("Wishlist", wishlistSchema);

export default Wishlists;