/**
 * How much of a Paystack payment counts toward the order, in kobo.
 *
 * When the Paystack account passes its fee on to the customer, `amount` is what the customer was charged
 * (order + fee) and `requested_amount` is what we actually asked for. Comparing `amount` to the order total
 * would reject a perfectly good payment, so we compare what we asked for, provided at least that much was paid.
 * A short payment returns what was really paid, so it fails the total check.
 */
export function paidTowardOrderKobo(data: { amount?: unknown; requested_amount?: unknown } | null | undefined): number {
  const amount = Number(data?.amount ?? 0);
  const requested = Number(data?.requested_amount ?? 0);
  return requested > 0 && amount >= requested ? requested : amount;
}
