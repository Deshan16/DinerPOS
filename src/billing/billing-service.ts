import Decimal from "decimal.js";
import { CartItem } from "./types/cart";

export function calculateLineTotal(item: CartItem): Decimal {
    return new Decimal(item.unit_price).mul(item.quantity);
}

export function calculateSubtotal(items: CartItem[]): Decimal {
    return items.reduce((total, item) => total.plus(calculateLineTotal(item)), new Decimal(0));
}

export function calculateTotalQuantity(items: CartItem[]): number {
    return items.reduce((total, item) => total + item.quantity, 0);
}

export function formatPrice(price: Decimal | string): string {
    return `Rs. ${new Decimal(price).toFixed(2)}`;
}