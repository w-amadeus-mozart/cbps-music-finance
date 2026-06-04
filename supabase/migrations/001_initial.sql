-- ============================================================
-- CBPS Music Finance Manager — Initial Schema
-- Run this in the Supabase SQL editor:
-- https://supabase.com/dashboard → your project → SQL Editor
-- ============================================================

-- Enable UUID extension
create extension if not exists "pgcrypto";


-- ── TEACHERS ─────────────────────────────────────────────────
create table if not exists teachers (
  id            text primary key default 't' || substr(gen_random_uuid()::text, 1, 8),
  name          text not null,
  instrument    text,
  rate_per_hour numeric(10,2) default 0,
  admin_rate_per_hour numeric(10,2) default 0,
  type          text check (type in ('external','internal')) default 'external',
  created_at    timestamptz default now()
);

-- ── TERMS ────────────────────────────────────────────────────
create table if not exists terms (
  id         text primary key,   -- e.g. 'term1', 'term2'
  name       text not null,      -- e.g. 'Term 1'
  year       int  not null,
  start_date date,
  end_date   date,
  created_at timestamptz default now()
);

-- ── FEE STRUCTURE ────────────────────────────────────────────
-- Single-row config table (upsert on id = 1)
create table if not exists fee_structure (
  id           int primary key default 1,
  individual30 numeric(10,2) default 1960,
  individual45 numeric(10,2) default 2940,
  individual60 numeric(10,2) default 3920,
  "group"      numeric(10,2) default 980,
  updated_at   timestamptz default now()
);
insert into fee_structure (id) values (1) on conflict do nothing;

-- ── INCOME ENTRIES ───────────────────────────────────────────
create table if not exists income_entries (
  id          text primary key default 'x' || substr(gen_random_uuid()::text, 1, 9),
  term_id     text references terms(id) on delete cascade,
  teacher_id  text references teachers(id) on delete set null,
  student     text,
  type        text,        -- individual_30 | individual_45 | individual_60 | group | class_music | choir | other
  duration    text,
  lessons     int,
  group_size  int default 1,
  fee         numeric(10,2) default 0,
  paid        text check (paid in ('paid','unpaid')) default 'unpaid',
  created_at  timestamptz default now()
);

-- ── EXPENSE ENTRIES ──────────────────────────────────────────
create table if not exists expense_entries (
  id          text primary key default 'x' || substr(gen_random_uuid()::text, 1, 9),
  term_id     text references terms(id) on delete cascade,
  teacher_id  text references teachers(id) on delete set null,
  period      text,        -- e.g. 'April 2026'
  type        text,        -- lesson | admin | class_music | choir | other
  description text,
  hours       numeric(6,2) default 0,
  rate        numeric(10,2) default 0,
  amount      numeric(10,2) default 0,
  source      text,        -- uploaded filename if from invoice
  created_at  timestamptz default now()
);


-- ============================================================
-- ROW LEVEL SECURITY
-- Only authenticated users (your staff) can read/write data.
-- ============================================================

alter table teachers       enable row level security;
alter table terms          enable row level security;
alter table fee_structure  enable row level security;
alter table income_entries enable row level security;
alter table expense_entries enable row level security;

-- Authenticated users get full access to all tables
create policy "Auth users — full access" on teachers
  for all using (auth.role() = 'authenticated');

create policy "Auth users — full access" on terms
  for all using (auth.role() = 'authenticated');

create policy "Auth users — full access" on fee_structure
  for all using (auth.role() = 'authenticated');

create policy "Auth users — full access" on income_entries
  for all using (auth.role() = 'authenticated');

create policy "Auth users — full access" on expense_entries
  for all using (auth.role() = 'authenticated');


-- ============================================================
-- SEED DEFAULT DATA
-- ============================================================

insert into teachers (id, name, instrument, rate_per_hour, admin_rate_per_hour, type) values
  ('t1',  'Maria Allman',       'Piano / Recorder / Xylophone', 460, 230, 'external'),
  ('t2',  'Kathleen Racionzer', 'Trumpet / Trombone',           495,   0, 'external'),
  ('t3',  'Mia-Lana Slier',    'Class Music / Singing',        370,   0, 'external'),
  ('t4',  'Marlon Green',       'Drumkit',                      400,   0, 'external'),
  ('t5',  'Riaan Ada',          'Guitar',                       400,   0, 'external'),
  ('t6',  'Crystal Hamilton',   'Violin',                       400,   0, 'external'),
  ('t7',  'Stacey Janse',       'Violin / Viola',               420,   0, 'external'),
  ('t8',  'Ryan Hendricks',     'Saxophone',                    360,   0, 'external'),
  ('t9',  'Ryan Stopforth',     'Guitar / Piano',               370,   0, 'external'),
  ('t10', 'Phoebe Andrews',     'Singing',                      370,   0, 'external'),
  ('t11', 'Lester Le Roux',     'Piano',                          0,   0, 'internal'),
  ('t12', 'Micaela Porter',     'Piano',                        460,   0, 'external'),
  ('t13', 'Carla Coltman',      'Piano',                        460,   0, 'external'),
  ('t14', 'Jevano Swartz',      'Flute / Recorder',             400,   0, 'external')
on conflict (id) do nothing;

insert into terms (id, name, year, start_date, end_date) values
  ('term1', 'Term 1', 2026, '2026-01-14', '2026-03-27'),
  ('term2', 'Term 2', 2026, '2026-04-07', '2026-06-19'),
  ('term3', 'Term 3', 2026, '2026-07-14', '2026-09-18'),
  ('term4', 'Term 4', 2026, '2026-10-06', '2026-12-03')
on conflict (id) do nothing;
