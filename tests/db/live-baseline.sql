-- Structure of the live database on 2026-12-30: tables, constraints and functions.
-- No data. Tests load this first, then run every file in supabase/migrations on
-- top, so each migration is proven against what production really looks like.
-- (The supabase-*.sql files in the repo root have drifted from production.)

CREATE TABLE bank_accounts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  institution text DEFAULT ''::text,
  col_date text DEFAULT ''::text,
  col_desc text DEFAULT ''::text,
  col_amount text DEFAULT ''::text,
  amount_sign text DEFAULT 'negative'::text,
  created_at timestamp with time zone DEFAULT now(),
  col_credit text
);

CREATE TABLE budget_periods (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  period_type text NOT NULL,
  period_start date NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE categories (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#4a4a4a'::text,
  description text DEFAULT ''::text,
  enabled boolean DEFAULT true,
  sort_order integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  is_system boolean NOT NULL DEFAULT false,
  recurring_kind text NOT NULL DEFAULT 'neutral'::text
);

CREATE TABLE expense_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  label text NOT NULL DEFAULT ''::text,
  budgeted numeric(12,2) DEFAULT 0,
  actual numeric(12,2) DEFAULT 0,
  note text DEFAULT ''::text,
  frequency text NOT NULL DEFAULT 'monthly'::text,
  category_id uuid,
  sort_order integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  bank_account_id uuid,
  enabled boolean NOT NULL DEFAULT true,
  due_day integer,
  due_month integer
);

CREATE TABLE global_pattern_votes (
  merchant_key text NOT NULL,
  user_id uuid NOT NULL,
  category_name text NOT NULL,
  likely_annual boolean NOT NULL DEFAULT false,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE income_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  label text NOT NULL DEFAULT ''::text,
  budgeted numeric(12,2) DEFAULT 0,
  actual numeric(12,2) DEFAULT 0,
  note text DEFAULT ''::text,
  category_id uuid,
  sort_order integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  bank_account_id uuid,
  enabled boolean NOT NULL DEFAULT true,
  due_day integer
);

