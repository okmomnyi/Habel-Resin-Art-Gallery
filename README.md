# Habel Resin Art Gallery

E-commerce storefront and studio administration for original resin artwork.

Signed-in customers stay in the storefront at `/account`. Overview shows the latest published artwork and a link to the customer's most recent order. Orders & returns and Custom artwork keep purchase and commission activity separate. Profile groups contact details, email verification, delivery addresses, and optional studio emails; editing forms open on request.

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

## Showcase catalog

Run `npm run catalog:seed-showcase` only when you want to populate the storefront with preview content. It creates three clearly marked sample products with zero stock, three sample categories, and illustrative Pexels photos by Jill Burrow, Mavluda Tashbaeva, Merve Bayar, and Thirdman. [Pexels license](https://www.pexels.com/license/). Replace the sample copy and photos with approved studio inventory before accepting orders.

Keep secrets in `.env` or the deployment host's secret manager. Do not commit `.env` files, private keys, or credentials.
