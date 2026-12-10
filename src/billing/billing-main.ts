import { mustGet } from "../utils/utils";
import { formatOrderSummary } from "./billing-service";
import { cartStore } from "./cart-store";
import { getItems } from "./item-service";
import { placeOrder } from "./order-service";
import type { CheckoutSubmission } from "./types/order";
import { setupCartView } from "./ui/cart-view";
import { openCheckoutDialog, setupCheckoutDialog } from "./ui/checkout-dialog";
import { setupCheckoutView, showCheckoutMessage } from "./ui/checkout-view";
import { renderMenu } from "./ui/menu-view";
import { setupNavDrawer } from "./ui/nav-drawer";


const searchInput = mustGet<HTMLInputElement>("#searchInput");

let searchRequest = 0;

async function loadItems(text: string = ""): Promise<void> {
    const currentRequest = ++searchRequest;

    try {
        const items = await getItems(text);

        if (currentRequest !== searchRequest) return;

        renderMenu(items, (item, variant) => cartStore.add(item, variant));
    } catch (error) {
        console.error("Failed to load menu items:", error);
    }
}

/** Saves the order. If this throws, the dialog shows the error and the cart is kept. */
async function handleCheckout(submission: CheckoutSubmission): Promise<void> {
    const receipt = await placeOrder(cartStore.getItems(), submission);

    cartStore.clear();
    showCheckoutMessage(formatOrderSummary(receipt, submission.change), "success");
}

function setupSearch(): void {
    searchInput.addEventListener("input", () => {
        loadItems(searchInput.value);
    });
}

function initializeBilling(): void {
    setupCartView();
    setupCheckoutDialog(handleCheckout);
    setupCheckoutView(openCheckoutDialog);
    setupSearch();
    loadItems();
}

setupNavDrawer();
initializeBilling();
