// import "dotenv/config";
// import razorpay from "./src/config/razorpay.js";

// try {
//     const order = await razorpay.orders.create({
//         amount: 10000,
//         currency: "INR",
//         receipt: `test_${Date.now()}`
//     });

//     console.log("SUCCESS:", order);
// }catch (error) {
//     console.error("CREATE RAZORPAY ORDER ERROR:", error);
//     console.error("RAZORPAY DETAILS:", error.error);
//     throw error;
// }