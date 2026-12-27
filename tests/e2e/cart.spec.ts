import { test } from "@playwright/test";

test.describe("Authenticated cart", () => {
  test.fixme("Add product, change quantity, and verify persistence", async () => {
    // TODO: Sign in with an empty cart and seed a product with known size stock.
    // Add that size, update quantity, reload, and assert the saved quantity,
    // whole-VND line total, subtotal, and item count.
  });

  test.fixme("Attempt to exceed available stock (expect rejection)", async () => {
    // TODO: Attempt a quantity above the seeded size's available stock.
    // Assert rejection and that the persisted cart quantity remains unchanged.
  });

  test.fixme("Remove item and verify cart updates", async () => {
    // TODO: Seed a cart item, remove it through the UI, and reload.
    // Assert the item stays removed and the subtotal/count or empty state updates.
  });
});
