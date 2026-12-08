-- Crew see only what they need on site: the job's address, job type and
-- scope / do-not list for jobs they're assigned to, plus job photos.
-- No prices, customer contact details, notes, activity log or paperwork.

-- leads: sales side only; crew read their jobs through crew_jobs()
drop policy if exists leads_read on public.leads;
create policy leads_read on public.leads for select using (public.is_staff(org_id));

create or replace function public.crew_jobs(p_org uuid)
returns table (id uuid, org_id uuid, job_type text, address text, city text,
               scope_of_work text, scope_warnings text, stage text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.org_id, l.job_type, l.address, l.city, l.scope_of_work, l.scope_warnings, l.stage, l.created_at
  from public.leads l
  join public.job_assignments a on a.lead_id = l.id and a.user_id = auth.uid()
  where l.org_id = p_org
  order by l.created_at desc
$$;
revoke execute on function public.crew_jobs(uuid) from public, anon;
grant execute on function public.crew_jobs(uuid) to authenticated;

-- the activity log includes payment amounts and sales notes: office side only
drop policy if exists act_read on public.activities;
create policy act_read on public.activities for select using (public.is_staff(org_id));

-- photos: crew see job photos but not paperwork (contracts, permits) saved as "document"
drop policy if exists photo_read on public.photos;
create policy photo_read on public.photos for select
  using (public.is_staff(org_id) or (public.is_assigned(lead_id) and phase <> 'document'));
