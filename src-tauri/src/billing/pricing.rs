//! Pure price calculations. No database and no Tauri, so everything here is unit-tested.

use rust_decimal::Decimal;

/// One order line with its price already looked up from the database.
#[derive(Debug, Clone, PartialEq)]
pub struct PricedLine {
    pub variant_id: i64,
    pub quantity: u32,
    pub unit_price: Decimal,
}

/// `unit_price * quantity` for a single line.
pub fn line_total(line: &PricedLine) -> Decimal {
    line.unit_price * Decimal::from(line.quantity)
}

/// Sum of every line total. An empty slice gives zero.
pub fn order_total(lines: &[PricedLine]) -> Decimal {
    lines.iter().map(line_total).sum()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::str::FromStr;

    fn line(variant_id: i64, quantity: u32, price: &str) -> PricedLine {
        PricedLine { variant_id, quantity, unit_price: Decimal::from_str(price).unwrap() }
    }

    #[test]
    fn line_total_multiplies_price_by_quantity() {
        assert_eq!(line_total(&line(1, 3, "700")), Decimal::from(2100));
    }

    #[test]
    fn order_total_sums_all_lines() {
        let lines = [line(1, 1, "700"), line(2, 2, "1150")];
        assert_eq!(order_total(&lines), Decimal::from(3000));
    }

    #[test]
    fn order_total_has_no_float_rounding_error() {
        let lines = [line(1, 3, "0.10")];
        assert_eq!(order_total(&lines), Decimal::from_str("0.30").unwrap());
    }

    #[test]
    fn empty_order_totals_zero() {
        assert_eq!(order_total(&[]), Decimal::ZERO);
    }
}