-- ============================================================
-- Running costs: what Arete costs to run each month, entered by hand.
--
-- The admin Costs page (academy/web /admin/costs) puts this month's running
-- cost next to paying members, so the editor can see what each subscriber
-- has to cover and how many it takes to break even.
--
-- Most providers have no API this app can read without a separate billing
-- key, so their monthly bill is entered here by hand. Anthropic and OpenAI
-- are read live from their cost APIs when an admin key is set on the web
-- project (ANTHROPIC_ADMIN_API_KEY, OPENAI_ADMIN_API_KEY); a row here for
-- either is the fallback when no key is set.
--
-- running_costs   One amount per service per month, in US dollars. month is
--                 the first day of the month. A recurring row (a fixed plan
--                 fee such as Expo Starter) carries into later months until
--                 a newer row for the same service replaces it. Only the
--                 service role reads or writes it: the admin API route
--                 checks the editor's email, then uses the service role.
-- ============================================================

CREATE TABLE running_costs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month       date NOT NULL CHECK (month = date_trunc('month', month)::date),
  service     text NOT NULL CHECK (length(trim(service)) > 0),
  amount_usd  numeric(10, 2) NOT NULL CHECK (amount_usd >= 0),
  recurring   boolean NOT NULL DEFAULT false,
  note        text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (month, service)
);

COMMENT ON TABLE running_costs IS
  'Monthly running cost of one service, entered by hand on the admin Costs page. Recurring rows carry forward until replaced.';

CREATE INDEX running_costs_service_month_idx ON running_costs (service, month DESC);

ALTER TABLE running_costs ENABLE ROW LEVEL SECURITY;
-- No policies: only the service role (admin API route) reads or writes.
