-- Moving, undoing, promoting or re-importing a charge could lose the money
-- or count it twice.
--
-- Each function did its own arithmetic and each had a different hole:
--   reassign_transaction     only touched the MONTHLY period, so anything
--                            going to or from a yearly item was dropped or
--                            doubled; and it updated a row that might not
--                            exist, so the amount vanished
--   reassign_income_...      same missing-row hole
--   clear_month_import       left yearly totals behind, so re-importing the
--                            month added them again
--   demote_annual_item       skipped months with no period
--   promoteToAnnual (client) took the money out of TODAY'S month rather than
--                            the charge's own, and budgeted the whole
--                            category instead of the charge
--
-- Now one function decides where a transaction's amount belongs, and every
-- operation is "take it off, change the link, put it back on".

-- Where an amount lands: yearly items in the charge's year, everything else
-- in the charge's month. Creates the period or row if it isn't there yet.
-- Deliberately not clamped at zero: a refund in a month with no other
-- spending is a real negative, and clamping would make undo inexact.
CREATE OR REPLACE FUNCTION public.add_to_actual(
  p_user_id uuid, p_item_id uuid, p_item_type text, p_date date, p_delta numeric)
RETURNS void
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_yearly    boolean := p_item_type = 'expense' AND EXISTS (
    SELECT 1 FROM expense_items WHERE id = p_item_id AND frequency = 'annual');
  v_period_id uuid;
BEGIN
  v_period_id := get_or_create_period(
    p_user_id,
    CASE WHEN v_yearly THEN 'yearly' ELSE 'monthly' END,
    date_trunc(CASE WHEN v_yearly THEN 'year' ELSE 'month' END, p_date)::date);

  INSERT INTO period_items AS pi (period_id, user_id, item_id, item_type, budgeted, actual)
  VALUES (v_period_id, p_user_id, p_item_id, p_item_type, 0, p_delta)
  ON CONFLICT (period_id, item_id) DO UPDATE SET actual = coalesce(pi.actual, 0) + p_delta;
END;
$$;

