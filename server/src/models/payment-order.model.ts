import mongoose from "mongoose";
import { SUBSCRIPTION_PLANS } from "../constants/subscriptionPlans.js";

const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  orderId: { type: String, required: true, unique: true },
  plan: { type: String, enum: [SUBSCRIPTION_PLANS.PRO_MONTHLY.id, SUBSCRIPTION_PLANS.PRO_YEARLY.id], required: true },
  amount: { type: Number, required: true },
  currency: { type: String, required: true },
  paymentId: { type: String, unique: true, sparse: true },
  status: { type: String, enum: ["pending", "paid"], default: "pending" },
}, { timestamps: true });
export default mongoose.model("PaymentOrder", schema);
