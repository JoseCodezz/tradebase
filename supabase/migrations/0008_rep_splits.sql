-- Jobs sold by more than one rep. When a lead has rows here, revenue credit is
-- split by share (percent, adds up to 100); with no rows the assigned rep gets 100%.
-- The assigned rep stays the main rep (follow-ups go to them).
create table public.lead_splits (
  lead_id     uuid not null references public.leads(id) on delete cascade,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  share       numeric(5,2) not null check (share > 0 and share <= 100),
  created_at  timestamptz not null default now(),
  primary key (lead_id, user_id)
);
create index on public.lead_splits (org_id);

create trigger lead_splits_org before insert on public.lead_splits
  for each row execute function public.org_from_lead();

alter table public.lead_splits enable row level security;
create policy splits_read  on public.lead_splits for select using (public.is_staff(org_id));
create policy splits_write on public.lead_splits for all
  using (public.is_staff(org_id)) with check (public.is_staff(org_id));
