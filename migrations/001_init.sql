create table if not exists targets (
  id text primary key,
  url text not null unique,
  label text not null,
  authorized boolean not null default true,
  sample boolean not null default false,
  created_at bigint not null
);

create table if not exists scans (
  id text primary key,
  target_id text not null references targets(id),
  target_url text not null,
  status text not null,
  stage text not null,
  modules jsonb not null,
  mode text not null,
  events jsonb not null,
  started_at bigint not null,
  completed_at bigint,
  error text
);

create table if not exists findings (
  id text primary key,
  scan_id text not null references scans(id),
  target_id text not null references targets(id),
  target_url text not null,
  severity text not null,
  category text not null,
  title text not null,
  summary text not null,
  evidence text not null,
  affected text not null,
  remediation text not null,
  status text not null,
  source text not null,
  simulated boolean not null default false,
  created_at bigint not null
);

create index if not exists findings_scan_id_idx on findings (scan_id);
create index if not exists findings_status_idx on findings (status);
create index if not exists scans_started_at_idx on scans (started_at desc);
