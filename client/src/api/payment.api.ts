import { api } from "../lib/axios";

export type PaidPlan = "pro-monthly" | "pro-yearly";
interface Order { orderId: string; amount: number; currency: string; keyId: string }
interface CheckoutResult { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface CheckoutOptions {
  key: string; amount: number; currency: string; order_id: string; name: string;
  handler: (result: CheckoutResult) => void; modal: { ondismiss: () => void };
}
interface CheckoutInstance { open(): void; on(event: "payment.failed", callback: () => void): void }
declare global {
  interface Window { Razorpay?: new (options: CheckoutOptions) => CheckoutInstance }
}
let loading: Promise<void> | undefined;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!loading) loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => window.Razorpay ? resolve() : reject(new Error("Checkout unavailable."));
    script.onerror = () => { script.remove(); reject(new Error("Checkout unavailable.")); };
    document.head.appendChild(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}
export async function purchasePlan(plan: PaidPlan): Promise<void> {
  await loadCheckout();
  const { data: order } = await api.post<Order>("/api/payment/create-order", { plan });
  const Checkout = window.Razorpay;
  if (!Checkout) throw new Error("Checkout unavailable.");
  await new Promise<void>((resolve, reject) => {
    const checkout = new Checkout({ key: order.keyId, amount: order.amount, currency: order.currency,
      order_id: order.orderId, name: "CareerBoost AI",
      handler: result => {
        void api.post("/api/payment/verify", { orderId: result.razorpay_order_id,
          paymentId: result.razorpay_payment_id, signature: result.razorpay_signature })
          .then(() => resolve(), () => reject(new Error("Payment verification is pending. Check billing before paying again.")));
      },
      modal: { ondismiss: () => reject(new Error("Checkout closed.")) },
    });
    checkout.on("payment.failed", () => reject(new Error("Payment failed.")));
    checkout.open();
  });
}
