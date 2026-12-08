-- Permanent lighting is its own kind of work: website and Meta leads asking
-- for lights are tagged "Permanent lighting" (checked first, so "roofline
-- lights" doesn't land under roofing; skylights stay roofing).
create or replace function public.intake_job_type(p_service text)
returns text language sql immutable set search_path = public as $$
  select case
    when (p_service ilike '%lighting%' or p_service ilike '%lights%') and p_service not ilike '%skylight%' then 'Permanent lighting'
    when p_service ilike '%gutter%'  then 'Gutters'
    when p_service ilike '%siding%'  then 'Siding'
    when p_service ilike '%window%' or p_service ilike '%door%' then 'Windows'
    when p_service ilike '%storm%' or p_service ilike '%repair%' or p_service ilike '%leak%' then 'Roof repair'
    when p_service ilike '%flat%' or p_service ilike '%rubber%' then 'Flat / rubber roof'
    when p_service ilike '%roof%'    then 'Roof replacement'
    when p_service ilike '%estimate%' or p_service ilike '%inspection%' then 'Inspection'
    else 'Other'
  end
$$;
