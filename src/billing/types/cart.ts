export interface CartItem {
    variant_id: number;
    item_id: number;
    item_name: string;
    variant_name: string;
    image: string | null;
    unit_price: string;
    quantity: number;
}