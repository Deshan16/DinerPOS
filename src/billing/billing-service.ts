import Decimal from "decimal.js";
import { CartItem } from "./types/cart";
import type { OrderReceipt } from "./types/order";

export function calculateLineTotal(item: CartItem): Decimal {
    return new Decimal(item.unit_price).mul(item.quantity);
}

export function calculateSubtotal(items: CartItem[]): Decimal {
    return items.reduce((total, item) => total.plus(calculateLineTotal(item)), new Decimal(0));
}

export function calculateTotalQuantity(items: CartItem[]): number {
    return items.reduce((total, item) => total + item.quantity, 0);
}

/** `1150` -> `"1150.00"` */
export function formatMoney(amount: Decimal | string): string {
    return new Decimal(amount).toFixed(2);
}

/** `1150` -> `"Rs. 1150.00"` */
export function formatPrice(price: Decimal | string): string {
    return `Rs. ${formatMoney(price)}`;
}

/** One line for the cart footer after an order is saved, e.g. `Order #7 placed - Rs. 2295.00 | Change Rs. 205.00` */
export function formatOrderSummary(receipt: OrderReceipt, change: Decimal | null): string {
    const parts = [`Order #${receipt.order_id} placed - ${formatPrice(receipt.payable)}`];

    if (change !== null && change.gt(0)) parts.push(`Change ${formatPrice(change)}`);

    return parts.join(" | ");
}