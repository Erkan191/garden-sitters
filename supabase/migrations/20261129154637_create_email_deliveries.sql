create table public.email_deliveries (
  idempotency_key text primary key,
  category text not null,
  recipient text,
  user_id uuid references auth.users(id) on delete set null,
  status text not null check (status in ('sending', 'sent', 'failed', 'suppressed')),
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_message_id text,
  last_error text,
  metadata jsonb not null default '{}'::jsonb
);

create index email_deliveries_user_category_idx
  on public.email_deliveries (user_id, category);

alter table public.email_deliveries enable row level security;
revoke all on table public.email_deliveries from public, anon, authenticated;
grant select, insert, update on table public.email_deliveries to service_role;

comment on table public.email_deliveries is
  'Server-only delivery and idempotency log for Watch My Plot Gmail messages.';

-- Existing gardener-capable accounts pre-date the automated welcome sequence.
-- Suppressing them prevents a deployment-time email blast and preserves the
-- manual welcome messages already sent from support@watchmyplot.com.
insert into public.email_deliveries (
  idempotency_key,
  category,
  recipient,
  user_id,
  status,
  metadata
)
select
  'gardener-welcome/' || p.id::text,
  'gardener_welcome',
  lower(u.email),
  p.id,
  'suppressed',
  jsonb_build_object('reason', 'existing_before_automation')
from public.profiles p
join auth.users u on u.id = p.id
where p.role in ('gardener', 'both')
on conflict (idempotency_key) do nothing;
