import { mustGet } from "../utils/utils";
import { cartStore } from "./cart-store";
import { getItems } from "./item-service";
import { setupCartView } from "./ui/cart-view";
import { renderMenu } from "./ui/menu-view";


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

function setupSearch(): void {
    searchInput.addEventListener("input", () => {
        loadItems(searchInput.value);
    });
}

function initializeBilling(): void {
    setupCartView();
    setupSearch();
    loadItems();
}

initializeBilling();