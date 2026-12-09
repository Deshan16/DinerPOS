/** Sent to the backend. Prices are never sent: the backend reads them from the database. */
export interface CheckoutLine {
    variant_id: number;
    quantity: number;
}

/** Returned by the backend after the order is saved. `total` is a decimal string. */
export interface OrderReceipt {
    order_id: number;
    date: string;
    time: string;
    total: string;
}