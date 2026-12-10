import { mustGet } from "../../utils/utils";
import { cartStore } from "../cart-store";

const checkoutButton = mustGet<HTMLButtonElement>("#checkoutButton");
const checkoutMessage = mustGet<HTMLParagraphElement>("#checkoutMessage");

export type CheckoutMessageKind = "success" | "error";

/** The Checkout button and the message under the subtotal. DOM only: no business logic. */
export function setupCheckoutView(onCheckout: () => void): void {
    checkoutButton.addEventListener("click", onCheckout);

    // Any cart change makes an old message stale.
    cartStore.subscribe(items => {
        checkoutButton.disabled = items.length === 0;
        hideCheckoutMessage();
    });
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