import { mustGet } from "../../utils/utils";
import type { Item, ItemVariant } from "../types/item";

const foodGrid = mustGet<HTMLDivElement>("#foodGrid");

export function renderMenu(items: Item[], onAdd: (item: Item, variant: ItemVariant) => void): void {
    foodGrid.replaceChildren();

    items.forEach(item => {
        const card = document.createElement("div");
        card.className = "food-card";

        const imageContainer = document.createElement("div");
        imageContainer.className = "food-image";

        if (item.image) {
            const image = document.createElement("img");
            image.src = item.image;
            image.alt = item.item_name;
            imageContainer.append(image);
        } else {
            imageContainer.textContent = "No image";
        }

        const details = document.createElement("div");
        details.className = "food-details";

        const name = document.createElement("h3");
        name.textContent = item.item_name;

        const category = document.createElement("p");
        category.className = "food-category";
        category.textContent = item.category;

        const variants = document.createElement("div");
        variants.className = "variant-buttons";

        item.variants.forEach(variant => {
            const button = document.createElement("button");
            button.className = "variant-button";
            button.textContent = `${variant.variant} - Rs. ${variant.price}`;

            button.addEventListener("click", () => onAdd(item, variant));

            variants.append(button);
        });

        details.append(name, category, variants);
        card.append(imageContainer, details);
        foodGrid.append(card);
    });
}