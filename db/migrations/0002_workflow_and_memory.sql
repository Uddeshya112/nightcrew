-- The production workflow, the memory that replaces plain lessons, a trace of every run, and channels that
-- are read from public numbers alone.

-- ---- workflow
alter table nightcrew.items
  add column steps jsonb not null default '{}',        -- which production steps are done, and when
  add column voice_seconds real,                       -- length of the real voiceover
  add column forecast jsonb,                           -- written before the video is made
  add column outcome jsonb,                            -- measured once it has been up for a week
  add column used jsonb not null default '[]',         -- the memories that shaped it
  add column closest jsonb;                            -- the nearest thing already made or studied

-- Earlier versions of a script, so a rewrite never loses anything.
create table nightcrew.versions (
  id integer generated always as identity primary key,
  item_id integer not null references nightcrew.items on delete cascade,
  pack jsonb not null,
  note text not null default '',
  at timestamptz not null default now()
);
create index on nightcrew.versions (item_id, id desc);

-- ---- memory
create table nightcrew.memories (
  id integer generated always as identity primary key,
  channel_id text not null references nightcrew.channels on delete cascade,
  kind text not null check (kind in ('rule', 'taste', 'insight', 'audience', 'story')),
  text text not null check (length(text) between 1 and 1200),
  strength real not null default 0.6 check (strength between 0 and 1),
  confirmed_at timestamptz not null default now(),
  pinned boolean not null default false,
  evidence jsonb not null default '[]',
  uses integer not null default 0,
  used_at timestamptz,
  vector real[],                                       -- compared in the app, see docs/decisions/0003-no-vector-database.md
  vector_model text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index memories_once on nightcrew.memories (channel_id, kind, md5(text)) where active;
create index on nightcrew.memories (channel_id, active, kind);

-- What changed, why, and what it was before, so every change can be undone.
create table nightcrew.memory_changes (
  id integer generated always as identity primary key,
  channel_id text not null references nightcrew.channels on delete cascade,
  action text not null check (action in ('add', 'merge', 'strengthen', 'weaken', 'retire')),
  memory_id integer references nightcrew.memories on delete cascade,
  before jsonb not null default '[]',                  -- rows as they were, for undoing
  text text not null,
  why text not null default '',
  undone boolean not null default false,
  at timestamptz not null default now()
);
create index on nightcrew.memory_changes (channel_id, id desc);

-- Things that happened and have not been thought about yet. The nightly review empties this.
create table nightcrew.memory_events (
  id integer generated always as identity primary key,
  channel_id text not null references nightcrew.channels on delete cascade,
  text text not null,
  evidence jsonb not null,
  reviewed boolean not null default false,
  at timestamptz not null default now(),
  unique (channel_id, text)
);
create index on nightcrew.memory_events (channel_id, reviewed, id);

insert into nightcrew.memories (channel_id, kind, text, strength, confirmed_at, pinned, evidence, created_at)
  select channel_id, case source when 'you' then 'rule' else 'taste' end, text, case source when 'you' then 1 else 0.6 end, at, source = 'you',
    '[{"type": "you", "id": "", "note": "Carried over"}]', at
  from nightcrew.lessons;
drop table nightcrew.lessons;

-- ---- conversation with the crew
create table nightcrew.messages (
  id integer generated always as identity primary key,
  channel_id text not null references nightcrew.channels on delete cascade,
  role text not null check (role in ('you', 'crew')),
  text text not null,
  sources jsonb not null default '[]',
  offer jsonb,
  at timestamptz not null default now()
);
create index on nightcrew.messages (channel_id, id desc);

-- ---- runs
alter table nightcrew.jobs
  add column started_at timestamptz,
  add column run_after timestamptz,                    -- waiting for a free allowance to come back
  add column log jsonb not null default '[]';          -- every step with its time
create index on nightcrew.jobs (channel_id, id desc);
create index on nightcrew.companion_tasks (companion_id);
alter table nightcrew.companion_tasks drop constraint companion_tasks_kind_check;
alter table nightcrew.companion_tasks add constraint companion_tasks_kind_check check (kind in ('think', 'transcribe', 'render', 'folder'));

create table nightcrew.usage (
  day date not null,                                   -- Pacific time, like Google counts it
  model text not null,
  calls integer not null default 0,
  tokens bigint not null default 0,
  spent boolean not null default false,
  primary key (day, model)
);

-- ---- public numbers
alter table nightcrew.videos add column short boolean;
alter table nightcrew.finds add column short boolean, add column pace real;
-- One reading of every known video per day. Two readings give a pace, for your videos and for others'.
create table nightcrew.readings (
  video_id text not null,
  owner_id text not null,                              -- the YouTube channel it belongs to
  day date not null,
  views bigint not null,
  primary key (video_id, day)
);
create index on nightcrew.readings (owner_id, day);

-- ---- the bell
-- True when somebody should be working: a job is waiting or was dropped halfway, or a night shift is due.
create function nightcrew.work_due() returns boolean language sql stable set search_path = nightcrew, pg_temp as $$
  with p as (
    select coalesce((value->>'dailyOn')::boolean, true) as daily_on, coalesce((value->>'dailyHour')::int, 5) as hour, coalesce(value->>'timeZone', 'Asia/Kolkata') as zone
    from (select 1) one left join settings on key = 'preferences'
  )
  select exists (select 1 from jobs where (status = 'waiting' and (run_after is null or run_after <= now())) or (status = 'running' and lease_until < now()))
    or exists (
      select 1 from p, channels c
      where p.daily_on and extract(hour from now() at time zone p.zone) >= p.hour and (c.last_daily is null or c.last_daily < (now() at time zone p.zone)::date)
    )
$$;
grant execute on function nightcrew.work_due() to nightcrew_app;
