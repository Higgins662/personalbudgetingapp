-- First-time setup saves everything or nothing.
--
-- It used to be a dozen separate requests from the browser. If one failed,
-- the earlier ones stayed, and trying again added a second copy of every
-- account, category line and transaction.
--
-- The plan comes from src/lib/setupPlan.js. Rows point at each other by
-- position in their list (account 0, item 3...), because nothing has an id yet.
CREATE OR REPLACE FUNCTION public.create_budget(p_user_id uuid, p_plan jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_accounts uuid[] := '{}';
  v_income   uuid[] := '{}';
  v_items    uuid[] := '{}';
  v_id       uuid;
  r          jsonb;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  -- One at a time per user, so a double click can't set up twice.
  PERFORM pg_advisory_xact_lock(hashtextextended('create_budget' || p_user_id, 0));
  IF EXISTS (SELECT 1 FROM income_items  WHERE user_id = p_user_id)
  OR EXISTS (SELECT 1 FROM expense_items WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'Your budget is already set up.';
  END IF;

  INSERT INTO categories (user_id, name, color, description, enabled, is_system, sort_order, recurring_kind)
  SELECT p_user_id, c->>'name', c->>'color', coalesce(c->>'description', ''), coalesce((c->>'enabled')::boolean, true),
         coalesce((c->>'is_system')::boolean, false), coalesce((c->>'sort_order')::int, 1000), coalesce(c->>'recurring_kind', 'neutral')
  FROM jsonb_array_elements(p_plan->'categories') c
  ON CONFLICT (user_id, name) DO NOTHING;

  FOR r IN SELECT * FROM jsonb_array_elements(p_plan->'accounts') LOOP
    INSERT INTO bank_accounts (user_id, name, col_date, col_desc, col_amount, col_credit, amount_sign)
    VALUES (p_user_id, r->>'name', r->>'col_date', r->>'col_desc', r->>'col_amount', r->>'col_credit', r->>'amount_sign')
    RETURNING id INTO v_id;
    v_accounts := v_accounts || v_id;
  END LOOP;

  FOR r IN SELECT * FROM jsonb_array_elements(p_plan->'income') LOOP
    INSERT INTO income_items (user_id, label, budgeted, sort_order)
    VALUES (p_user_id, r->>'label', (r->>'budgeted')::numeric, cardinality(v_income))
    RETURNING id INTO v_id;
    v_income := v_income || v_id;
  END LOOP;

  FOR r IN SELECT * FROM jsonb_array_elements(p_plan->'items') LOOP
    INSERT INTO expense_items (user_id, label, category_id, frequency, budgeted, sort_order)
    SELECT p_user_id, r->>'label', c.id, r->>'frequency', (r->>'budgeted')::numeric, cardinality(v_items)
    FROM categories c WHERE c.user_id = p_user_id AND c.name = r->>'category'
    RETURNING id INTO STRICT v_id;
    v_items := v_items || v_id;
  END LOOP;

  INSERT INTO savings_goals (user_id, name, type, target, saved, monthly, target_date, sort_order)
  SELECT p_user_id, g.name, g.type, g.target, g.saved, g.monthly, g.target_date, g.sort_order
  FROM jsonb_populate_recordset(NULL::savings_goals, p_plan->'goals') g;

  INSERT INTO transactions (user_id, bank_account_id, date, description, amount,
                            matched_expense_id, matched_income_id, matched_source, ignored, applied)
  SELECT p_user_id, v_accounts[(t->>'account')::int + 1], (t->>'date')::date, t->>'description', (t->>'amount')::numeric,
         v_items[(t->>'item')::int + 1], v_income[(t->>'income')::int + 1], t->>'source', (t->>'ignored')::boolean, false
  FROM jsonb_array_elements(p_plan->'transactions') t;

  INSERT INTO payee_rules (user_id, pattern, expense_item_id)
  SELECT p_user_id, x->>'pattern', v_items[(x->>'item')::int + 1]
  FROM jsonb_array_elements(p_plan->'rules') x
  ON CONFLICT (user_id, pattern) DO NOTHING;

  -- The first period of each kind takes its budgets from the items above;
  -- applying the transactions then opens earlier months as needed.
  PERFORM get_or_create_period(p_user_id, 'monthly', (p_plan->>'month')::date);
  PERFORM get_or_create_period(p_user_id, 'yearly', date_trunc('year', (p_plan->>'month')::date)::date);
  PERFORM apply_transactions_to_budget(p_user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.create_budget(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_budget(uuid, jsonb) TO authenticated;
