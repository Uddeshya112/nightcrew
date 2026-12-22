-- Everything lives in its own schema. Supabase's public REST API does not expose it, and the
-- app connects as a role that can touch nothing else in the database.
create schema if not exists nightcrew;

create table nightcrew.settings (
  key text primary key,
  value jsonb,
  secret text,                      -- AES-256-GCM, encrypted by the app before it gets here
  updated_at timestamptz not null default now()
);

create table nightcrew.channels (
  id text primary key,
  title text not null,
  thumb text,
  refresh_token text,               -- encrypted, like settings.secret
  profile jsonb not null default '{}',
  stats jsonb not null default '{}',
  synced_at timestamptz,
  last_daily date,
  created_at timestamptz not null default now()
);

create table nightcrew.videos (
  id text primary key,
  channel_id text not null references nightcrew.channels on delete cascade,
  title text not null,
  published_at timestamptz not null,
  duration integer not null,
  privacy text not null,
  stats jsonb not null default '{}',
  retention jsonb,
  drops jsonb not null default '[]',
  reasons jsonb
);
create index on nightcrew.videos (channel_id, published_at desc);

create table nightcrew.rivals (
  channel_id text not null references nightcrew.channels on delete cascade,
  id text not null,
  title text not null,
  subs integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (channel_id, id)
);

-- One rival's recent uploads, shared by all channels so they are not fetched twice a day.
create table nightcrew.baselines (
  id text primary key,
  data jsonb not null,
  at timestamptz not null default now()
);

create table nightcrew.finds (
  channel_id text not null references nightcrew.channels on delete cascade,
  id text not null,
  rival_id text not null,
  rival text not null,
  title text not null,
  views bigint not null,
  usual bigint not null,
  ratio real not null,
  published_at timestamptz not null,
  duration integer not null,
  notes jsonb,
  at timestamptz not null default now(),
  primary key (channel_id, id)
);
create index on nightcrew.finds (channel_id, ratio desc);

create table nightcrew.items (
  id integer generated always as identity primary key,
  channel_id text not null references nightcrew.channels on delete cascade,
  kind text not null check (kind in ('long', 'short', 'clip')),
  status text not null check (status in ('needs_you', 'making', 'ready', 'done', 'rejected')),
  title text not null,
  idea jsonb not null default '{}',
  pack jsonb,
  clip jsonb,
  approved boolean not null default false,
  planned_for timestamptz,
  video_id text,
  error text,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on nightcrew.items (channel_id, status, updated_at desc);

-- Small phone-sized previews so a Short can be approved from anywhere. The full file stays on the PC.
create table nightcrew.previews (
  item_id integer primary key references nightcrew.items on delete cascade,
  bytes bytea not null,
  at timestamptz not null default now()
);

create table nightcrew.lessons (
  id integer generated always as identity primary key,
  channel_id text not null references nightcrew.channels on delete cascade,
  text text not null,
  source text not null check (source in ('you', 'change', 'rejection')),
  at timestamptz not null default now(),
  unique (channel_id, text)
);

create table nightcrew.reports (
  channel_id text not null references nightcrew.channels on delete cascade,
  day date not null,
  data jsonb not null,
  primary key (channel_id, day)
);

create table nightcrew.comments (
  id text primary key,
  channel_id text not null references nightcrew.channels on delete cascade,
  video_id text not null,
  video text not null,
  author text not null,
  text text not null,
  likes integer not null default 0,
  reply text,
  done boolean not null default false,
  at timestamptz not null
);
create index on nightcrew.comments (channel_id, done, likes desc);

-- Durable queue. A worker holds a job by renewing its lease; if the server restarts mid-job the
-- lease runs out and the job is picked up again.
create table nightcrew.jobs (
  id integer generated always as identity primary key,
  kind text not null,
  crew text not null,
  channel_id text references nightcrew.channels on delete cascade,
  payload jsonb not null default '{}',
  dedupe text not null,
  status text not null default 'waiting' check (status in ('waiting', 'running', 'done', 'failed')),
  attempts integer not null default 0,
  lease_until timestamptz,
  step text,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create unique index jobs_one_active on nightcrew.jobs (dedupe) where status in ('waiting', 'running');
create index on nightcrew.jobs (status, id);

create table nightcrew.companions (
  id integer generated always as identity primary key,
  name text not null,
  token_hash text not null unique,
  info jsonb,
  last_seen timestamptz,
  created_at timestamptz not null default now()
);

create table nightcrew.pairing_codes (
  code_hash text primary key,
  expires_at timestamptz not null
);

create table nightcrew.companion_tasks (
  id integer generated always as identity primary key,
  kind text not null check (kind in ('think', 'transcribe', 'render')),
  payload jsonb not null,
  status text not null default 'waiting' check (status in ('waiting', 'running', 'done', 'failed', 'cancelled')),
  companion_id integer references nightcrew.companions on delete set null,
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index on nightcrew.companion_tasks (status, id);
