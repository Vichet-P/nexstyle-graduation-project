import { test } from "@playwright/test";

test.describe("Cash-on-delivery checkout", () => {
  test.fixme("Apply promotion, verify subtotal/discount/shipping/total", async () => {
    // TODO: Seed a customer cart and an active promotion with known rules.
    // Apply the code at /checkout and assert whole-VND totals against the
    // fixture values, including discount rounding and the shipping fee.
  });

  test.fixme("Place order, clear cart, verify stock deduction", async () => {
    // TODO: Record product and size stock, then submit a COD order with valid
    // delivery details. Assert PENDING order status, paymentMethod COD, saved
    // totals, an empty cart, and exactly one deduction from both stock counts.
  });

  test.fixme("Cancel pending order, verify stock restoration", async () => {
    // TODO: Create this test's own pending COD order, then cancel it through UI.
    // Assert CANCELLED status and restoration of product and size stock.
    // Repeat cancellation and assert stock is not restored a second time.
  });
});
