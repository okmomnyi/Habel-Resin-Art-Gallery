BEGIN;
ALTER TYPE "NotificationStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

-- Only an open request's most recently issued offer may still be accepted.
LOCK TABLE quotations IN SHARE ROW EXCLUSIVE MODE;
WITH ranked AS (
  SELECT q.id, r.status AS request_status,
         row_number() OVER (PARTITION BY q.custom_request_id ORDER BY q.created_at DESC, q.id DESC) AS position
  FROM quotations q JOIN custom_requests r ON r.id = q.custom_request_id
  WHERE q.status = 'SENT'
)
UPDATE quotations q SET status = 'CANCELLED'
FROM ranked r WHERE q.id = r.id AND (r.position > 1 OR r.request_status <> 'QUOTED');

CREATE UNIQUE INDEX "quotations_one_sent_per_request" ON quotations(custom_request_id) WHERE status = 'SENT';
COMMIT;
