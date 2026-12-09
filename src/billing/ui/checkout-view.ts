import { mustGet } from "../../utils/utils";
import { cartStore } from "../cart-store";

const checkoutButton = mustGet<HTMLButtonElement>("#checkoutButton");
const checkoutMessage = mustGet<HTMLParagraphElement>("#checkoutMessage");

const idleLabel = checkoutButton.textContent?.trim() || "Checkout";
const busyLabel = "Placing order...";

export type CheckoutMessageKind = "success" | "error";

/** DOM only: no business logic. The click handler is supplied by billing-main. */
export function setupCheckoutView(onCheckout: () => void): void {
    checkoutButton.addEventListener("click", onCheckout);

    // Any cart change makes an old success/error message stale.
    cartStore.subscribe(items => {
        checkoutButton.disabled = items.length === 0;
        hideCheckoutMessage();
    });
}

/** Locks the button (and the rest of the page) while the order is being saved. */
export function setCheckoutBusy(busy: boolean): void {
    document.body.classList.toggle("is-checking-out", busy);
    checkoutButton.toggleAttribute("aria-busy", busy);
    checkoutButton.textContent = busy ? busyLabel : idleLabel;
    checkoutButton.disabled = busy || cartStore.getItems().length === 0;
}

export function showCheckoutMessage(text: string, kind: CheckoutMessageKind): void {
    checkoutMessage.textContent = text;
    checkoutMessage.className = `checkout-message checkout-message--${kind}`;
    checkoutMessage.hidden = false;
}

export function hideCheckoutMessage(): void {
    checkoutMessage.hidden = true;
    checkoutMessage.textContent = "";
}