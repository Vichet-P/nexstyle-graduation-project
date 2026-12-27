import { test } from "@playwright/test";

test.describe("VNPay sandbox checkout", () => {
  for (const outcome of ["success", "cancel", "fail"] as const) {
    test.fixme(`Stub VNPay sandbox ${outcome} callbacks`, async () => {
      // TODO: Create this test's own pending VNPAY order and emulate the chosen
      // gateway outcome with signed callback parameters and a test-only secret.
      // Deliver the return/IPN requests to the test backend, then assert the
      // resulting payment state. Cancel/fail must not deduct stock or add points.
      // Keep external gateway navigation stubbed; no live payment is submitted.
    });
  }

  test.fixme("Verify PAID status, stock deduction, and reward points allocation on success", async () => {
    // TODO: Record customer points and product/size stock before a signed
    // successful IPN. Assert PAID, PREPARING, transaction reference, an empty
    // cart, stock reduced by ordered quantities, and floor(totalVND / 100000)
    // points added. Read the resulting backend state rather than mocking it.
  });

  test.fixme("Verify idempotency (reloading the success callback doesn't duplicate deductions/rewards)", async () => {
    // TODO: Deliver a successful callback, snapshot stock and points, then
    // replay the same IPN and reload the corresponding return callback.
    // Assert stock, points, and payment state remain unchanged after replay.
  });
});
