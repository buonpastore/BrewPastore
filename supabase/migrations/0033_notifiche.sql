-- Notifiche sul telefono (Web Push).
-- Le tabelle le legge e scrive solo la funzione «notify» (chiave di servizio): nessun accesso dall'app.

-- telefoni/browser su cui ognuno ha attivato le notifiche
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;

-- chiavi del mittente (create in automatico dalla funzione la prima volta)
create table if not exists public.push_config (
  id          int primary key default 1 check (id = 1),
  public_key  text not null,
  private_key text not null,
  created_at  timestamptz not null default now()
);
alter table public.push_config enable row level security;

-- notifiche già mandate (per non mandare due volte la stessa, es. i nuovi eventi)
create table if not exists public.push_sent (
  key     text primary key,
  sent_at timestamptz not null default now()
);
alter table public.push_sent enable row level security;
