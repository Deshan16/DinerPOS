import { getErrorMessage, mustGet } from "../utils/utils";
import { formatPrice } from "./billing-service";
import { cartStore } from "./cart-store";
import { getItems } from "./item-service";
import { placeOrder } from "./order-service";
import { setupCartView } from "./ui/cart-view";
import { setCheckoutBusy, setupCheckoutView, showCheckoutMessage } from "./ui/checkout-view";
import { renderMenu } from "./ui/menu-view";


const searchInput = mustGet<HTMLInputElement>("#searchInput");

let searchRequest = 0;
let checkoutInProgress = false;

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

async function handleCheckout(): Promise<void> {
    if (checkoutInProgress) return;

    const items = cartStore.getItems();
    if (items.length === 0) return;

    checkoutInProgress = true;
    setCheckoutBusy(true);

    try {
        const receipt = await placeOrder(items);

        cartStore.clear();
        showCheckoutMessage(`Order #${receipt.order_id} placed - ${formatPrice(receipt.total)}`, "success");
    } catch (error) {
        console.error("Checkout failed:", error);
        showCheckoutMessage(getErrorMessage(error), "error");
    } finally {
        checkoutInProgress = false;
        setCheckoutBusy(false);
    }
}

function setupSearch(): void {
    searchInput.addEventListener("input", () => {
        loadItems(searchInput.value);
    });
}

function initializeBilling(): void {
    setupCartView();
    setupCheckoutView(handleCheckout);
    setupSearch();
    loadItems();
}

initializeBilling();