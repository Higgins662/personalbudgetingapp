-- The "download my data" views.
--
-- 1. They ran with their owner's rights, which bypasses row level security.
--    Each also filters by user, so nothing leaked, but one edit that dropped
--    that filter would have exposed everyone. security_invoker applies the
--    tables' own rules as well.
-- 2. export_budget read the amounts stored on the item, which the app stopped
--    updating when budgets became monthly. The file people downloaded didn't
--    match their screen. It now lists every month and year as shown.
-- 3. export_transactions left out which income source a deposit belongs to.

DROP VIEW IF EXISTS public.export_budget, public.export_transactions;

CREATE VIEW public.export_budget WITH (security_invoker = on) AS
SELECT bp.period_start,
       bp.period_type,
       pi.item_type                     AS type,
       coalesce(e.label, i.label)       AS label,
       c.name                           AS category,
       pi.budgeted,
       pi.actual,
       coalesce(e.note, i.note)         AS note,
       coalesce(e.enabled, i.enabled)   AS enabled
FROM period_items pi
JOIN budget_periods bp     ON bp.id = pi.period_id
LEFT JOIN expense_items e  ON pi.item_type = 'expense' AND e.id = pi.item_id
LEFT JOIN income_items i   ON pi.item_type = 'income'  AND i.id = pi.item_id
LEFT JOIN categories c     ON c.id = e.category_id
WHERE pi.user_id = auth.uid()
  AND (e.id IS NOT NULL OR i.id IS NOT NULL)
  AND NOT (pi.item_type = 'income' AND bp.period_type = 'yearly'); -- unused placeholder rows

CREATE VIEW public.export_transactions WITH (security_invoker = on) AS
SELECT t.date,
       t.description,
       t.amount,
       ba.name                       AS bank_account,
       coalesce(ei.label, ii.label)  AS matched_budget_item,
       c.name                        AS category,
       t.applied,
       t.ignored,
       t.created_at
FROM transactions t
LEFT JOIN bank_accounts ba ON ba.id = t.bank_account_id
LEFT JOIN expense_items ei ON ei.id = t.matched_expense_id
LEFT JOIN income_items ii  ON ii.id = t.matched_income_id
LEFT JOIN categories c     ON c.id = ei.category_id
WHERE t.user_id = auth.uid();

CREATE OR REPLACE VIEW public.export_goals WITH (security_invoker = on) AS
SELECT name, type, target, saved, monthly, target_date, created_at
FROM savings_goals WHERE user_id = auth.uid() ORDER BY sort_order;

CREATE OR REPLACE VIEW public.export_categories WITH (security_invoker = on) AS
SELECT name, color, description, enabled, sort_order
FROM categories WHERE user_id = auth.uid() ORDER BY sort_order;

REVOKE ALL ON public.export_budget, public.export_transactions, public.export_goals, public.export_categories FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.export_budget, public.export_transactions, public.export_goals, public.export_categories TO authenticated;
