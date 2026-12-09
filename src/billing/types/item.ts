export interface ItemVariant {
    variant_id: number;
    variant: string;
    price: string;
}

export interface Item {
    item_id: number;
    item_name: string;
    category: string;
    image: string | null;
    variants: ItemVariant[];
}