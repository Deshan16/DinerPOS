/**
 * Checkout maths for the dialog: discount, amount payable, change.
 *
 * Pure functions: no DOM and no Tauri, so this file is easy to test.
 * The discount rules match `discount_amount` in src-tauri/src/billing/pricing.rs,
 * and the backend recalculates everything before saving.
 */
import Decimal from "decimal.js";
import type { DiscountRequest, DiscountType, PaymentMethod } from "./types/order";

export interface CheckoutInput {
    subtotal: Decimal;
    method: PaymentMethod;
    discountOn: boolean;
    discountType: DiscountType;
    /** Raw text from the discount box. */
    discountText: string;
    /** Raw text from the amount paid box. */
    paidText: string;
}

/** `none`: no discount entered. `too_high`: more than the subtotal. */
export type DiscountStatus = "none" | "ok" | "too_high";

/** `not_needed`: not cash. `empty`: left blank, treated as exact payment. */
export type PaidStatus = "not_needed" | "empty" | "too_low" | "ok";

export interface CheckoutResult {
    discount: Decimal;
    discountStatus: DiscountStatus;
    /** What to send to the backend, or `null` when there is no valid discount. */
    discountRequest: DiscountRequest | null;
    /** `subtotal - discount` */
    payable: Decimal;
    paid: Decimal | null;
    change: Decimal | null;
    paidStatus: PaidStatus;
    canComplete: boolean;
}

const ZERO = new Decimal(0);

/** Reads a non-negative number from user text. `null` for blank or invalid text. */
export function parseMoney(text: string): Decimal | null {
    const trimmed = text.trim();
    if (trimmed === "" || trimmed === ".") return null;

    try {
        const value = new Decimal(trimmed);
        return value.isFinite() && !value.isNegative() ? value : null;
    } catch {
        return null;
    }
}

function calculateDiscount(subtotal: Decimal, type: DiscountType, value: Decimal) {
    const raw = type === "percent" ? subtotal.mul(value).div(100) : value;
    const discount = raw.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    return discount.gt(subtotal) ? null : discount;
}

export function calculateCheckout(input: CheckoutInput): CheckoutResult {
    const { subtotal, method } = input;

    let discount = ZERO;
    let discountStatus: DiscountStatus = "none";
    let discountRequest: DiscountRequest | null = null;

    const discountAllowed = method === "cash";
    const discountValue = input.discountOn && discountAllowed ? parseMoney(input.discountText) : null;
    
    if (discountValue !== null) {
        const amount = calculateDiscount(subtotal, input.discountType, discountValue);

        if (amount === null) {
            discountStatus = "too_high";
        } else {
            discount = amount;
            discountStatus = "ok";
            discountRequest = { kind: input.discountType, value: discountValue.toFixed() };
        }
    }

    const payable = subtotal.minus(discount);

    let paid: Decimal | null = null;
    let change: Decimal | null = null;
    let paidStatus: PaidStatus = "not_needed";

    if (method === "cash") {
        paid = parseMoney(input.paidText);

        if (paid === null) {
            paidStatus = "empty";
        } else if (paid.lt(payable)) {
            paidStatus = "too_low";
        } else {
            paidStatus = "ok";
            change = paid.minus(payable);
        }
    }

    const paidEnough = paidStatus === "ok" || paidStatus === "not_needed";
    const canComplete = subtotal.gt(0) && discountStatus !== "too_high" && paidEnough;

    return { discount, discountStatus, discountRequest, payable, paid, change, paidStatus, canComplete };
}