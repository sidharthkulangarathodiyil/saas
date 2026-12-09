-- Homeowner's own report frequency (overrides the agent's default; null = agent default).
alter table contacts add column report_every_months smallint check (report_every_months in (1, 3, 6, 12));
