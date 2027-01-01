// MailTide's own small database (shared Postgres on the app server): audit log,
// invitations, shared mailboxes and live reply status. Mail itself stays in mailcow.
import { Pool } from "pg";

const g = globalThis as unknown as { __mtDb?: Pool; __mtDbReady?: Promise<void> };

export function hasDb() {
  return !!process.env.DATABASE_URL;
}

function pool(): Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  return (g.__mtDb ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5 }));
}

const SCHEMA = `
create table if not exists audit (
  id bigserial primary key,
  at timestamptz not null default now(),
  org text not null,
  actor text not null,
  area text not null,
  action text not null,
  detail jsonb not null default '{}'
);
create index if not exists audit_org_at on audit (org, at desc);
create table if not exists invites (
  token text primary key,
  org text not null,
  email text not null,
  mailbox text,
  role text not null,
  invited_by text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz
);
create table if not exists roles (
  org text not null,
  member text not null,
  role text not null,
  primary key (org, member)
);
create table if not exists shared_mailboxes (
  address text primary key,
  org text not null,
  name text not null,
  secret text not null,
  options jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists shared_members (
  address text not null references shared_mailboxes(address) on delete cascade,
  member text not null,
  access text not null,
  primary key (address, member)
);
create table if not exists presence (
  mailbox text not null,
  thread text not null,
  member text not null,
  name text not null default '',
  started_at timestamptz not null default now(),
  beat_at timestamptz not null default now(),
  primary key (mailbox, thread, member)
);
create table if not exists replies (
  mailbox text not null,
  thread text not null,
  member text not null,
  name text not null default '',
  at timestamptz not null default now(),
  primary key (mailbox, thread)
);
create table if not exists mail_filters (
  email text primary key,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists user_prefs (
  email text primary key,
  prefs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists signatures (
  id bigserial primary key,
  owner text not null,
  mailbox text not null,
  name text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists signatures_owner on signatures (owner, mailbox);
-- O2 (1 Dec 2026): personal accounts on the shared domain.
create table if not exists personal_accounts (
  email text primary key,
  name text not null,
  recovery_email text not null,
  confirm_token text,
  confirmed_at timestamptz,
  status text not null default 'active',
  limit_stage text not null default 'new',
  created_ip text,
  created_at timestamptz not null default now()
);
create unique index if not exists personal_recovery on personal_accounts (lower(recovery_email));
-- O3 (1 Dec 2026): proving a domain, and Complimentary plans granted by the Platform Owner.
create table if not exists domain_claims (
  domain text not null,
  claimant text not null,
  org_id text,
  token text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  verified_at timestamptz,
  completed_at timestamptz,
  primary key (domain, claimant)
);
-- One proved claim per domain while it is being set up (a finished claim no longer blocks a dispute).
drop index if exists domain_claims_one_winner;
create unique index if not exists domain_claims_one_open_winner on domain_claims (domain) where verified_at is not null and completed_at is null;
create table if not exists complimentary_grants (
  id bigserial primary key,
  email text not null,
  plan text not null,
  until date not null,
  reason text not null,
  granted_by text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  used_org text
);
create unique index if not exists grants_one_open on complimentary_grants (lower(email)) where revoked_at is null and used_org is null;
-- O1 (1 Dec 2026): organizations are records of their own, keyed by id.
create table if not exists organizations (
  id text primary key,
  name text not null,
  status text not null default 'active',
  plan text,
  complimentary_until date,
  complimentary_reason text,
  cloud_id text unique,
  created_by text,
  created_at timestamptz not null default now()
);
create table if not exists org_domains (
  domain text primary key,
  org_id text not null references organizations(id),
  state text not null default 'pending',
  verify_token text,
  verified_at timestamptz,
  live_at timestamptz,
  released_at timestamptz,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists org_domains_org on org_domains (org_id);
alter table organizations add column if not exists closing_at timestamptz;
alter table organizations add column if not exists release_after timestamptz;
-- MTD-142: the mail server takes the domain's mail from here on, set before its MX changes.
alter table org_domains add column if not exists receiving_at timestamptz;
-- O5 (1 Dec 2026): link to Sentire Cloud. Off until CLOUD_EVENT_SECRET is set.
alter table organizations add column if not exists cloud_state text;
alter table organizations add column if not exists cloud_version integer;
create table if not exists cloud_events (
  id text primary key,
  type text not null,
  organization text,
  received_at timestamptz not null default now()
);
create table if not exists platform_staff (
  email text primary key,
  role text not null,
  added_at timestamptz not null default now()
);
insert into organizations (id, name, plan, created_by) values
  ('sentire', 'Sentire Solutions', 'Internal', 'Platform Owner'),
  ('mcrc', 'MCRC Tax and Accounting Services', null, 'Platform Owner')
  on conflict (id) do nothing;
insert into org_domains (domain, org_id, state, verified_at, live_at, created_by) values
  ('sentire.solutions', 'sentire', 'live', now(), now(), 'Platform Owner'),
  ('mailtide.sentire.solutions', 'sentire', 'live', now(), now(), 'Platform Owner'),
  ('mcrctas.com', 'mcrc', 'verified', now(), null, 'Platform Owner'),
  ('mail.mcrctas.com', 'mcrc', 'live', now(), now(), 'Platform Owner')
  on conflict (domain) do nothing;
insert into platform_staff (email, role) values ('crcanlubo@sentire.solutions', 'Platform Owner') on conflict (email) do nothing;
-- Re-key rows that were keyed by organization name (before O1) to the organization's id.
delete from roles r using roles s where r.org = 'Sentire Solutions' and s.org = 'sentire' and s.member = r.member;
update roles set org = 'sentire' where org = 'Sentire Solutions';
delete from roles r using roles s where r.org = 'MCRC Tax and Accounting Services' and s.org = 'mcrc' and s.member = r.member;
update roles set org = 'mcrc' where org = 'MCRC Tax and Accounting Services';
update invites set org = 'sentire' where org = 'Sentire Solutions';
update invites set org = 'mcrc' where org = 'MCRC Tax and Accounting Services';
update shared_mailboxes set org = 'sentire' where org = 'Sentire Solutions';
update shared_mailboxes set org = 'mcrc' where org = 'MCRC Tax and Accounting Services';
update audit set org = 'sentire' where org = 'Sentire Solutions';
update audit set org = 'mcrc' where org = 'MCRC Tax and Accounting Services';
-- Org Owners that used to come from the ADMIN_EMAILS setting, and O0's named owner of MCRC.
insert into roles (org, member, role) values ('sentire', 'crcanlubo@sentire.solutions', 'Org Owner') on conflict (org, member) do nothing;
insert into roles (org, member, role) values ('mcrc', 'christian.canlubo@mcrctas.com', 'Org Owner') on conflict (org, member) do nothing;
insert into audit (org, actor, area, action, detail)
  select 'mcrc', 'Platform Owner', 'Users and roles', 'Named Org Owner by the Platform Owner', '{"member":"christian.canlubo@mcrctas.com"}'::jsonb
  where not exists (select 1 from audit where org = 'mcrc' and action = 'Named Org Owner by the Platform Owner');
create table if not exists signature_defaults (
  owner text not null,
  mailbox text not null,
  for_new bigint references signatures(id) on delete set null,
  for_reply bigint references signatures(id) on delete set null,
  primary key (owner, mailbox)
);
`;

export async function db() {
  const p = pool();
  g.__mtDbReady ??= p.query(SCHEMA).then(() => undefined);
  await g.__mtDbReady;
  return p;
}

export async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []): Promise<T[]> {
  const p = await db();
  const r = await p.query(sql, args);
  return r.rows as T[];
}
