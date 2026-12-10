import type Decimal from "decimal.js";

export type PaymentMethod = "cash" | "card" | "qr";
export type DiscountType = "amount" | "percent";

/** A discount as typed by the cashier. The backend turns it into an amount. */
export interface DiscountRequest {
    kind: DiscountType;
    /** Plain decimal string such as "10" or "7.5". */
    value: string;
}

/** The part of the checkout form that is saved with the order. */
export interface OrderOptions {
    paymentMethod: PaymentMethod;
    discount: DiscountRequest | null;
}

/** Everything the checkout dialog hands over when the cashier completes the order. */
export interface CheckoutSubmission extends OrderOptions {
    /** Amount the customer paid. `null` when left blank (exact payment) or not cash. */
    paid: Decimal | null;
    /** Change to give back. `null` when there is none to calculate. */
    change: Decimal | null;
}

/** One cart line sent to the backend. Prices are never sent: the backend reads them from the database. */
export interface CheckoutLine {
    variant_id: number;
    quantity: number;
}

/** Payload of the `checkout` Tauri command. */
export interface CheckoutRequest {
    lines: CheckoutLine[];
    payment_method: PaymentMethod;
    discount: DiscountRequest | null;
}

/** Returned by the backend after the order is saved. Money values are decimal strings. */
export interface OrderReceipt {
    order_id: number;
    date: string;
    time: string;
    /** Subtotal before discount. */
    total: string;
    discount: string;
    /** `total - discount`: what the customer pays. */
    payable: string;
    payment_method: PaymentMethod;
}