BEGIN;
-- Existing password hashes and shop user IDs are not updated.
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
CREATE TABLE social_identities (
  issuer TEXT NOT NULL, subject TEXT NOT NULL, user_id UUID NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (issuer, subject)
);
CREATE INDEX social_identities_user_id_idx ON social_identities(user_id);
CREATE TABLE social_sign_in_tickets (
  token_hash TEXT PRIMARY KEY, session_hash TEXT NOT NULL UNIQUE,
  issuer TEXT NOT NULL, subject TEXT NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL,
  expires_at TIMESTAMP(3) NOT NULL, consumed_at TIMESTAMP(3)
);
CREATE INDEX social_sign_in_tickets_expires_at_idx ON social_sign_in_tickets(expires_at);
COMMIT;
