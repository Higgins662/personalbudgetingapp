-- Account deletion failed for everyone with a budget.
--
-- delete_user_account listed tables by hand and never gained budget_periods
-- or period_items. Their foreign keys to auth.users were NO ACTION, so the
-- final DELETE FROM auth.users was refused and the whole function rolled
-- back, leaving the account and all its data in place.
--
-- Every user-owned table now cascades from auth.users, so a table added
-- later is covered as long as it does the same. tests/db/deletion.test.js
-- checks every table that has a user_id column.

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT k.conrelid::regclass AS tbl, k.conname
    FROM pg_constraint k
    WHERE k.contype = 'f'
      AND k.connamespace = 'public'::regnamespace
      AND k.confrelid = 'auth.users'::regclass
      AND k.confdeltype <> 'c'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE', r.tbl, r.conname);
  END LOOP;
END $$;

-- transactions → income_items had no delete rule either, so removing an
-- income source with paychecks linked to it silently failed.
ALTER TABLE transactions
  DROP CONSTRAINT transactions_matched_income_id_fkey,
  ADD  CONSTRAINT transactions_matched_income_id_fkey
       FOREIGN KEY (matched_income_id) REFERENCES income_items(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.delete_user_account(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized: cannot delete another user''s account';
  END IF;

  -- Children before parents; the login goes last and cascades to the rest.
  DELETE FROM transactions   WHERE user_id = p_user_id;
  DELETE FROM period_items   WHERE user_id = p_user_id;
  DELETE FROM budget_periods WHERE user_id = p_user_id;
  DELETE FROM auth.users     WHERE id      = p_user_id;
END;
$function$;
