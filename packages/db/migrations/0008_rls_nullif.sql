-- After a transaction-local set_config ends, current_setting('app.org_id', true) returns '' (not NULL)
-- on that pooled connection, and ''::uuid throws. Redefine every tenant policy to treat '' as "no org"
-- (no rows), so it still fails closed but without errors.
do $$
declare r record;
begin
  for r in select tablename from pg_policies where schemaname = 'public' and policyname = 'tenant_isolation' loop
    execute format('drop policy tenant_isolation on %I', r.tablename);
    execute format(
      'create policy tenant_isolation on %I using (org_id = nullif(current_setting(''app.org_id'', true), '''')::uuid) with check (org_id = nullif(current_setting(''app.org_id'', true), '''')::uuid)',
      r.tablename);
  end loop;
end $$;
