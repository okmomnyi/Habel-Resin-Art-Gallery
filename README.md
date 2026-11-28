# Habel Resin Art Gallery

E-commerce storefront and studio administration for original resin artwork.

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
- Product images: Cloudflare R2. Set the S3-compatible credentials and a public custom-domain base URL. Configure bucket CORS for the storefront origin to allow browser uploads.
- Email: Brevo.

Keep secrets in `.env` or the deployment host's secret manager. Do not commit `.env` files, private keys, or credentials.