CREATE TABLE payee_rules (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  pattern text NOT NULL,
  expense_item_id uuid,
  hit_count integer DEFAULT 1,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE period_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL,
  user_id uuid NOT NULL,
  item_id uuid NOT NULL,
  item_type text NOT NULL,
  budgeted numeric(12,2) DEFAULT 0,
  actual numeric(12,2) DEFAULT 0,
  flagged boolean DEFAULT false,
  flag_variance numeric(12,2),
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE recurring_due_days (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  pattern text NOT NULL,
  due_day integer,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE savings_goals (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL DEFAULT ''::text,
  type text NOT NULL DEFAULT 'Short-Term'::text,
  target numeric(12,2) DEFAULT 0,
  saved numeric(12,2) DEFAULT 0,
  monthly numeric(12,2) DEFAULT 0,
  target_date text DEFAULT ''::text,
  sort_order integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  bank_account_id uuid,
  date date,
  description text DEFAULT ''::text,
  amount numeric(12,2) DEFAULT 0,
  matched_expense_id uuid,
  matched_score numeric(4,3),
  ignored boolean DEFAULT false,
  applied boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  matched_source text,
  matched_income_id uuid
);

CREATE TABLE user_preferences (
  user_id uuid NOT NULL,
  share_payee_patterns boolean NOT NULL DEFAULT true,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE bank_accounts ADD CONSTRAINT bank_accounts_pkey PRIMARY KEY (id);
ALTER TABLE bank_accounts ADD CONSTRAINT bank_accounts_amount_sign_check CHECK ((amount_sign = ANY (ARRAY['negative'::text, 'positive'::text])));
ALTER TABLE budget_periods ADD CONSTRAINT budget_periods_user_id_period_type_period_start_key UNIQUE (user_id, period_type, period_start);
ALTER TABLE budget_periods ADD CONSTRAINT budget_periods_pkey PRIMARY KEY (id);
ALTER TABLE budget_periods ADD CONSTRAINT budget_periods_period_type_check CHECK ((period_type = ANY (ARRAY['monthly'::text, 'yearly'::text])));
ALTER TABLE categories ADD CONSTRAINT categories_pkey PRIMARY KEY (id);
ALTER TABLE categories ADD CONSTRAINT categories_recurring_kind_check CHECK ((recurring_kind = ANY (ARRAY['recurring'::text, 'everyday'::text, 'neutral'::text])));
ALTER TABLE expense_items ADD CONSTRAINT expense_items_pkey PRIMARY KEY (id);
ALTER TABLE expense_items ADD CONSTRAINT expense_items_due_day_check CHECK (((due_day IS NULL) OR ((due_day >= 1) AND (due_day <= 31))));
ALTER TABLE expense_items ADD CONSTRAINT expense_items_due_month_check CHECK (((due_month IS NULL) OR ((due_month >= 1) AND (due_month <= 12))));
ALTER TABLE expense_items ADD CONSTRAINT expense_items_frequency_check CHECK ((frequency = ANY (ARRAY['monthly'::text, 'annual'::text])));
ALTER TABLE global_pattern_votes ADD CONSTRAINT global_pattern_votes_pkey PRIMARY KEY (merchant_key, user_id);
ALTER TABLE income_items ADD CONSTRAINT income_items_pkey PRIMARY KEY (id);
ALTER TABLE income_items ADD CONSTRAINT income_items_due_day_check CHECK (((due_day IS NULL) OR ((due_day >= 1) AND (due_day <= 31))));
ALTER TABLE payee_rules ADD CONSTRAINT payee_rules_user_pattern_unique UNIQUE (user_id, pattern);
ALTER TABLE payee_rules ADD CONSTRAINT payee_rules_pkey PRIMARY KEY (id);
ALTER TABLE period_items ADD CONSTRAINT period_items_period_id_item_id_key UNIQUE (period_id, item_id);
ALTER TABLE period_items ADD CONSTRAINT period_items_pkey PRIMARY KEY (id);
ALTER TABLE period_items ADD CONSTRAINT period_items_item_type_check CHECK ((item_type = ANY (ARRAY['income'::text, 'expense'::text])));
ALTER TABLE recurring_due_days ADD CONSTRAINT recurring_due_days_user_id_pattern_key UNIQUE (user_id, pattern);
ALTER TABLE recurring_due_days ADD CONSTRAINT recurring_due_days_pkey PRIMARY KEY (id);
ALTER TABLE recurring_due_days ADD CONSTRAINT recurring_due_days_due_day_check CHECK (((due_day IS NULL) OR ((due_day >= 1) AND (due_day <= 31))));
ALTER TABLE savings_goals ADD CONSTRAINT savings_goals_pkey PRIMARY KEY (id);
ALTER TABLE savings_goals ADD CONSTRAINT savings_goals_type_check CHECK ((type = ANY (ARRAY['Short-Term'::text, 'Long-Term'::text])));
ALTER TABLE transactions ADD CONSTRAINT transactions_pkey PRIMARY KEY (id);
ALTER TABLE user_preferences ADD CONSTRAINT user_preferences_pkey PRIMARY KEY (user_id);

ALTER TABLE bank_accounts ADD CONSTRAINT bank_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE budget_periods ADD CONSTRAINT budget_periods_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE categories ADD CONSTRAINT categories_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE expense_items ADD CONSTRAINT expense_items_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL;
ALTER TABLE expense_items ADD CONSTRAINT expense_items_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL;
ALTER TABLE expense_items ADD CONSTRAINT expense_items_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE global_pattern_votes ADD CONSTRAINT global_pattern_votes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE income_items ADD CONSTRAINT income_items_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL;
ALTER TABLE income_items ADD CONSTRAINT income_items_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL;
ALTER TABLE income_items ADD CONSTRAINT income_items_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE payee_rules ADD CONSTRAINT payee_rules_expense_item_id_fkey FOREIGN KEY (expense_item_id) REFERENCES expense_items(id) ON DELETE CASCADE;
ALTER TABLE payee_rules ADD CONSTRAINT payee_rules_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE period_items ADD CONSTRAINT period_items_period_id_fkey FOREIGN KEY (period_id) REFERENCES budget_periods(id) ON DELETE CASCADE;
ALTER TABLE period_items ADD CONSTRAINT period_items_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE recurring_due_days ADD CONSTRAINT recurring_due_days_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE savings_goals ADD CONSTRAINT savings_goals_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE transactions ADD CONSTRAINT transactions_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE CASCADE;
ALTER TABLE transactions ADD CONSTRAINT transactions_matched_expense_id_fkey FOREIGN KEY (matched_expense_id) REFERENCES expense_items(id) ON DELETE SET NULL;
ALTER TABLE transactions ADD CONSTRAINT transactions_matched_income_id_fkey FOREIGN KEY (matched_income_id) REFERENCES income_items(id);
ALTER TABLE transactions ADD CONSTRAINT transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE user_preferences ADD CONSTRAINT user_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX categories_user_name_unique ON public.categories USING btree (user_id, name);

SET check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.apply_transactions_to_budget(p_user_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tx              RECORD;
  v_period_id       uuid;
  v_ptype           text;
  v_pstart          date;
  v_expense_updates int := 0;
  v_tx_applied      int := 0;
  v_income_applied  int := 0;
  v_unmatched       int := 0;
  v_unmatched_total numeric := 0;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  -- Expense debits: apply each to the period its own date falls in.
  -- Monthly items → that month's period; annual items → that year's period.
  FOR v_tx IN
    SELECT t.id, t.amount, t.date, t.matched_expense_id, ei.frequency
    FROM transactions t
    JOIN expense_items ei ON ei.id = t.matched_expense_id
    WHERE t.user_id = p_user_id
      AND t.applied = false
      AND t.ignored = false
      AND t.amount  < 0
      AND t.matched_expense_id IS NOT NULL
    ORDER BY t.date
  LOOP
    IF v_tx.frequency = 'annual' THEN
      v_ptype  := 'yearly';
      v_pstart := date_trunc('year', v_tx.date)::date;
    ELSE
      v_ptype  := 'monthly';
      v_pstart := date_trunc('month', v_tx.date)::date;
    END IF;

    v_period_id := get_or_create_period(p_user_id, v_ptype, v_pstart);

    INSERT INTO period_items (period_id, user_id, item_id, item_type, budgeted, actual)
    VALUES (v_period_id, p_user_id, v_tx.matched_expense_id, 'expense', 0, 0)
    ON CONFLICT (period_id, item_id) DO NOTHING;

    UPDATE period_items
    SET actual = COALESCE(actual, 0) + ABS(v_tx.amount)
    WHERE period_id = v_period_id
      AND item_id   = v_tx.matched_expense_id
      AND user_id   = p_user_id;
    v_expense_updates := v_expense_updates + 1;

    UPDATE transactions SET applied = true WHERE id = v_tx.id;
    v_tx_applied := v_tx_applied + 1;
  END LOOP;

  -- Income deposits: apply each to the monthly period its date falls in.
  -- Income has no annual/monthly split, so this always targets 'monthly'.
  FOR v_tx IN
    SELECT t.id, t.amount, t.date, t.matched_income_id
    FROM transactions t
    JOIN income_items ii ON ii.id = t.matched_income_id
    WHERE t.user_id = p_user_id
      AND t.applied = false
      AND t.ignored = false
      AND t.amount  > 0
      AND t.matched_income_id IS NOT NULL
    ORDER BY t.date
  LOOP
    v_pstart    := date_trunc('month', v_tx.date)::date;
    v_period_id := get_or_create_period(p_user_id, 'monthly', v_pstart);

    INSERT INTO period_items (period_id, user_id, item_id, item_type, budgeted, actual)
    VALUES (v_period_id, p_user_id, v_tx.matched_income_id, 'income', 0, 0)
    ON CONFLICT (period_id, item_id) DO NOTHING;

    UPDATE period_items
    SET actual = COALESCE(actual, 0) + v_tx.amount
    WHERE period_id = v_period_id
      AND item_id   = v_tx.matched_income_id
      AND user_id   = p_user_id;
    v_tx_applied := v_tx_applied + 1;

    UPDATE transactions SET applied = true WHERE id = v_tx.id;
  END LOOP;

  -- Legacy: income deposits identified during onboarding seeding (no
  -- specific line item, just marked informationally) — kept for transactions
  -- that predate the matched_income_id column.
  UPDATE transactions SET applied = true
  WHERE user_id = p_user_id
    AND applied = false
    AND ignored = false
    AND amount  > 0
    AND matched_source = 'income'
    AND matched_income_id IS NULL;
  GET DIAGNOSTICS v_income_applied = ROW_COUNT;

  -- Unmatched = expense debits with no budget item assigned
  SELECT COUNT(*), COALESCE(SUM(ABS(amount)), 0)
  INTO v_unmatched, v_unmatched_total
  FROM transactions
  WHERE user_id = p_user_id
    AND applied = false
    AND ignored = false
    AND amount  < 0
    AND matched_expense_id IS NULL;

  RETURN json_build_object(
    'expense_items_updated', v_expense_updates,
    'income_items_updated',  v_income_applied,
    'transactions_applied',  v_tx_applied,
    'unmatched_count',       v_unmatched,
    'unmatched_total',       v_unmatched_total
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.clear_month_import(p_user_id uuid, p_month_start date DEFAULT NULL::date)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_month_start date;
  v_month_end   date;
  v_period_id   uuid;
  v_tx_deleted  int := 0;
  v_items_reset int := 0;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_month_start := COALESCE(p_month_start, date_trunc('month', now())::date);
  v_month_end   := (v_month_start + INTERVAL '1 month - 1 day')::date;

  -- Delete transactions in this month
  DELETE FROM transactions
  WHERE user_id = p_user_id
    AND date >= v_month_start
    AND date <= v_month_end;

  GET DIAGNOSTICS v_tx_deleted = ROW_COUNT;

  -- Find the monthly period for this month and reset its actuals
  SELECT id INTO v_period_id
  FROM budget_periods
  WHERE user_id    = p_user_id
    AND period_type = 'monthly'
    AND period_start = v_month_start;

  IF v_period_id IS NOT NULL THEN
    UPDATE period_items
    SET actual = 0
    WHERE period_id = v_period_id
      AND user_id   = p_user_id;

    GET DIAGNOSTICS v_items_reset = ROW_COUNT;
  END IF;

  RETURN json_build_object(
    'transactions_deleted', v_tx_deleted,
    'period_items_reset',   v_items_reset,
    'month',                to_char(v_month_start, 'Month YYYY')
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.contribute_payee_pattern(p_pattern text, p_category_name text, p_likely_annual boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_key text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF EXISTS (SELECT 1 FROM user_preferences
             WHERE user_id = v_uid AND share_payee_patterns IS FALSE) THEN
    RETURN;
  END IF;

  IF is_personal_payment(p_pattern) THEN RETURN; END IF;

  v_key := merchant_key(p_pattern);
  IF v_key IS NULL OR length(v_key) < 4 THEN RETURN; END IF;

  IF NOT EXISTS (SELECT 1 FROM categories
                 WHERE user_id = v_uid AND name = p_category_name
                   AND NOT is_system) THEN
    RETURN;
  END IF;

  INSERT INTO global_pattern_votes (merchant_key, user_id, category_name, likely_annual)
  VALUES (v_key, v_uid, p_category_name, coalesce(p_likely_annual, false))
  ON CONFLICT (merchant_key, user_id) DO UPDATE SET
    category_name = EXCLUDED.category_name,
    likely_annual = global_pattern_votes.likely_annual OR EXCLUDED.likely_annual,
    updated_at    = now();
END $function$
;

CREATE OR REPLACE FUNCTION public.delete_user_account(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Verify the calling user matches the requested user_id
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized: cannot delete another user''s account';
  END IF;

  -- Delete all user data in dependency order
  -- (children before parents to avoid FK constraint errors)
  DELETE FROM transactions      WHERE user_id = p_user_id;
  DELETE FROM payee_rules       WHERE user_id = p_user_id;
  DELETE FROM bank_accounts     WHERE user_id = p_user_id;
  DELETE FROM expense_items     WHERE user_id = p_user_id;
  DELETE FROM income_items      WHERE user_id = p_user_id;
  DELETE FROM savings_goals     WHERE user_id = p_user_id;
  DELETE FROM categories        WHERE user_id = p_user_id;

  -- Delete the Auth user record itself.
  -- This signs out all sessions and prevents future login.
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.demote_annual_item(p_user_id uuid, p_item_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_item            RECORD;
  v_monthly_item_id uuid;
  v_tx              RECORD;
  v_month_period    uuid;
  v_moved           int := 0;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_item
  FROM expense_items
  WHERE id = p_item_id AND user_id = p_user_id AND frequency = 'annual';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Annual item not found';
  END IF;

  -- Find the monthly category-level item for this category
  SELECT id INTO v_monthly_item_id
  FROM expense_items
  WHERE user_id = p_user_id
    AND category_id = v_item.category_id
    AND frequency = 'monthly'
  ORDER BY sort_order
  LIMIT 1;

  -- Create one if the category has no monthly item
  IF v_monthly_item_id IS NULL THEN
    INSERT INTO expense_items (user_id, label, category_id, note, frequency, enabled, sort_order)
    SELECT p_user_id, c.name, c.id, '', 'monthly', true, 999
    FROM categories c
    WHERE c.id = v_item.category_id
    RETURNING id INTO v_monthly_item_id;
  END IF;

  IF v_monthly_item_id IS NULL THEN
    RAISE EXCEPTION 'Could not resolve monthly item for category';
  END IF;

  -- Move every transaction from the annual item to the monthly item
  FOR v_tx IN
    SELECT * FROM transactions
    WHERE user_id = p_user_id AND matched_expense_id = p_item_id
  LOOP
    UPDATE transactions
    SET matched_expense_id = v_monthly_item_id
    WHERE id = v_tx.id;

    -- Fold applied amounts back into that month's actuals
    IF v_tx.applied THEN
      SELECT id INTO v_month_period
      FROM budget_periods
      WHERE user_id = p_user_id
        AND period_type = 'monthly'
        AND period_start = date_trunc('month', v_tx.date)::date;

      IF v_month_period IS NOT NULL THEN
        INSERT INTO period_items (period_id, user_id, item_id, item_type, budgeted, actual)
        VALUES (v_month_period, p_user_id, v_monthly_item_id, 'expense', 0, 0)
        ON CONFLICT (period_id, item_id) DO NOTHING;

        UPDATE period_items
        SET actual = actual + ABS(v_tx.amount)
        WHERE period_id = v_month_period
          AND item_id   = v_monthly_item_id
          AND user_id   = p_user_id;
      END IF;
    END IF;

    v_moved := v_moved + 1;
  END LOOP;

  -- Keep learned payee rules working by repointing them
  UPDATE payee_rules
  SET expense_item_id = v_monthly_item_id
  WHERE user_id = p_user_id AND expense_item_id = p_item_id;

  -- Remove the annual item and its yearly period rows
  DELETE FROM period_items  WHERE item_id = p_item_id AND user_id = p_user_id;
  DELETE FROM expense_items WHERE id = p_item_id AND user_id = p_user_id;

  RETURN json_build_object(
    'transactions_moved', v_moved,
    'monthly_item_id',    v_monthly_item_id
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.ensure_period_item(p_user_id uuid, p_item_id uuid, p_item_type text, p_frequency text DEFAULT 'monthly'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_period_type text;
  v_period_id   uuid;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_period_type := CASE WHEN p_frequency = 'annual' THEN 'yearly' ELSE 'monthly' END;

  SELECT id INTO v_period_id
  FROM budget_periods
  WHERE user_id = p_user_id AND period_type = v_period_type
  ORDER BY period_start DESC
  LIMIT 1;

  IF v_period_id IS NOT NULL THEN
    INSERT INTO period_items (period_id, user_id, item_id, item_type, budgeted, actual)
    VALUES (v_period_id, p_user_id, p_item_id, p_item_type, 0, 0)
    ON CONFLICT (period_id, item_id) DO NOTHING;
  END IF;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.get_or_create_period(p_user_id uuid, p_period_type text, p_period_start date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_period_id      uuid;
  v_prev_period_id uuid;
  v_item           RECORD;
  v_prev_actual    numeric;
  v_prev_budgeted  numeric;
  v_variance_pct   numeric;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Already exists? Just return it.
  SELECT id INTO v_period_id
  FROM budget_periods
  WHERE user_id = p_user_id AND period_type = p_period_type AND period_start = p_period_start;

  IF v_period_id IS NOT NULL THEN
    RETURN v_period_id;
  END IF;

  -- Find the most recent prior period of the same type to carry forward from
  SELECT id INTO v_prev_period_id
  FROM budget_periods
  WHERE user_id = p_user_id AND period_type = p_period_type AND period_start < p_period_start
  ORDER BY period_start DESC
  LIMIT 1;

  -- Create the new period
  INSERT INTO budget_periods (user_id, period_type, period_start)
  VALUES (p_user_id, p_period_type, p_period_start)
  RETURNING id INTO v_period_id;

  IF v_prev_period_id IS NOT NULL THEN
    -- Carry forward budgeted from the previous period, flag if actual
    -- exceeded budgeted by more than 15% last time.
    FOR v_item IN
      SELECT item_id, item_type, budgeted, actual
      FROM period_items
      WHERE period_id = v_prev_period_id
    LOOP
      v_prev_budgeted := v_item.budgeted;
      v_prev_actual   := v_item.actual;
      v_variance_pct  := NULL;

      IF v_prev_budgeted > 0 THEN
        v_variance_pct := ROUND(((v_prev_actual - v_prev_budgeted) / v_prev_budgeted) * 100, 1);
      END IF;

      INSERT INTO period_items (period_id, user_id, item_id, item_type, budgeted, actual, flagged, flag_variance)
      VALUES (
        v_period_id,
        p_user_id,
        v_item.item_id,
        v_item.item_type,
        v_item.budgeted,  -- carry forward unchanged
        0,                -- new period starts with zero actual
        (v_variance_pct IS NOT NULL AND v_variance_pct > 15),
        v_variance_pct
      );
    END LOOP;
  ELSE
    -- No prior period — seed from the live item's current budgeted value
    -- (covers the very first period for a brand new user/item)
    INSERT INTO period_items (period_id, user_id, item_id, item_type, budgeted, actual)
    SELECT v_period_id, p_user_id, id, 'income', budgeted, 0
    FROM income_items WHERE user_id = p_user_id;

    IF p_period_type = 'monthly' THEN
      INSERT INTO period_items (period_id, user_id, item_id, item_type, budgeted, actual)
      SELECT v_period_id, p_user_id, id, 'expense', budgeted, 0
      FROM expense_items WHERE user_id = p_user_id AND frequency = 'monthly';
    ELSE
      INSERT INTO period_items (period_id, user_id, item_id, item_type, budgeted, actual)
      SELECT v_period_id, p_user_id, id, 'expense', budgeted, 0
      FROM expense_items WHERE user_id = p_user_id AND frequency = 'annual';
    END IF;
  END IF;

  RETURN v_period_id;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.is_personal_payment(raw text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
  SELECT coalesce(raw, '') ~* '(venmo|zelle|cash app|apple cash|square cash|person-to-person|transfer|xfer|way2save|deposit|withdrawal|payroll|\mcheck\M|\matm\M)'
$function$
;

CREATE OR REPLACE FUNCTION public.merchant_key(raw text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  s      text := upper(coalesce(raw, ''));
  toks   text[];
  out    text[] := '{}';
  t      text;
  i      int := 1;
  n      int;
  states text[] := ARRAY['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI',
    'ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT',
    'NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD',
    'TN','TX','UT','VT','VA','WA','WV','WI','WY','DC'];
  boiler text[] := ARRAY['PURCHASE','POS','DEBIT','CARD','CHECKCARD','RECURRING',
    'PAYMENT','AUTHORIZED','ON','ACH','ONLINE','PYMT'];
  procs  text[] := ARRAY['SQ','TST','SP','PP','DD','PY','CPI','TLF','CAT','AMZ','PAYPAL'];
BEGIN
  s := regexp_replace(s, '\m\d{4}[-/]\d{2}[-/]\d{2}\M', ' ', 'g');
  s := regexp_replace(s, '\m\d{2}[-/]\d{2}[-/]\d{4}\M', ' ', 'g');
  s := regexp_replace(s, '\m\d{2}[-/]\d{2}\M', ' ', 'g');
  s := regexp_replace(s, '\m(DEBIT CARD|RECURRING PYMT|RECURRING PAYMENT|POS PURCHASE|POS DEBIT|ONLINE PMT)\M', ' ', 'g');
  toks := string_to_array(btrim(regexp_replace(s, '\s+', ' ', 'g')), ' ');
  n := coalesce(array_length(toks, 1), 0);

  WHILE i <= n AND (toks[i] = ANY(boiler)
                    OR toks[i] ~ '^\d{1,4}$'
                    OR toks[i] ~ '^\d{1,2}/\d{1,2}(/\d{2,4})?$') LOOP
    i := i + 1;
  END LOOP;

  WHILE i <= n AND coalesce(array_length(out, 1), 0) < 3 LOOP
    t := toks[i];
    EXIT WHEN t ~ '^[\d\-/.]+$' OR t ~ '#' OR t ~ 'X{3,}' OR t = ANY(states);
    t := regexp_replace(t, '\d+', '', 'g');
    IF t ~ '\*[A-Z]{1,6}$' AND split_part(t, '*', 1) <> ''
       AND split_part(t, '*', 1) <> ALL(procs) THEN
      t := regexp_replace(t, '\*[A-Z]{1,6}$', '');
    END IF;
    IF length(regexp_replace(t, '[^A-Z]', '', 'g')) >= 2 THEN
      out := out || t;
    END IF;
    i := i + 1;
  END LOOP;

  RETURN nullif(array_to_string(out, ' '), '');
END $function$
;

CREATE OR REPLACE FUNCTION public.reassign_income_transaction(p_user_id uuid, p_tx_id uuid, p_new_income_item_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tx              RECORD;
  v_period_id       uuid;
  v_month_start     date;
  v_old_item_id     uuid;
  v_reversed        boolean := false;
  v_applied_new     boolean := false;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_tx
  FROM transactions
  WHERE id = p_tx_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;

  v_old_item_id := v_tx.matched_income_id;

  IF v_tx.applied AND v_old_item_id IS NOT NULL THEN
    v_month_start := date_trunc('month', v_tx.date)::date;

    SELECT id INTO v_period_id
    FROM budget_periods
    WHERE user_id = p_user_id
      AND period_type = 'monthly'
      AND period_start = v_month_start;

    IF v_period_id IS NOT NULL THEN
      UPDATE period_items
      SET actual = GREATEST(0, actual - v_tx.amount)
      WHERE period_id = v_period_id
        AND item_id   = v_old_item_id
        AND user_id   = p_user_id;

      v_reversed := true;

      IF p_new_income_item_id IS NOT NULL THEN
        UPDATE period_items
        SET actual = actual + v_tx.amount
        WHERE period_id = v_period_id
          AND item_id   = p_new_income_item_id
          AND user_id   = p_user_id;

        v_applied_new := true;
      END IF;
    END IF;
  END IF;

  -- Assigning a real income item always means "count this transaction" —
  -- clear any prior refund/non-income-deposit exclusion and matched_source tag.
  UPDATE transactions
  SET matched_income_id = p_new_income_item_id,
      ignored = CASE WHEN p_new_income_item_id IS NOT NULL THEN false ELSE ignored END,
      matched_source = CASE WHEN p_new_income_item_id IS NOT NULL THEN 'manual' ELSE matched_source END,
      applied = CASE
        WHEN p_new_income_item_id IS NULL THEN false
        ELSE applied
      END
  WHERE id = p_tx_id AND user_id = p_user_id;

  RETURN json_build_object(
    'reversed',     v_reversed,
    'applied_new',  v_applied_new,
    'period_id',    v_period_id,
    'old_item_id',  v_old_item_id,
    'new_item_id',  p_new_income_item_id
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.reassign_transaction(p_user_id uuid, p_tx_id uuid, p_new_expense_item_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tx              RECORD;
  v_period_id       uuid;
  v_month_start     date;
  v_old_item_id     uuid;
  v_reversed        boolean := false;
  v_applied_new     boolean := false;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Load the transaction
  SELECT * INTO v_tx
  FROM transactions
  WHERE id = p_tx_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;

  v_old_item_id := v_tx.matched_expense_id;

  -- If already applied, reverse the old actual and apply to new
  IF v_tx.applied AND v_old_item_id IS NOT NULL THEN
    -- Find which period this transaction belongs to
    v_month_start := date_trunc('month', v_tx.date)::date;

    SELECT id INTO v_period_id
    FROM budget_periods
    WHERE user_id = p_user_id
      AND period_type = 'monthly'
      AND period_start = v_month_start;

    IF v_period_id IS NOT NULL THEN
      -- Reverse from old item
      UPDATE period_items
      SET actual = GREATEST(0, actual - ABS(v_tx.amount))
      WHERE period_id = v_period_id
        AND item_id   = v_old_item_id
        AND user_id   = p_user_id;

      v_reversed := true;

      -- Apply to new item (if not unmatching)
      IF p_new_expense_item_id IS NOT NULL THEN
        UPDATE period_items
        SET actual = actual + ABS(v_tx.amount)
        WHERE period_id = v_period_id
          AND item_id   = p_new_expense_item_id
          AND user_id   = p_user_id;

        v_applied_new := true;
      END IF;
    END IF;
  END IF;

  -- Update the transaction itself
  UPDATE transactions
  SET matched_expense_id = p_new_expense_item_id,
      -- If unmatching, mark as unapplied so user can re-apply later
      applied = CASE
        WHEN p_new_expense_item_id IS NULL THEN false
        ELSE applied
      END
  WHERE id = p_tx_id AND user_id = p_user_id;

  RETURN json_build_object(
    'reversed',     v_reversed,
    'applied_new',  v_applied_new,
    'period_id',    v_period_id,
    'old_item_id',  v_old_item_id,
    'new_item_id',  p_new_expense_item_id
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.soft_reset_budget(p_user_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tx_deleted      int := 0;
  v_periods_deleted int := 0;
  v_items_deleted   int := 0;
  v_goals_deleted   int := 0;
  v_rules_deleted   int := 0;
  v_cats_deleted    int := 0;
  v_banks_deleted   int := 0;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  DELETE FROM transactions   WHERE user_id = p_user_id; GET DIAGNOSTICS v_tx_deleted = ROW_COUNT;
  DELETE FROM period_items   WHERE user_id = p_user_id; GET DIAGNOSTICS v_items_deleted = ROW_COUNT;
  DELETE FROM budget_periods WHERE user_id = p_user_id; GET DIAGNOSTICS v_periods_deleted = ROW_COUNT;
  DELETE FROM income_items   WHERE user_id = p_user_id;
  DELETE FROM expense_items  WHERE user_id = p_user_id;
  DELETE FROM savings_goals  WHERE user_id = p_user_id; GET DIAGNOSTICS v_goals_deleted = ROW_COUNT;
  DELETE FROM payee_rules    WHERE user_id = p_user_id; GET DIAGNOSTICS v_rules_deleted = ROW_COUNT;
  DELETE FROM categories     WHERE user_id = p_user_id AND is_system = false; GET DIAGNOSTICS v_cats_deleted = ROW_COUNT;
  DELETE FROM bank_accounts  WHERE user_id = p_user_id; GET DIAGNOSTICS v_banks_deleted = ROW_COUNT;
  RETURN json_build_object(
    'transactions_deleted',  v_tx_deleted,
    'period_items_deleted',  v_items_deleted,
    'periods_deleted',       v_periods_deleted,
    'goals_deleted',         v_goals_deleted,
    'rules_deleted',         v_rules_deleted,
    'categories_deleted',    v_cats_deleted,
    'bank_accounts_deleted', v_banks_deleted
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.suggest_categories(p_descriptions text[])
 RETURNS TABLE(description text, category_name text, likely_annual boolean, contributors integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  min_contributors constant int := 2;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  RETURN QUERY
  WITH input AS (
    SELECT DISTINCT d FROM unnest(p_descriptions[1:5000]) AS d WHERE d IS NOT NULL
  ), keyed AS (
    SELECT d, merchant_key(d) AS k FROM input WHERE NOT is_personal_payment(d)
  ), shared_keys AS (
    SELECT v.merchant_key, count(*)::int AS voters
    FROM global_pattern_votes v
    GROUP BY v.merchant_key
    HAVING count(*) >= min_contributors
  ), best_category AS (
    SELECT DISTINCT ON (v.merchant_key)
           v.merchant_key, v.category_name,
           count(*) FILTER (WHERE v.likely_annual) * 2 > count(*) AS annual
    FROM global_pattern_votes v
    JOIN shared_keys s USING (merchant_key)
    GROUP BY v.merchant_key, v.category_name
    ORDER BY v.merchant_key, count(*) DESC, v.category_name
  )
  SELECT DISTINCT ON (kd.d) kd.d, b.category_name, b.annual, s.voters
  FROM keyed kd
  JOIN shared_keys s
    ON kd.k = s.merchant_key OR left(kd.k, length(s.merchant_key) + 1) = s.merchant_key || ' '
  JOIN best_category b ON b.merchant_key = s.merchant_key
  ORDER BY kd.d, length(s.merchant_key) DESC;
END $function$
;
