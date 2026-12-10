//! Pure price calculations. No database and no Tauri, so everything here is unit-tested.

use rust_decimal::{Decimal, RoundingStrategy};

/// One order line with its price already looked up from the database.
#[derive(Debug, Clone, PartialEq)]
pub struct PricedLine {
    pub variant_id: i64,
    pub quantity: u32,
    pub unit_price: Decimal,
}

/// How a discount value is read: a fixed amount in Rs., or a percentage of the subtotal.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DiscountKind {
    Amount,
    Percent,
}

/// `unit_price * quantity` for a single line.
pub fn line_total(line: &PricedLine) -> Decimal {
    line.unit_price * Decimal::from(line.quantity)
}

/// Sum of every line total. An empty slice gives zero.
pub fn order_total(lines: &[PricedLine]) -> Decimal {
    lines.iter().map(line_total).sum()
}

/// The discount in Rs., rounded to 2 decimals (half away from zero).
///
/// Returns `None` when the discount is not allowed: negative, bigger than the
/// subtotal, or so large that the calculation overflows.
///
/// The frontend (`checkout-calc.ts`) uses the same rules so the screen matches what is saved.
pub fn discount_amount(subtotal: Decimal, kind: DiscountKind, value: Decimal) -> Option<Decimal> {
    if value < Decimal::ZERO {
        return None;
    }

    let raw = match kind {
        DiscountKind::Amount => value,
        DiscountKind::Percent => subtotal.checked_mul(value)?.checked_div(Decimal::ONE_HUNDRED)?,
    };

    let discount = raw.round_dp_with_strategy(2, RoundingStrategy::MidpointAwayFromZero);
    (discount <= subtotal).then_some(discount)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::str::FromStr;

    fn dec(text: &str) -> Decimal {
        Decimal::from_str(text).unwrap()
    }

    fn line(variant_id: i64, quantity: u32, price: &str) -> PricedLine {
        PricedLine { variant_id, quantity, unit_price: dec(price) }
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
        assert_eq!(order_total(&lines), dec("0.30"));
    }

    #[test]
    fn empty_order_totals_zero() {
        assert_eq!(order_total(&[]), Decimal::ZERO);
    }

    // The same vectors are checked in the frontend calculation, keep them in sync.
    #[test]
    fn discount_amount_cases() {
        use DiscountKind::{Amount, Percent};
        let cases = [
            ("2550", Amount, "300", Some("300")),
            ("2550", Percent, "10", Some("255")),
            ("33.33", Percent, "7.5", Some("2.5")),   // 2.49975 -> 2.50
            ("10.05", Percent, "50", Some("5.03")),   // 5.025   -> 5.03 (half up)
            ("1000", Percent, "100", Some("1000")),
            ("1000", Amount, "1000", Some("1000")),
            ("1000", Amount, "1000.01", None),
            ("1000", Percent, "100.01", None),
            ("1000", Amount, "-1", None),
            ("1000", Amount, "0", Some("0")),
        ];

        for (subtotal, kind, value, expected) in cases {
            let got = discount_amount(dec(subtotal), kind, dec(value));
            assert_eq!(got, expected.map(dec), "{subtotal} {kind:?} {value}");
        }
    }

    #[test]
    fn huge_percent_does_not_panic() {
        let huge = Decimal::MAX;
        assert_eq!(discount_amount(dec("1000"), DiscountKind::Percent, huge), None);
    }
}