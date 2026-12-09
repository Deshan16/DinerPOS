import { CartItem } from "./types/cart";
import { Item, ItemVariant } from "./types/item";


type CartListener = (items: CartItem[]) => void;

class CartStore {
    private items = new Map<number, CartItem>();
    private listeners = new Set<CartListener>();

    getItems(): CartItem[] {
        return Array.from(this.items.values());
    }

    add(item: Item, variant: ItemVariant): void {
        const existingItem = this.items.get(variant.variant_id);

        if (existingItem) {
            existingItem.quantity += 1;
        } else {
            this.items.set(variant.variant_id, {
                variant_id: variant.variant_id,
                item_id: item.item_id,
                item_name: item.item_name,
                variant_name: variant.variant,
                image: item.image,
                unit_price: variant.price,
                quantity: 1
            });
        }

        this.notify();
    }

    increase(variantId: number): void {
        const item = this.items.get(variantId);

        if (!item) return;

        item.quantity += 1;
        this.notify();
    }

    decrease(variantId: number): void {
        const item = this.items.get(variantId);

        if (!item) return;

        if (item.quantity <= 1) {
            this.items.delete(variantId);
        } else {
            item.quantity -= 1;
        }

        this.notify();
    }

    setQuantity(variantId: number, quantity: number): void {
        const item = this.items.get(variantId);

        if (!item) return;

        if (quantity <= 0) {
            this.items.delete(variantId);
        } else {
            item.quantity = quantity;
        }

        this.notify();
    }

    remove(variantId: number): void {
        this.items.delete(variantId);
        this.notify();
    }

    clear(): void {
        this.items.clear();
        this.notify();
    }

    subscribe(listener: CartListener): () => void {
        this.listeners.add(listener);
        listener(this.getItems());

        return () => this.listeners.delete(listener);
    }

    private notify(): void {
        const items = this.getItems();

        this.listeners.forEach(listener => listener(items));
    }
}

export const cartStore = new CartStore();