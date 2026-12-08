-- Lead webhook: lets outside tools (Go High Level, Zapier, Make, Meta via a
-- connector) push new leads into a company's CRM with one web address:
--   https://<project>.supabase.co/functions/v1/lead-webhook?key=<secret>
-- The secret identifies the company; only its hash is stored.

alter table public.leads add column if not exists campaign text;   -- ad / campaign the lead came from

create table public.intake_keys (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  label           text not null default 'Webhook',
  key_hash        text not null unique,
  default_source  text not null default 'Facebook / Instagram',
  created_at      timestamptz not null default now(),
  last_used_at    timestamptz
);
alter table public.intake_keys enable row level security;   -- no policies: server-side only

-- Takes whatever the sending tool posts (flat or nested JSON) and makes a lead.
create or replace function public.webhook_intake(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  k        public.intake_keys;
  p        jsonb := coalesce(p_payload, '{}'::jsonb);
  attr     jsonb;
  v_name   text; v_phone text; v_email text; v_addr text; v_city text;
  v_service text; v_campaign text; v_ref text; v_notes text; v_id uuid;
  known    text[] := array['full_name','name','first_name','last_name','contact_name','phone','phone_number',
                           'email','address1','address','street_address','city','state','postal_code','zip',
                           'contact_id','id','lead_id','customData','contact','attributionSource',
                           'utm_campaign','campaign','campaign_name','ad_name','adset_name','source','location',
                           'date_created','tags','contact_type','country','timezone','full_address','workflow','triggerData'];
begin
  select * into k from intake_keys where key_hash = encode(digest(coalesce(p_key, ''), 'sha256'), 'hex');
  if k.id is null then raise exception 'invalid key' using errcode = '28000'; end if;

  -- Go High Level nests some fields; flatten them into one object
  if jsonb_typeof(p->'contact') = 'object' then p := (p->'contact') || p; end if;
  if jsonb_typeof(p->'customData') = 'object' then p := p || (p->'customData'); end if;
  attr := coalesce(p->'attributionSource', p->'contact'->'attributionSource', '{}'::jsonb);

  v_name := nullif(trim(coalesce(p->>'full_name', p->>'name', p->>'contact_name',
              concat_ws(' ', p->>'first_name', p->>'last_name'))), '');
  v_phone := nullif(trim(coalesce(p->>'phone', p->>'phone_number')), '');
  v_email := nullif(trim(p->>'email'), '');
  v_addr := nullif(trim(coalesce(p->>'address1', p->>'street_address', p->>'address')), '');
  v_city := nullif(trim(concat_ws(', ', nullif(p->>'city', ''), nullif(p->>'state', ''))), '');
  v_service := coalesce(p->>'service', p->>'service_type', p->>'job_type', p->>'what_service_do_you_need', '');
  v_campaign := nullif(trim(coalesce(p->>'utm_campaign', p->>'campaign_name', p->>'campaign', p->>'ad_name',
                  attr->>'utmCampaign', attr->>'campaign', attr->>'adName', attr->>'utm_campaign')), '');
  v_ref := nullif(coalesce(p->>'contact_id', p->>'lead_id', p->>'id'), '');

  if v_name is null and v_phone is null and v_email is null then
    raise exception 'lead needs a name, phone or email' using errcode = '22023';
  end if;

  -- every other answer from the form goes into the notes
  select string_agg(initcap(replace(key, '_', ' ')) || ': ' || value, E'\n' order by key) into v_notes
  from jsonb_each_text(p)
  where not key = any(known) and value is not null and trim(value) <> '' and length(value) < 500
    and key not in ('service', 'service_type', 'job_type');

  insert into leads (org_id, customer_name, phone, email, address, city, source, job_type, campaign, notes, source_ref, created_by)
  values (k.org_id, coalesce(v_name, 'New lead'), v_phone, v_email, v_addr, v_city,
          coalesce(nullif(trim(p->>'lead_source'), ''), k.default_source), intake_job_type(v_service), v_campaign,
          nullif(concat_ws(E'\n',
            case when v_service <> '' then 'Requested: ' || v_service end,
            case when v_campaign is not null then 'Ad / campaign: ' || v_campaign end,
            v_notes), ''),
          case when v_ref is not null then 'webhook:' || k.id || ':' || v_ref end, null)
  on conflict (source_ref) do nothing
  returning id into v_id;

  update intake_keys set last_used_at = now() where id = k.id;
  return jsonb_build_object('ok', true, 'lead_id', v_id, 'duplicate', v_id is null);
end $$;

revoke execute on function public.webhook_intake(text, jsonb) from public, anon, authenticated;
grant execute on function public.webhook_intake(text, jsonb) to service_role;
