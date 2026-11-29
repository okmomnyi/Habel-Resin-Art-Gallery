# Habel Resin Art Gallery

E-commerce storefront and studio administration for original resin artwork.

Signed-in customers stay in the storefront at `/account`. Overview shows the latest published artwork and a link to the customer's most recent order. Orders & returns and Custom artwork keep purchase and commission activity separate. Profile groups contact details, email verification, delivery addresses, and optional studio emails; editing forms open on request.

Cookie settings are available from the first-visit notice or **Privacy → Cookie settings**. Optional theme persistence is off until allowed; rejecting or withdrawing removes the saved theme without clearing sign-in or the cart. The site remembers the choice for one year. Cookie choices are separate from marketing email consent.

## Local development

1. Install Node.js and PostgreSQL-compatible database access.
2. Install dependencies with `npm ci`.
3. Copy `.env.example` to `.env` and set the required database, authentication, email, storage, and payment configuration.
4. Apply database migrations with `npm run db:deploy`.
5. Start the development server with `npm run dev` and open <http://localhost:3000>.

## Quality checks

- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run build`

## Integrations

- Payments: Safaricom Daraja M-Pesa STK Push. The callback must be a publicly reachable HTTPS URL ending in `/api/payments/webhooks/mpesa`.
- Product images: Cloudflare R2. Set the S3-compatible credentials and a public custom-domain base URL. Admin image uploads pass through the authenticated app server, so browser-side R2 CORS is not required.
- Email: Brevo.

## Admin team and authenticator setup

The first administrator still uses `npm run admin:bootstrap`. On first sign-in choose **Begin setup**, scan the QR code in a TOTP authenticator (or use the manual key), enter one six-digit code, and save the recovery codes. The QR is rendered in the browser, never by an external QR service. Already-enrolled admins continue using their existing authenticator.

To enable invitations, sign in as the studio owner with MFA and open **Admin → Team**. When no owner is configured, this page shows the signed-in admin’s own user ID. Set `ADMIN_OWNER_USER_ID` to the verified owner’s UUID in the server environment and restart/redeploy. Leaving it unset disables invitations; an invite never grants owner privileges. Set `APP_URL` to the public HTTPS origin in production and configure the Brevo transactional sender.

The owner can email, replace, or revoke a 24-hour single-use invitation. New recipients create a password; existing customers must present the invitation **and** confirm their current password. Promotion retains the same user and orders, ends old customer sessions, and switches the account to admin rather than providing a dual-role account. Every recipient must complete MFA before accessing the dashboard. No schema migration is required.

## Showcase catalog

Run `npm run catalog:seed-showcase` only when you want to populate the storefront with preview content. It creates three clearly marked sample products with zero stock, three sample categories, and illustrative Pexels photos by Jill Burrow, Mavluda Tashbaeva, Merve Bayar, and Thirdman. [Pexels license](https://www.pexels.com/license/). Replace the sample copy and photos with approved studio inventory before accepting orders.

Keep secrets in `.env` or the deployment host's secret manager. Do not commit `.env` files, private keys, or credentials.

## Checkout test catalogue

`npm run catalog:seed-checkout` previews six clearly marked listings in **Checkout tests** using the existing showcase images. Check the target database, then run `npm run catalog:seed-checkout -- --apply` to create them and a zero-cost **Test pickup — no fulfilment** option. Five pieces start with stock and one is sold out. This is opt-in, not part of a migration or deployment. Re-running it does not replenish stock, change prices, or re-enable archived listings or disabled pickup.

In the account Overview or Shop, search by name or material, or open **Filters → In stock now**. With a verified customer account and a saved address, add a stocked test piece to the cart, select test pickup, and **Create order**. Stop before payment and choose **Cancel unpaid order** to release the reservation. Test pickup is for test-only carts. Before opening real sales, unpublish these test products and disable the test pickup in admin.
