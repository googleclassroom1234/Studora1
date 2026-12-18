-- Studora schema. Safe to re-run: every statement checks before creating.
create extension if not exists pgcrypto;

create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text, context text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')), content text not null, created_at timestamptz not null default now());

create table if not exists public.flashcard_decks (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, description text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(), deck_id uuid not null references public.flashcard_decks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade, front text not null, back text not null,
  status text not null default 'new' check (status in ('new','known','difficult')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table if not exists public.note_folders (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  folder_id uuid references public.note_folders(id) on delete set null, title text not null default 'Untitled',
  content text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table if not exists public.practice_tests (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  subject text, topic text, difficulty text, score int, total int not null default 0,
  status text not null default 'in_progress', submitted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.practice_test_questions (
  id uuid primary key default gen_random_uuid(), test_id uuid not null references public.practice_tests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade, position int not null default 0,
  type text not null, question text not null, options jsonb not null default '[]', correct_answer text not null,
  explanation text, user_answer text, is_correct boolean, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table if not exists public.study_tasks (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, subject text, due_date date, priority text not null default 'medium' check (priority in ('low','medium','high')),
  completed boolean not null default false, completed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, storage_path text, content_text text, highlights jsonb not null default '[]', size_bytes bigint,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','plus','pro')), status text not null default 'active',
  stripe_customer_id text, stripe_subscription_id text, current_period_end timestamptz, cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.usage_tracking (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null, created_at timestamptz not null default now());

create index if not exists idx_conv_user on public.conversations(user_id, updated_at desc);
create index if not exists idx_msg_conv on public.messages(conversation_id, created_at);
create index if not exists idx_decks_user on public.flashcard_decks(user_id);
create index if not exists idx_cards_deck on public.flashcards(deck_id);
create index if not exists idx_notes_user on public.notes(user_id, updated_at desc);
create index if not exists idx_notes_folder on public.notes(folder_id);
create index if not exists idx_tests_user on public.practice_tests(user_id, created_at desc);
create index if not exists idx_tq_test on public.practice_test_questions(test_id, position);
create index if not exists idx_tasks_user on public.study_tasks(user_id, due_date);
create index if not exists idx_docs_user on public.documents(user_id, created_at desc);
create index if not exists idx_subs_user on public.subscriptions(user_id, created_at desc);
create index if not exists idx_usage_user on public.usage_tracking(user_id, kind, created_at);

-- Row Level Security: users only touch their own rows.
do $$ declare t text; begin
  foreach t in array array['conversations','messages','flashcard_decks','flashcards','note_folders','notes','practice_tests','practice_test_questions','study_tasks','documents'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
  foreach t in array array['profiles','conversations','flashcard_decks','flashcards','note_folders','notes','practice_tests','practice_test_questions','study_tasks','documents','subscriptions'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Read-only for users. Only the server (service role) writes these.
alter table public.subscriptions enable row level security;
drop policy if exists "read own subscription" on public.subscriptions;
create policy "read own subscription" on public.subscriptions for select to authenticated using (user_id = auth.uid());
alter table public.usage_tracking enable row level security;
drop policy if exists "read own usage" on public.usage_tracking;
create policy "read own usage" on public.usage_tracking for select to authenticated using (user_id = auth.uid());

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into public.profiles(id, full_name) values (new.id, new.raw_user_meta_data->>'full_name') on conflict do nothing; return new; end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Private storage bucket for uploaded documents; each user can only reach their own folder.
insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict (id) do nothing;
drop policy if exists "own documents" on storage.objects;
create policy "own documents" on storage.objects for all to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
