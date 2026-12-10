import { invoke } from "@tauri-apps/api/core";
import type { CartItem } from "./types/cart";
import type { CheckoutLine, CheckoutRequest, OrderOptions, OrderReceipt } from "./types/order";

/** Converts cart items to the minimal payload the backend needs. */
export function toCheckoutLines(items: CartItem[]): CheckoutLine[] {
    return items.map(({ variant_id, quantity }) => ({ variant_id, quantity }));
}

/** Saves the order through the `checkout` Tauri command and returns the receipt. */
export async function placeOrder(items: CartItem[], options: OrderOptions): Promise<OrderReceipt> {
    const request: CheckoutRequest = {
        lines: toCheckoutLines(items),
        payment_method: options.paymentMethod,
        discount: options.discount
    };

    return await invoke<OrderReceipt>("checkout", { request });
}