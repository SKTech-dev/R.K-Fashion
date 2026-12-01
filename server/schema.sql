create schema if not exists studio;
revoke all on schema studio from public;

create table if not exists studio.settings (
  key text primary key,
  value text not null
);

create table if not exists studio.entries (
  kind text not null check (kind in ('brand', 'banners', 'collections', 'designs', 'gallery')),
  id text not null,
  position integer not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);
create index if not exists studio_entries_display on studio.entries (kind, position, id);

create table if not exists studio.inquiries (
  id uuid primary key,
  name text not null,
  email text not null,
  message text not null,
  design text not null default '',
  read boolean not null default false,
  received_at timestamptz not null default now()
);
create index if not exists studio_inquiry_recent on studio.inquiries (received_at desc);

create table if not exists studio.accounts (
  email text primary key,
  password_hash text not null,
  role text not null check (role = 'admin')
);

create table if not exists studio.sessions (
  token_hash text primary key,
  email text not null,
  role text not null check (role = 'admin'),
  auth_provider text not null,
  provider_user_id text,
  expires_at timestamptz not null
);
create index if not exists studio_session_expiry on studio.sessions (expires_at);

create table if not exists studio.rate_limits (
  scope text not null,
  subject text not null,
  bucket bigint not null,
  attempts integer not null,
  expires_at timestamptz not null,
  primary key (scope, subject, bucket)
);
create index if not exists studio_limit_expiry on studio.rate_limits (expires_at);

create table if not exists studio.media (
  id uuid primary key,
  object_key text not null unique,
  name text not null,
  url text not null unique,
  storage text not null,
  width integer not null,
  height integer not null,
  bytes integer not null,
  created_at timestamptz not null default now()
);

create table if not exists studio.daily_views (
  day date primary key,
  views integer not null default 1
);

alter table studio.settings enable row level security;
alter table studio.entries enable row level security;
alter table studio.inquiries enable row level security;
alter table studio.accounts enable row level security;
alter table studio.sessions enable row level security;
alter table studio.rate_limits enable row level security;
alter table studio.media enable row level security;
alter table studio.daily_views enable row level security;