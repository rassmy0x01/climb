-- The notify function runs as service_role. New tables get no automatic grants in this
-- project, so give it what it needs: read the queue and subscriptions, keep its keys.
grant select, insert, update on public.push_keys to service_role;
grant select, update, delete on public.push_queue, public.push_subs to service_role;
