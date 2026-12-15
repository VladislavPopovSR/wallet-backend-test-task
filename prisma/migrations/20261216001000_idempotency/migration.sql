ALTER TABLE transactions ADD COLUMN idempotency_key VARCHAR(128);
CREATE UNIQUE INDEX transactions_idempotency_key_key ON transactions(idempotency_key);
