-- Job tracking: every lead carries a checklist that grows with the job
-- (sales → sold → permit → prep → build → close out) and a list of costs and
-- receipts, so the app can show gross vs. net for each job.
--
-- The checklist steps themselves live in the app (src/lib/jobFlow.ts) so they
-- can later become editable per company; this table only records progress.

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- org_id always comes from the lead, so a row can never point at another company
create or replace function public.org_from_lead()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select org_id into new.org_id from public.leads where id = new.lead_id;
  if new.org_id is null then raise exception 'Lead not found'; end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Checklist progress: one row per lead per step, once someone touches it
-- ---------------------------------------------------------------------------
create table public.job_steps (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  lead_id     uuid not null references public.leads(id) on delete cascade,
  step_key    text not null,
  done_at     timestamptz,
  done_by     uuid references auth.users(id),
  note        text,                       -- e.g. "Bay State · 20 yd · drops Wed"
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (lead_id, step_key)
);
create index on public.job_steps (org_id);

create trigger job_steps_org before insert on public.job_steps
  for each row execute function public.org_from_lead();
create trigger job_steps_touch before update on public.job_steps
  for each row execute function public.touch_updated_at();

alter table public.job_steps enable row level security;
-- anyone who can see the job (staff, or crew assigned to it) can see and tick its steps
create policy steps_read   on public.job_steps for select using (public.can_see_lead(lead_id));
create policy steps_insert on public.job_steps for insert with check (public.can_see_lead(lead_id));
create policy steps_update on public.job_steps for update using (public.can_see_lead(lead_id));
create policy steps_delete on public.job_steps for delete using (public.is_admin(org_id));

-- ---------------------------------------------------------------------------
-- Job costs: receipts (money spent) and planned costs (expected, not paid yet)
-- Crew never sees these.
-- ---------------------------------------------------------------------------
create table public.job_costs (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  lead_id       uuid not null references public.leads(id) on delete cascade,
  vendor        text not null,
  category      text not null check (category in ('materials','dumpster','labor','permit','other')),
  amount        numeric(12,2) not null check (amount >= 0),
  planned       boolean not null default false,   -- true = expected cost, no receipt yet
  spent_on      date,
  receipt_path  text,                              -- photo in job-photos/<org>/<lead>/receipts/
  note          text,
  created_by    uuid references auth.users(id) default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on public.job_costs (org_id);
create index on public.job_costs (lead_id);

create trigger job_costs_org before insert on public.job_costs
  for each row execute function public.org_from_lead();
create trigger job_costs_touch before update on public.job_costs
  for each row execute function public.touch_updated_at();

alter table public.job_costs enable row level security;
create policy costs_read   on public.job_costs for select using (public.is_staff(org_id));
create policy costs_insert on public.job_costs for insert with check (public.is_staff(org_id));
create policy costs_update on public.job_costs for update using (public.is_staff(org_id));
create policy costs_delete on public.job_costs for delete using (public.is_admin(org_id));

-- ---------------------------------------------------------------------------
-- Receipt photos sit next to job photos but only staff can open or add them
-- ---------------------------------------------------------------------------
drop policy if exists "job photos read" on storage.objects;
drop policy if exists "job photos upload" on storage.objects;

create policy "job photos read" on storage.objects for select
  using (bucket_id = 'job-photos'
         and public.can_see_lead(((storage.foldername(name))[2])::uuid)
         and ((storage.foldername(name))[3] is distinct from 'receipts'
              or public.is_staff(((storage.foldername(name))[1])::uuid)));

create policy "job photos upload" on storage.objects for insert
  with check (bucket_id = 'job-photos'
              and public.can_see_lead(((storage.foldername(name))[2])::uuid)
              and ((storage.foldername(name))[3] is distinct from 'receipts'
                   or public.is_staff(((storage.foldername(name))[1])::uuid)));

-- trigger helpers are not callable directly
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.org_from_lead() from public, anon, authenticated;
