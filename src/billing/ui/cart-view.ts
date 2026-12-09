import { mustGet } from "../../utils/utils";
import { calculateLineTotal, calculateSubtotal, formatPrice } from "../billing-service";
import { cartStore } from "../cart-store";
import type { CartItem } from "../types/cart";

const cartItems = mustGet<HTMLDivElement>("#cartItems");
const cartCount = mustGet<HTMLSpanElement>("#cartCount");
const subtotalElement = mustGet<HTMLSpanElement>("#subtotal");

export function renderCart(items: CartItem[]): void {
    cartItems.replaceChildren();

    const totalQuantity = items.reduce((total, item) => total + item.quantity, 0);
    cartCount.textContent = String(totalQuantity);

    subtotalElement.textContent = formatPrice(calculateSubtotal(items));

    if (items.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "empty-cart";
        emptyMessage.textContent = "Your cart is empty";

        cartItems.append(emptyMessage);
        return;
    }

    items.forEach(item => {
        const cartItem = document.createElement("div");
        cartItem.className = "cart-item";

        const details = document.createElement("div");
        details.className = "cart-item-details";

        const name = document.createElement("h4");
        name.textContent = item.item_name;

        const variant = document.createElement("p");
        variant.textContent = item.variant_name;

        const price = document.createElement("p");
        price.textContent = formatPrice(item.unit_price);

        details.append(name, variant, price);

        const controls = document.createElement("div");
        controls.className = "quantity-controls";

        const decreaseButton = document.createElement("button");
        decreaseButton.textContent = "−";
        decreaseButton.addEventListener("click", () => cartStore.decrease(item.variant_id));

        const quantity = document.createElement("span");
        quantity.textContent = String(item.quantity);

        const increaseButton = document.createElement("button");
        increaseButton.textContent = "+";
        increaseButton.addEventListener("click", () => cartStore.increase(item.variant_id));

        controls.append(decreaseButton, quantity, increaseButton);

        const lineTotal = document.createElement("p");
        lineTotal.className = "cart-line-total";
        lineTotal.textContent = formatPrice(calculateLineTotal(item));

        const removeButton = document.createElement("button");
        removeButton.className = "remove-button";
        removeButton.textContent = "Remove";
        removeButton.addEventListener("click", () => cartStore.remove(item.variant_id));

        cartItem.append(details, controls, lineTotal, removeButton);
        cartItems.append(cartItem);
    });
}

export function setupCartView(): void {
    cartStore.subscribe(renderCart);
}