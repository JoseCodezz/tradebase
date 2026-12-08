-- Crew also see the homeowner's name and notes written for them
-- (gate code, dog, where to park, when the homeowner is home).
alter table public.leads add column if not exists crew_notes text;

drop function if exists public.crew_jobs(uuid);
create function public.crew_jobs(p_org uuid)
returns table (id uuid, org_id uuid, customer_name text, job_type text, address text, city text,
               scope_of_work text, scope_warnings text, crew_notes text, stage text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.org_id, l.customer_name, l.job_type, l.address, l.city, l.scope_of_work, l.scope_warnings,
         l.crew_notes, l.stage, l.created_at
  from public.leads l
  join public.job_assignments a on a.lead_id = l.id and a.user_id = auth.uid()
  where l.org_id = p_org
  order by l.created_at desc
$$;
revoke execute on function public.crew_jobs(uuid) from public, anon;
grant execute on function public.crew_jobs(uuid) to authenticated;
