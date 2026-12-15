BEGIN;

ALTER TABLE transactions
  ALTER COLUMN amount TYPE NUMERIC(18, 2) USING amount::text::numeric(18, 2),
  ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP,
  ADD CONSTRAINT transactions_positive_amount CHECK (amount > 0 AND amount <> 'NaN'::numeric),
  ADD CONSTRAINT transactions_distinct_accounts CHECK (account_from IS DISTINCT FROM account_to),
  DROP CONSTRAINT transactions_account_from_fkey,
  DROP CONSTRAINT transactions_account_to_fkey,
  DROP CONSTRAINT transactions_parent_id_fkey;

ALTER TABLE transactions
  ADD CONSTRAINT transactions_account_from_fkey FOREIGN KEY (account_from)
    REFERENCES accounts(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT transactions_account_to_fkey FOREIGN KEY (account_to)
    REFERENCES accounts(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT transactions_parent_id_fkey FOREIGN KEY (parent_id)
    REFERENCES transactions(id) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX users_name_key ON users(name);
CREATE INDEX accounts_user_id_idx ON accounts(user_id);
CREATE INDEX transactions_account_from_created_at_idx ON transactions(account_from, created_at);
CREATE INDEX transactions_account_to_created_at_idx ON transactions(account_to, created_at);
CREATE INDEX transactions_parent_id_idx ON transactions(parent_id);

-- Explicit seed IDs bypass SERIAL. Preserve sequences already ahead of the data.
SELECT setval('users_id_seq', GREATEST(MAX(id), (SELECT last_value FROM users_id_seq))) FROM users;
SELECT setval('accounts_id_seq', GREATEST(MAX(id), (SELECT last_value FROM accounts_id_seq))) FROM accounts;
SELECT setval('transactions_id_seq', GREATEST(MAX(id), (SELECT last_value FROM transactions_id_seq))) FROM transactions;

COMMIT;
