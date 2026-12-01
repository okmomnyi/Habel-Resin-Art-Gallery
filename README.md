# Habel Accessories

E-commerce storefront and studio administration for original resin artwork.

Signed-in customers stay in the storefront at `/account`. Overview shows the latest published artwork and a link to the customer's most recent order. Orders & returns and Custom artwork keep purchase and commission activity separate. Profile groups contact details, email verification, delivery addresses, and optional studio emails; editing forms open on request.

Cookie settings are available from the first-visit notice or **Privacy → Cookie settings**. Optional theme persistence is off until allowed; rejecting or withdrawing removes the saved theme without clearing sign-in or the cart. The site remembers the choice for one year. Cookie choices are separate from marketing email consent.

## Local development

1. Use a currently patched Node.js 22 LTS (`.nvmrc`) and PostgreSQL-compatible database access. Changing the repository runtime target does not upgrade the serving host.
2. Install dependencies with `npm ci`.
3. Copy `.env.example` to `.env` and set the required database, authentication, email, storage, and payment configuration.
4. Apply database migrations with `npm run db:deploy`.
5. Start the development server with `npm run dev` and open <http://localhost:3000>.

### Clerk MCP for sign-in development

[Workspace MCP configuration](./.mcp.json) connects VS Code Copilot to [Clerk's hosted MCP server](https://clerk.com/docs/guides/ai/mcp/clerk-mcp-server). It exposes read-only application discovery, configuration and SDK snippet tools. No Clerk API key belongs in this file.

In a Copilot session for this repository, run **Chat: Open Customizations → MCP Servers → clerk**. Start the server and choose **Authenticate** when prompted. In the browser, select only the intended Clerk workspace and review the OAuth permissions; those permissions can be broader than this project's tool list. Verify the connection by asking Copilot to run Clerk's `whoami`.

MCP access is for developers. The storefront uses separate instance keys and does not inherit the MCP connection.

### Customer sign-in: shop passwords, Google and Apple

The password form, verification, password recovery, order ownership and staff MFA stay in the shop. No existing password hashes are imported, replaced or sent to Clerk. The separate **Habel Accessories** Clerk development app has Google and Apple enabled for web sign-in, with Clerk password and email-code sign-in turned off. Do not use the unrelated Propflow app.

1. Apply the [customer social identity migration](./prisma/migrations/20261201040000_customer_social_sign_in/migration.sql) to the intended development database, and regenerate the Prisma client. Existing account IDs and password hashes are unchanged.
2. From **Habel Accessories → Development → API keys** in the Clerk Dashboard, put the publishable key in `CLERK_PUBLISHABLE_KEY` and the secret key in `CLERK_SECRET_KEY` in your private local environment. Set `APP_URL` to the exact browser origin (including the port) and restart the app. `CLERK_SOCIAL_SIGN_IN_ENABLED` defaults to `true`; sign-in and registration show the social option only when both keys are present. An explicit `false` on the host keeps password-only sign-in. Do not paste the secret key into chat or put it in a `NEXT_PUBLIC_` variable.
3. Use **Continue with Google or Apple** on sign-in or registration. After confirming the provider, new buyers can create an account. Returning buyers confirm their verified shop email and current password once to link; even a matching email cannot silently grant access. Apple Hide My Email users can choose their original shop account instead of creating another. Subsequent social sign-ins reuse the same account and orders. A social-only buyer can set a shop password using password recovery. Staff accounts cannot use the social flow.
4. Before release, test each provider in a real browser, including Apple Hide My Email, an existing buyer's order history, ordinary password login, and sign-out. Production needs its own Clerk instance and [Google OAuth credentials](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/google) and [Apple web credentials](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/apple). Do not use development keys in the live shop.

## Quality checks

- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npm run test:checkout` runs competing buyers and payment/expiry races against a disposable local PostgreSQL cluster and mock Daraja. Requires `initdb` and `pg_ctl` on PATH; does not use the configured shop database.
- `npm run test:payments` also drives the KSh 5 flow in Chromium from artwork to cart, payment status and receipt download. Install the test browser with `npx playwright install chromium`.
- `npm run test:navigation` also exercises customer and MFA-protected admin navigation with one tap on iPhone-sized WebKit and one click on desktop Chromium. It records an external sale in the disposable database and checks the entry form and sales history at phone, tablet and desktop widths. Install the test browsers once with `npx playwright install webkit chromium`.

## Integrations

- Payments: Safaricom Daraja M-Pesa STK Push. Set `MPESA_CALLBACK_URL` to the public HTTPS **base** ending in `/api/payments/webhooks/mpesa`. The shop appends a random per-attempt path segment. Both the base and its subpaths must reach the app directly, without a login screen or redirect. Redact those paths in proxy/access logs. For Buy Goods, set `MPESA_PARTY_B` if the receiving till differs from the credential shortcode.
- Product images: Cloudflare R2. Set the S3-compatible credentials and a public custom-domain base URL. Admin image uploads pass through the authenticated app server, so browser-side R2 CORS is not required.
- Email: Brevo.

## Customer images, tracking and documents

Apply the request-tracking migration (`npm run db:deploy`) before serving the new code. Existing and new commissions get unique `ART-` references; returns get `RET-` references, separate from the shop order and courier numbers. Customers can find their commission by reference under **Account → Custom artwork**. Admins can look it up, open its reference photos, and reject an open request with a customer-facing reason. Rejection closes outstanding quotes and does not cancel a converted or paid order.

Use the **same R2 bucket** as the public catalogue, but never upload plaintext customer files there. Set `R2_CUSTOMER_ENCRYPTION_KEY` to a **stable, separate 32-byte base64url secret** on all application and worker instances for that environment. Generate it once into a secret manager, back it up, and do not replace it without re-encrypting archived objects. Product images remain public; customer objects under `customer/v1/` contain only authenticated ciphertext and random identifiers. Exclude that prefix from public artwork lifecycle/deletion rules. Only the owning customer or an MFA-verified admin can retrieve decrypted bytes through the app.

Both submission forms accept up to three JPEG, PNG, WebP or AVIF photos (4 MiB combined, 32 megapixels per image). They are decoded, oriented, resized to fit 1800px, stripped of original metadata, and re-encoded as JPEG before encryption. A bad upload fails the submission instead of silently dropping a photo.

Only a provider-verified successful payment creates a payment receipt. The buyer receives a PDF and can download the archived copy from the order detail. A late charge receives a receipt explicitly stating that the order will not be fulfilled and is under refund review. This is a payment receipt, not a tax invoice. Configure `APP_URL`, the Brevo transactional sender, R2, and the authenticated per-minute expiry job: that job also retries queued receipt archival and transactional emails if a provider is unavailable. Notifications do not require newsletter consent.

### Daraja verification and go-live check

Apply the additive [payment evidence migration](prisma/migrations/20261201000000_mpesa_confirmation/migration.sql) before deploying this version. Set `APP_URL` to the public shop origin and schedule `POST /api/cron/expire-orders` **every minute** with `Authorization: Bearer <CRON_SECRET>`. The job retries recorded callbacks and receipts; it cannot invent a missing callback. The previous unsuffixed webhook accepts only pre-upgrade attempts with a known Daraja checkout reference.

On the production VPS, use the [systemd timer](ops/systemd/habel-shop-maintenance.timer) and [oneshot service](ops/systemd/habel-shop-maintenance.service), not a second cron job. Install both under `/etc/systemd/system`, then run `systemctl daemon-reload` and `systemctl enable --now habel-shop-maintenance.timer`. The service needs `curl`, `jq`, the shop's valid HTTPS certificate on local Nginx, and a root-owned `0600` file at `/etc/habel-resin-art-gallery/cron-authorization.header` containing one `Authorization: Bearer …` line derived from the app's `CRON_SECRET`. Update that credential when rotating the cron token. Use `systemctl list-timers habel-shop-maintenance.timer` for the next run and `journalctl -u habel-shop-maintenance.service` for actual HTTP results and work counts.

The timer credential is **not** a backup of the customer-file encryption key. Without a secret manager, encrypt a recovery copy of the existing `R2_CUSTOMER_ENCRYPTION_KEY` on the VPS to a verified recovery public key whose private key is held off-server. Store only the ciphertext off the VPS, keep the recovery private key separately, and test recovery privately by decrypting a copy of an existing archived receipt. Do not generate a replacement key, send the plaintext in chat/email, or rely on another file on the same disk.

An HTTP acknowledgement means the callback was **recorded**, not that the order was paid. New attempts use a private callback URL, not a purported Safaricom signature. The shop requires the reported amount to match **both** the stored attempt and order total, and independently queries Daraja for the same checkout ID and result. A missing amount, conflicting evidence, or an uncertain prompt acknowledgement never triggers a second debit, fulfilment or a receipt automatically. Inspect **Admin → Orders → order → M-Pesa reconciliation** and compare with the merchant statement. The stock hold still expires after ten minutes. Do not dispatch or issue a refund solely from a callback, an SMS or a screenshot.

`npm run test:checkout` uses a disposable database, a mock Daraja provider, encrypted fixture storage and a mock inbox. It covers a KSh 5 order, a KSh 4 callback, missing and contradictory evidence, repeat deliveries, cancellations, delayed queries and receipt retries. It does **not** prove that Safaricom can deliver to a deployed environment.

For a live smoke test, first verify the host is using the approved production shortcode, passkey and receiver, and that R2, the transactional sender and cron are configured. From a verified test customer's normal checkout, confirm a **final total of exactly KSh 5**, including delivery and tax. Send one prompt; the account holder should approve only the expected merchant and amount on their handset. Match the order number, checkout reference, callback amount, verified status and merchant statement, then compare the emailed PDF with the authenticated download. If the prompt or callback is missing, stop and reconcile rather than paying again.

A custom artwork submission or unaccepted quotation does not generate an invoice. Accepting a quotation issues an itemised **custom artwork invoice** using the order's confirmed prices, delivery, discount and VAT snapshots. The same PDF is securely archived, emailed and available from the customer's and studio's order pages. Previously accepted custom orders can also download their invoice. No historical receipt is overwritten or re-emailed. Neither document is an eTIMS tax invoice.

Emails use the Habel Accessories sender name, a branded HTML letterhead and a plain-text alternative. Set `APP_URL` to the public HTTPS shop origin so email logos and links resolve. The PDF embeds the logo locally and needs no external images to print.

The [studio logo](docs/Logo.jpeg) is the source for the letterhead and social preview. The [compact SVG](src/app/icon.svg) is the source for browser and touch icons. To refresh the derived assets, run `node scripts/generate-brand-assets.mjs`.

## Admin team and authenticator setup

On phones (below 768px), tap **Menu** to see the studio sections. The current section is shown beside the button. Tablets and larger screens keep the sidebar.

The first administrator still uses `npm run admin:bootstrap`. On first sign-in choose **Begin setup**, scan the QR code in a TOTP authenticator (or use the manual key), enter one six-digit code, and save the recovery codes. The QR is rendered in the browser, never by an external QR service. Already-enrolled admins continue using their existing authenticator.

Admin data reads verify the server session, admin role and fresh second factor before querying studio records, including when a page is opened directly. The admin layout redirect is for navigation, not the access-control boundary.

To enable invitations, sign in as the studio owner with MFA and open **Admin → Team**. When no owner is configured, this page shows the signed-in admin’s own user ID. Set `ADMIN_OWNER_USER_ID` to the verified owner’s UUID in the server environment and restart/redeploy. Leaving it unset disables invitations; an invite never grants owner privileges. Set `APP_URL` to the public HTTPS origin in production and configure the Brevo transactional sender.

The owner can email, replace, or revoke a 24-hour single-use invitation. New recipients create a password; existing customers must present the invitation **and** confirm their current password. Promotion retains the same user and orders, ends old customer sessions, and switches the account to admin rather than providing a dual-role account. Every recipient must complete MFA before accessing the dashboard. No schema migration is required.

## Shop-owner handover

- **Notifications and saved offers:** apply the [inbox migration](prisma/migrations/20261201030000_notification_inboxes/migration.sql) before serving this release. The bell opens **Account → Notifications** for buyers or **Studio → Notifications** for MFA-verified staff. Each person's read state is private. Notifications come from real order, quotation and request records; an email delay doesn't delay the inbox. Staff can explicitly **Publish to customer notifications** in **Promotions**; existing coupon codes stay private by default. Customers can claim a published offer once, then use it from the inbox or select it under **Checkout → Saved offers**. Claims don't reserve redemptions or change marketing-email consent. Hiding an offer stops new claims; pausing or expiry also stops checkout use. Checkout enforces the final cart and redemption limits.
- **Studio notes:** only a verified customer can opt in, under **Account → Profile**. Public email links still allow withdrawal without login. Local consent changes immediately; the per-minute worker retries provider sync and sends at most one welcome job per grant. Transactional mail does not require marketing consent.
- **Before migrating newsletter data:** pause campaigns, identify every historical Brevo **newsletter** list, set `BREVO_LEGACY_NEWSLETTER_LIST_IDS` to those comma-separated IDs (use `none` only when verified that no prior newsletter list existed), and set `BREVO_NEWSLETTER_LIST_ID` to the intended current list. Do not include unrelated lists. A blank historical setting leaves legacy rows pending rather than falsely reporting removal. Apply the [core migration](prisma/migrations/20261201020000_core_handover/migration.sql) after the owner-handover migration and before serving the new code. Historical public opt-ins are withdrawn, not converted into account consent. Before sending any campaign, verify the worker has drained outstanding memberships (`SELECT count(*) FROM newsletter_subscriptions WHERE legacy_lists_pending OR sync_due_at IS NOT NULL`) and compare the intended list with Brevo. A successful worker HTTP response alone is not proof of reconciliation.
- **Verified reviews:** customers can rate an artwork and leave an optional comment from its delivered, paid order. In **Admin → Reviews**, publish or decline pending submissions. Negative feedback is not a reason to decline. Product pages display only approved reviews, without reviewer contact or order details.
- **Browse and administer:** shop price bounds are inclusive KES amounts; pages preserve the active filters. The public sitemap lists published artwork. Studio orders support number/name search and a status filter. **Activity history** shows paginated stock movements and audit metadata, not internal note contents. Sales reporting uses Kenya time: refunds reduce the original sale period and late charges are not sales.
- **Service email:** configure `CONTACT_RECIPIENT_EMAIL` for enquiries and `STUDIO_ALERT_EMAIL` for paid orders and new commissions (defaults to the configured contact inbox). Contact submission confirms **queued**, not delivered. The sender retries transient failures; buyer acknowledgements never quote the visitor's message. Keep the existing authenticated per-minute worker running.
- **Recovery rehearsal:** the integration check also requires `pg_dump` and `pg_restore` from the same PostgreSQL installation on PATH. It restores a disposable database into another database, copies an encrypted fixture object to a separate directory, starts an isolated app with the fixture key, and compares an authenticated receipt download to the original email attachment. CI runs this alongside unit, lint, type and browser checks. This is not a restore of production backups: separately schedule a private rehearsal of the owner's real backup and key before launch.
- **Add artwork:** in **Admin → Products**, choose **Save and add photos**. Leave the artwork unpublished while preparing it. Select multiple JPG, PNG, WebP or AVIF files, describe each view, then choose the cover. The gallery supports 12 photos, up to 8 MiB each. Uploaded files are decoded, stripped of original metadata and fitted within 2000 pixels. If part of a batch fails, the saved photos stay attached and the remaining selections can be retried.
- **Link instead:** use permanent HTTPS JPG, PNG, WebP or AVIF links under the public media base's `site/` or `catalog/` path, or configure extra trusted HTTPS origins in `PRODUCT_IMAGE_LINK_ORIGINS`. No credentials, query strings, private customer files or cross-product storage keys. The shop does not import a linked file; its host must keep it available.
- **Quotations:** sending a replacement withdraws earlier unaccepted offers. Email delivery is tracked separately from saving the quote; temporary failures use the existing retry worker. Apply the [handover migration](prisma/migrations/20261201010000_owner_handover/migration.sql) before deploying. It keeps only the newest sent quotation for an open quoted request and closes outstanding offers on requests no longer quoted. It does not change products, accepted orders or historical invoices.
- **Privacy and refund desk:** customers see order status and date, not staff history notes. For a late verified charge, open the order, verify the original payment, refund its full amount in M-Pesa, then record the **refund transaction reference**. For an approved return, record the actual amount and reference in **Admin → Returns**. Do not send funds a second time on a retry. The shop records completed external transfers; it does not initiate payouts.
- **Prices and policies:** checkout requires a positive whole-shilling final amount and never rounds a charge; unpayable carts and quotes do not create orders or reserve stock. No VAT registration or rate is enabled by this release. The public policies explain the implemented process; owners still need to approve their legal identity/privacy contact, retention periods, reporting and cancellation terms, and tax treatment before public sales. No unapproved deadline is enforced by this handover.
- **eTIMS:** integration is deferred pending owner confirmation. Existing PDFs are not KRA-issued tax invoices. For a future online integration, confirm the taxpayer/branch and tax classifications with the owner, select direct OSCU or a certified integrator, obtain sandbox onboarding, test invoices and credit notes (including retries), then obtain KRA approval before production. See [KRA's system-to-system integration guidance](https://www.kra.go.ke/business/etims-electronic-tax-invoice-management-system/learn-about-etims/etims-system-to-system-integration). No taxpayer data or KRA calls are part of this release.

## Showcase catalog

Run `npm run catalog:seed-showcase` only when you want to populate the storefront with preview content. It creates three clearly marked sample products with zero stock, three sample categories, and illustrative Pexels photos by Jill Burrow, Mavluda Tashbaeva, Merve Bayar, and Thirdman. [Pexels license](https://www.pexels.com/license/). Replace the sample copy and photos with approved studio inventory before accepting orders.

Keep secrets in `.env` or the deployment host's secret manager. Do not commit `.env` files, private keys, or credentials.

## Checkout test catalogue

`npm run catalog:seed-checkout` previews six clearly marked listings in **Checkout tests** using the existing showcase images. Check the target database, then run `npm run catalog:seed-checkout -- --apply` to create them and a zero-cost **Test pickup — no fulfilment** option. Five pieces start with stock and one is sold out. This is opt-in, not part of a migration or deployment. Re-running it does not replenish stock, change prices, or re-enable archived listings or disabled pickup.

In the account Overview or Shop, search by name or material, or open **Filters → In stock now**. With a verified customer account and a saved address, add a stocked test piece to the cart, select test pickup, and **Confirm order**. Stop before payment and choose **Cancel unpaid order** to release the reservation. Test pickup is for test-only carts. Before opening real sales, unpublish these test products and disable the test pickup in admin.

## Checkout stock holds

Adding to the cart or opening checkout does not reserve anything. **Confirm order** atomically reserves only the requested units of stock-tracked ready-made artwork for ten minutes. Other customers can buy any remaining units. A verified payment before expiry consumes the reservation; cancellation or timeout releases it. Retrying or opening an M-Pesa prompt does not extend the deadline. Made-to-order and explicitly untracked pieces do not reserve physical inventory.

Configure an authenticated POST to `/api/cron/expire-orders` every minute using `Authorization: Bearer <CRON_SECRET>` (32+ characters) to clean up idle orders. The next stock read, checkout or payment check also enforces expiry without waiting for cron. A verified late charge is recorded for manual refund review and never takes another customer’s stock. No automatic refund is implied. Old longer holds are capped at ten minutes from creation; no schema migration or new duration setting is required.
