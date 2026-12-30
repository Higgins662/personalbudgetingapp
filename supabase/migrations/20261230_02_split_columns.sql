-- Statements with separate debit and credit columns could not be saved.
--
-- The app stores amount_sign = 'split' for them (col_credit was added for
-- the same feature), but this check still only allowed the two original
-- values, so the insert was refused. In setup that surfaced on the very last
-- step, after all the categorising was done.

ALTER TABLE bank_accounts
  DROP CONSTRAINT bank_accounts_amount_sign_check,
  ADD  CONSTRAINT bank_accounts_amount_sign_check
       CHECK (amount_sign IN ('negative', 'positive', 'split'));
