create table public.rivytt_chat_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chats jsonb not null,
  constraint rivytt_backup_size check (
    jsonb_typeof(chats) = 'array'
    and jsonb_array_length(chats) <= 200
    and octet_length(chats::text) <= 10485760
  )
);

alter table public.rivytt_chat_backups enable row level security;
revoke all on public.rivytt_chat_backups from public, anon, authenticated;
grant select, insert, update on public.rivytt_chat_backups to authenticated;

create policy "Users can read their own chat backup"
  on public.rivytt_chat_backups for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own chat backup"
  on public.rivytt_chat_backups for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can replace their own chat backup"
  on public.rivytt_chat_backups for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
