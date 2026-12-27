import { test } from "@playwright/test";

test.describe("Customer authentication", () => {
  test.fixme("Login with active account and verify protected pages", async () => {
    // TODO: Seed an active customer fixture and sign in through /login.
    // Assert /profile, /cart, and /my-orders load for that customer.
  });

  test.fixme("Verify session persistence on reload", async () => {
    // TODO: Sign in, reload a protected page, and assert the same customer
    // remains authenticated after GET /api/auth/me completes.
  });

  test.fixme("Mock a 15-minute token expiration and verify the refresh token flow works", async () => {
    // TODO: Sign in with a real test refresh cookie, then intercept exactly one
    // protected API request with a 401 to simulate the expired access token.
    // Let POST /api/auth/refresh and the retried request reach the test backend.
    // Assert a replacement access token and a successful retried response.
    // Advancing only the browser clock does not expire the server-verified JWT.
  });

  test.fixme("Verify logout blocks protected pages", async () => {
    // TODO: Sign in, log out through the UI, and revisit a protected page.
    // Assert redirect to /login and that anonymous protected API calls get 401.
  });
});