-- Put a transaction's amount on its item (p_sign = 1) or take it off (-1).
-- A charge adds to spending; a refund filed under a category reduces it.
CREATE OR REPLACE FUNCTION public.post_transaction(p_tx transactions, p_sign int)
RETURNS void
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF p_tx.matched_expense_id IS NOT NULL THEN
    PERFORM add_to_actual(p_tx.user_id, p_tx.matched_expense_id, 'expense', p_tx.date, p_sign * -p_tx.amount);
  ELSIF p_tx.matched_income_id IS NOT NULL THEN
    PERFORM add_to_actual(p_tx.user_id, p_tx.matched_income_id, 'income', p_tx.date, p_sign * p_tx.amount);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_transactions_to_budget(p_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_tx              transactions;
  v_expense_updates int := 0;
  v_income_applied  int := 0;
  v_tx_applied      int := 0;
  v_unmatched       int;
  v_unmatched_total numeric;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  -- Locked, so a double click can't apply the same charge twice.
  FOR v_tx IN
    SELECT * FROM transactions
    WHERE user_id = p_user_id AND NOT applied AND NOT ignored
      AND (matched_expense_id IS NOT NULL OR matched_income_id IS NOT NULL)
    ORDER BY date
    FOR UPDATE
  LOOP
    PERFORM post_transaction(v_tx, 1);
    UPDATE transactions SET applied = true WHERE id = v_tx.id;
    v_tx_applied := v_tx_applied + 1;
    IF v_tx.matched_expense_id IS NOT NULL
      THEN v_expense_updates := v_expense_updates + 1;
      ELSE v_income_applied  := v_income_applied + 1;
    END IF;
  END LOOP;

  -- Deposits marked as income during setup before matched_income_id existed:
  -- there is no line item to add them to, only the flag to set.
  UPDATE transactions SET applied = true
  WHERE user_id = p_user_id AND NOT applied AND NOT ignored
    AND amount > 0 AND matched_source = 'income'
    AND matched_income_id IS NULL AND matched_expense_id IS NULL;

  SELECT count(*), coalesce(sum(abs(amount)), 0)
  INTO v_unmatched, v_unmatched_total
  FROM transactions
  WHERE user_id = p_user_id AND NOT applied AND NOT ignored
    AND amount < 0 AND matched_expense_id IS NULL;

  RETURN json_build_object(
    'expense_items_updated', v_expense_updates,
    'income_items_updated',  v_income_applied,
    'transactions_applied',  v_tx_applied,
    'unmatched_count',       v_unmatched,
    'unmatched_total',       v_unmatched_total);
END;
$$;

-- p_new_expense_item_id NULL = unmatch. A deposit can be filed here too: that
-- is how a refund is credited back to the category it came from.
CREATE OR REPLACE FUNCTION public.reassign_transaction(
  p_user_id uuid, p_tx_id uuid, p_new_expense_item_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_old transactions;
  v_new transactions;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT * INTO v_old FROM transactions WHERE id = p_tx_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
  IF p_new_expense_item_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM expense_items WHERE id = p_new_expense_item_id AND user_id = p_user_id
  ) THEN RAISE EXCEPTION 'Budget item not found'; END IF;

  IF v_old.applied THEN PERFORM post_transaction(v_old, -1); END IF;

  UPDATE transactions
  SET matched_expense_id = p_new_expense_item_id,
      matched_income_id  = CASE WHEN p_new_expense_item_id IS NULL THEN matched_income_id END,
      applied            = applied AND p_new_expense_item_id IS NOT NULL
  WHERE id = p_tx_id
  RETURNING * INTO v_new;

  IF v_new.applied THEN PERFORM post_transaction(v_new, 1); END IF;

  RETURN json_build_object(
    'reversed',    v_old.applied,
    'applied_new', v_new.applied,
    'old_item_id', v_old.matched_expense_id,
    'new_item_id', p_new_expense_item_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.reassign_income_transaction(
  p_user_id uuid, p_tx_id uuid, p_new_income_item_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_old transactions;
  v_new transactions;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT * INTO v_old FROM transactions WHERE id = p_tx_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
  IF p_new_income_item_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM income_items WHERE id = p_new_income_item_id AND user_id = p_user_id
  ) THEN RAISE EXCEPTION 'Income source not found'; END IF;

  IF v_old.applied THEN PERFORM post_transaction(v_old, -1); END IF;

  -- Choosing an income source always means "count this", so it clears any
  -- earlier refund or not-income mark.
  UPDATE transactions
  SET matched_income_id  = p_new_income_item_id,
      matched_expense_id = NULL,
      ignored        = ignored AND p_new_income_item_id IS NULL,
      matched_source = CASE WHEN p_new_income_item_id IS NOT NULL THEN 'manual' ELSE matched_source END,
      applied        = applied AND p_new_income_item_id IS NOT NULL
  WHERE id = p_tx_id
  RETURNING * INTO v_new;

  IF v_new.applied THEN PERFORM post_transaction(v_new, 1); END IF;

  RETURN json_build_object(
    'reversed',    v_old.applied,
    'applied_new', v_new.applied,
    'old_item_id', v_old.matched_income_id,
    'new_item_id', p_new_income_item_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_month_import(p_user_id uuid, p_month_start date DEFAULT NULL)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_start   date := date_trunc('month', coalesce(p_month_start, now()::date))::date;
  v_end     date := (date_trunc('month', coalesce(p_month_start, now()::date)) + interval '1 month')::date;
  v_tx      transactions;
  v_deleted int;
  v_reset   int := 0;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  -- Yearly items keep the rest of the year, so only this month's charges
  -- come off them. The monthly period is simply reset below.
  FOR v_tx IN
    SELECT t.* FROM transactions t
    JOIN expense_items e ON e.id = t.matched_expense_id AND e.frequency = 'annual'
    WHERE t.user_id = p_user_id AND t.applied AND t.date >= v_start AND t.date < v_end
  LOOP
    PERFORM post_transaction(v_tx, -1);
  END LOOP;

  DELETE FROM transactions WHERE user_id = p_user_id AND date >= v_start AND date < v_end;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  UPDATE period_items pi SET actual = 0
  FROM budget_periods bp
  WHERE bp.id = pi.period_id AND bp.user_id = p_user_id
    AND bp.period_type = 'monthly' AND bp.period_start = v_start;
  GET DIAGNOSTICS v_reset = ROW_COUNT;

  RETURN json_build_object(
    'transactions_deleted', v_deleted,
    'period_items_reset',   v_reset,
    'month',                to_char(v_start, 'Month YYYY'));
END;
$$;

-- Track one payee as a yearly cost: give it its own yearly item, move the
-- charge there, and budget what it actually cost.
CREATE OR REPLACE FUNCTION public.promote_to_annual(p_user_id uuid, p_tx_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_old  transactions;
  v_new  transactions;
  v_from expense_items;
  v_item uuid;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT * INTO v_old FROM transactions WHERE id = p_tx_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
  SELECT * INTO v_from FROM expense_items WHERE id = v_old.matched_expense_id AND user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assign a category first'; END IF;
  IF v_from.frequency = 'annual' THEN RETURN v_from.id; END IF;

  -- A second charge from the same payee joins its existing yearly item.
  SELECT id INTO v_item FROM expense_items
  WHERE user_id = p_user_id AND frequency = 'annual'
    AND category_id IS NOT DISTINCT FROM v_from.category_id
    AND upper(btrim(label)) = upper(btrim(v_old.description))
  LIMIT 1;
  IF v_item IS NULL THEN
    INSERT INTO expense_items (user_id, label, category_id, note, frequency, enabled, sort_order)
    VALUES (p_user_id, v_old.description, v_from.category_id, '', 'annual', true, coalesce(v_from.sort_order, 0) + 1)
    RETURNING id INTO v_item;
  END IF;

  IF v_old.applied THEN PERFORM post_transaction(v_old, -1); END IF;
  UPDATE transactions SET matched_expense_id = v_item, applied = true, ignored = false
  WHERE id = p_tx_id RETURNING * INTO v_new;
  PERFORM post_transaction(v_new, 1);

  -- Budget the charge in its own year and in any later year already open.
  INSERT INTO period_items AS pi (period_id, user_id, item_id, item_type, budgeted, actual)
  SELECT id, p_user_id, v_item, 'expense', abs(v_old.amount), 0
  FROM budget_periods
  WHERE user_id = p_user_id AND period_type = 'yearly'
    AND period_start >= date_trunc('year', v_old.date)::date
  ON CONFLICT (period_id, item_id) DO UPDATE
    SET budgeted = CASE WHEN coalesce(pi.budgeted, 0) = 0 THEN EXCLUDED.budgeted ELSE pi.budgeted END;

  RETURN v_item;
END;
$$;

CREATE OR REPLACE FUNCTION public.demote_annual_item(p_user_id uuid, p_item_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_item    expense_items;
  v_monthly uuid;
  v_tx      transactions;
  v_moved   int := 0;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT * INTO v_item FROM expense_items
  WHERE id = p_item_id AND user_id = p_user_id AND frequency = 'annual';
  IF NOT FOUND THEN RAISE EXCEPTION 'Annual item not found'; END IF;

  SELECT id INTO v_monthly FROM expense_items
  WHERE user_id = p_user_id AND category_id = v_item.category_id AND frequency = 'monthly'
  ORDER BY sort_order LIMIT 1;
  IF v_monthly IS NULL THEN
    INSERT INTO expense_items (user_id, label, category_id, note, frequency, enabled, sort_order)
    SELECT p_user_id, c.name, c.id, '', 'monthly', true, 999
    FROM categories c WHERE c.id = v_item.category_id
    RETURNING id INTO v_monthly;
  END IF;
  IF v_monthly IS NULL THEN RAISE EXCEPTION 'Could not resolve monthly item for category'; END IF;

  -- The yearly rows go with the item, so there is nothing to take off first.
  FOR v_tx IN
    UPDATE transactions SET matched_expense_id = v_monthly
    WHERE user_id = p_user_id AND matched_expense_id = p_item_id
    RETURNING *
  LOOP
    IF v_tx.applied THEN PERFORM post_transaction(v_tx, 1); END IF;
    v_moved := v_moved + 1;
  END LOOP;

  UPDATE payee_rules SET expense_item_id = v_monthly
  WHERE user_id = p_user_id AND expense_item_id = p_item_id;
  DELETE FROM period_items  WHERE item_id = p_item_id AND user_id = p_user_id;
  DELETE FROM expense_items WHERE id = p_item_id AND user_id = p_user_id;

  RETURN json_build_object('transactions_moved', v_moved, 'monthly_item_id', v_monthly);
END;
$$;

-- New functions are callable by everyone until told otherwise. The two
-- helpers trust their caller, so nobody may call them over the API.
REVOKE ALL ON FUNCTION public.add_to_actual(uuid, uuid, text, date, numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.post_transaction(transactions, int)            FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.promote_to_annual(uuid, uuid)                  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_to_annual(uuid, uuid) TO authenticated;
