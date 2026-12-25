create table if not exists leads (
  id text primary key,
  stage text not null,
  author_handle text not null,
  x_url text not null,
  category text not null,
  summary text not null default '',
  action_memo text not null default '',
  tags text not null default '[]',
  lead_date text not null,
  status text not null default '未対応',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_stage_idx on leads (stage, lead_date desc, updated_at desc);

create table if not exists templates (
  id text primary key,
  stage text not null,
  title text not null,
  body text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists templates_stage_idx on templates (stage, sort_order, created_at);

create table if not exists search_shortcuts (
  id text primary key,
  stage text not null,
  title text not null,
  query text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists search_shortcuts_stage_idx on search_shortcuts (stage, sort_order, created_at);

create table if not exists checklist_items (
  id text primary key,
  stage text not null,
  title text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists checklist_items_stage_idx on checklist_items (stage, sort_order, created_at);

create table if not exists checklist_completions (
  stage text not null,
  item_id text not null,
  date_jst text not null,
  completed boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (stage, item_id, date_jst)
);

create index if not exists checklist_completions_stage_date_idx
  on checklist_completions (stage, date_jst);
