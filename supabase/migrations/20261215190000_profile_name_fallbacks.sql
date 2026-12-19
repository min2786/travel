-- 카카오는 이름이 name 이 아니라 nickname 등으로 올 수 있어요: 가입 때 여러 키를 차례로 봐요
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name',
                   new.raw_user_meta_data ->> 'nickname', new.raw_user_meta_data ->> 'user_name',
                   new.raw_user_meta_data ->> 'preferred_username'),
          coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'));
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
