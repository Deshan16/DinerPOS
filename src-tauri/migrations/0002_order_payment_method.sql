-- How the customer paid. Existing orders are treated as cash.
ALTER TABLE Orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'card', 'qr'));
