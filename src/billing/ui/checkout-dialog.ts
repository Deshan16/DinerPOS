import { getErrorMessage, inputFilter, mustGet } from "../../utils/utils";
import { calculateSubtotal, calculateTotalQuantity, formatPrice } from "../billing-service";
import { cartStore } from "../cart-store";
import { calculateCheckout, type CheckoutResult } from "../checkout-calc";
import type { CheckoutSubmission, DiscountType, PaymentMethod } from "../types/order";
import { createPopup } from "./popup";

const dialog = mustGet<HTMLElement>("#checkoutDialog");
const closeButton = mustGet<HTMLButtonElement>("#checkoutClose");
const backButton = mustGet<HTMLButtonElement>("#checkoutBack");
const completeButton = mustGet<HTMLButtonElement>("#checkoutComplete");
const errorBox = mustGet<HTMLParagraphElement>("#checkoutError");

const itemsLabel = mustGet<HTMLSpanElement>("#checkoutItems");
const subtotalLabel = mustGet<HTMLSpanElement>("#checkoutSubtotal");
const discountSummaryRow = mustGet<HTMLDivElement>("#discountSummaryRow");
const discountLabel = mustGet<HTMLSpanElement>("#checkoutDiscount");
const totalLabel = mustGet<HTMLSpanElement>("#checkoutTotal");
const changeRow = mustGet<HTMLDivElement>("#changeRow");
const changeLabel = mustGet<HTMLSpanElement>("#changeAmount");

const paymentMethod = mustGet<HTMLSelectElement>("#paymentMethod");
const amountInput = mustGet<HTMLInputElement>("#amountPaid");
const discountToggle = mustGet<HTMLInputElement>("#discountToggle");
const discountRow = mustGet<HTMLDivElement>("#discountRow");
const discountType = mustGet<HTMLSelectElement>("#discountType");
const discountInput = mustGet<HTMLInputElement>("#discountValue");

const completeLabel = completeButton.textContent?.trim() || "Complete order";
const savingLabel = "Saving...";

type SubmitHandler = (submission: CheckoutSubmission) => Promise<void>;

const popup = createPopup(dialog, { onDismiss: requestClose });

let submitHandler: SubmitHandler | null = null;
let saving = false;

/**
 * Wires the dialog. `onSubmit` saves the order; if it throws, the message is shown
 * inside the dialog and the cart is kept. If it resolves, the dialog closes.
 */
export function setupCheckoutDialog(onSubmit: SubmitHandler): void {
    submitHandler = onSubmit;

    closeButton.addEventListener("click", requestClose);
    backButton.addEventListener("click", requestClose);
    completeButton.addEventListener("click", submit);

    // Everything the cashier types updates the numbers straight away.
    amountInput.addEventListener("input", () => { inputFilter(amountInput); render(); });
    discountInput.addEventListener("input", () => { inputFilter(discountInput); render(); });
    discountToggle.addEventListener("change", () => { render(); if (discountToggle.checked) discountInput.focus(); });
    discountType.addEventListener("change", render);
    paymentMethod.addEventListener("change", render);

    // Enter in any box completes the order, like pressing the main button.
    dialog.addEventListener("keydown", event => {
        const target = event.target;
        const isField = target instanceof HTMLInputElement || target instanceof HTMLSelectElement;

        if (event.key === "Enter" && isField) {
            event.preventDefault();
            void submit();
        }
    });
}

export function openCheckoutDialog(): void {
    if (cartStore.getItems().length === 0) return;

    resetForm();
    popup.open();
    amountInput.focus();
}

function requestClose(): void {
    if (saving) return;

    popup.close();
    resetForm();
}

function resetForm(): void {
    paymentMethod.value = "cash";
    amountInput.value = "";
    discountToggle.checked = false;
    discountType.value = "amount";
    discountInput.value = "";
    hideError();
    render();
}

function render(): CheckoutResult {
    const items = cartStore.getItems();
    const subtotal = calculateSubtotal(items);
    const isCash = paymentMethod.value === "cash";

    // Only cash needs an amount paid: card and QR are always paid in full.
    amountInput.disabled = !isCash;
    if (!isCash) amountInput.value = "";
    changeRow.hidden = !isCash;
    discountToggle.disabled = !isCash;
    if (!isCash) {
        discountToggle.checked = false;
        discountInput.value = "";
    }

    discountRow.hidden = !discountToggle.checked;
    discountSummaryRow.hidden = !discountToggle.checked;

    const result = calculateCheckout({
        subtotal,
        method: paymentMethod.value as PaymentMethod,
        discountOn: discountToggle.checked,
        discountType: discountType.value as DiscountType,
        discountText: discountInput.value,
        paidText: amountInput.value
    });

    itemsLabel.textContent = String(calculateTotalQuantity(items));
    subtotalLabel.textContent = formatPrice(subtotal);
    totalLabel.textContent = formatPrice(result.payable);

    const discountTooHigh = result.discountStatus === "too_high";
    discountLabel.textContent = discountTooHigh ? "Too high" : `- ${formatPrice(result.discount)}`;
    discountLabel.classList.toggle("is-error", discountTooHigh);

    changeLabel.textContent = changeText(result);
    changeLabel.classList.toggle("is-error", result.paidStatus === "too_low");

    completeButton.disabled = saving || !result.canComplete;

    return result;
}

function changeText(result: CheckoutResult): string {
    if (result.paidStatus === "too_low" && result.paid) {
        return `Short by ${formatPrice(result.payable.minus(result.paid))}`;
    }

    return formatPrice(result.change ?? "0");
}

function buildSubmission(result: CheckoutResult): CheckoutSubmission {
    return {
        paymentMethod: paymentMethod.value as PaymentMethod,
        discount: result.discountRequest,
        paid: result.paid,
        change: result.change
    };
}

async function submit(): Promise<void> {
    if (saving || !submitHandler) return;

    const result = render();
    if (!result.canComplete) return;

    setSaving(true);
    hideError();

    try {
        await submitHandler(buildSubmission(result));

        popup.close();
        resetForm();
    } catch (error) {
        console.error("Checkout failed:", error);
        showError(getErrorMessage(error));
    } finally {
        setSaving(false);
    }
}

function setSaving(value: boolean): void {
    saving = value;

    completeButton.textContent = value ? savingLabel : completeLabel;
    completeButton.toggleAttribute("aria-busy", value);
    backButton.disabled = value;
    closeButton.disabled = value;

    render();
}

function showError(text: string): void {
    errorBox.textContent = text;
    errorBox.hidden = false;
}

function hideError(): void {
    errorBox.hidden = true;
    errorBox.textContent = "";
}