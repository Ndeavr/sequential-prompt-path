-- CLARA SMS V1 — AUTHORED ONLY. Not in supabase/migrations, never applied anywhere.
-- Apply only after owner approval, through the normal migration path.
-- Service-role only: RLS on, no policy, no client grant. Inbound SID dedupe stays on the
-- existing unique sms_messages.message_sid; suppression stays in sms_opt_outs / outreach_suppressions.
create table public.clara_sms_conversations (
  id uuid primary key default gen_random_uuid(),
  line_e164 text not null,
  phone_e164 text not null,
  linked_user_id uuid,
  lang text not null default 'fr',
  audience text,
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (line_e164, phone_e164)
);
create index clara_sms_conversations_user_idx on public.clara_sms_conversations (linked_user_id);
alter table public.clara_sms_conversations enable row level security;
revoke all on public.clara_sms_conversations from anon, authenticated;

create table public.clara_sms_outbound_claims (
  idempotency_key text primary key,
  conversation_id uuid references public.clara_sms_conversations (id),
  status text not null default 'claimed',
  preview text,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index clara_sms_outbound_claims_conversation_idx on public.clara_sms_outbound_claims (conversation_id);
alter table public.clara_sms_outbound_claims enable row level security;
revoke all on public.clara_sms_outbound_claims from anon, authenticated;
