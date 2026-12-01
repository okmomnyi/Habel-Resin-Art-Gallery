BEGIN;
SET LOCAL TIME ZONE 'UTC';
ALTER TABLE reviews ADD COLUMN moderated_at TIMESTAMP(3);
UPDATE reviews SET moderated_at=created_at WHERE is_approved;
-- Do not publish or offer to moderate historical reviews without purchase evidence.
UPDATE reviews r SET is_approved=false, moderated_at=now()
WHERE NOT EXISTS (
  SELECT 1 FROM orders o JOIN order_items i ON i.order_id=o.id JOIN users u ON u.id=o.user_id
  WHERE o.id=r.order_id AND o.user_id=r.user_id AND i.product_id=r.product_id AND u.email_verified_at IS NOT NULL
    AND o.paid_at IS NOT NULL AND (o.status='DELIVERED' OR EXISTS (
      SELECT 1 FROM order_status_history h WHERE h.order_id=o.id AND h.new_status='DELIVERED'))
);
ALTER TABLE notification_logs ADD COLUMN payload JSONB;
ALTER TABLE newsletter_subscriptions
  ADD COLUMN synced_list_id INTEGER,
  ADD COLUMN legacy_lists_pending BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN sync_due_at TIMESTAMP(3),
  ADD COLUMN sync_lease_until TIMESTAMP(3),
  ADD COLUMN sync_attempts INTEGER NOT NULL DEFAULT 0;
CREATE INDEX newsletter_subscriptions_sync_due_at_idx ON newsletter_subscriptions(sync_due_at);

-- A historical public form submission is not verified-account consent.
WITH unverified AS (
  SELECT s.email FROM newsletter_subscriptions s JOIN consent_records c ON c.id=s.consent_record_id
  LEFT JOIN users u ON u.id=c.user_id
  WHERE s.unsubscribed_at IS NULL AND (u.email_verified_at IS NULL OR u.role <> 'CUSTOMER' OR lower(u.email) <> lower(s.email)
    OR lower(c.email) <> lower(s.email) OR c.source <> 'ACCOUNT_MARKETING_PREFERENCES' OR c.consent_type <> 'MARKETING' OR NOT c.granted OR c.withdrawn_at IS NOT NULL)
), withdrawn AS (
  INSERT INTO consent_records(id,email,consent_type,granted,source,notice_version,withdrawn_at)
  SELECT gen_random_uuid(),email,'MARKETING',false,'VERIFIED_ACCOUNT_REQUIRED','verified-account-v1',now() FROM unverified
  RETURNING id,email
)
UPDATE newsletter_subscriptions s SET consent_record_id=w.id,unsubscribed_at=now() FROM withdrawn w WHERE s.email=w.email;
UPDATE newsletter_subscriptions SET sync_due_at=now(),legacy_lists_pending=true;
COMMIT;
