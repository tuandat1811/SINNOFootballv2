-- =====================================================================
-- 0018 – Báo vắng thì tự bỏ khỏi đội hình
-- Chạy trong Supabase → SQL Editor sau 0017, TRƯỚC KHI deploy bản code đi kèm. Chạy lại cũng an toàn.
-- Thành viên không được sửa bảng matches, nên việc bỏ khỏi đội hình chạy bằng trigger (security definer)
-- ngay khi lượt báo vắng được lưu – áp dụng cho cả đội hình đã chốt lẫn bản nháp.
-- =====================================================================

create or replace function public.drop_slot_from_teams(p_teams jsonb, p_kind text, p_id uuid)
returns jsonb
language sql immutable set search_path = public as $$
  select case when p_teams is null then null else
    p_teams
    || jsonb_build_object('a', coalesce((select jsonb_agg(s) from jsonb_array_elements(p_teams->'a') s
                                         where not (s->>'kind' = p_kind and s->>'id' = p_id::text)), '[]'::jsonb))
    || jsonb_build_object('b', coalesce((select jsonb_agg(s) from jsonb_array_elements(p_teams->'b') s
                                         where not (s->>'kind' = p_kind and s->>'id' = p_id::text)), '[]'::jsonb))
  end
$$;

create or replace function public.drop_absent_from_teams() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'no' then
    update matches
    set teams = public.drop_slot_from_teams(teams, 'm', new.user_id)
    where id = new.match_id
      and teams is not null
      and (teams->'a' @> jsonb_build_array(jsonb_build_object('kind', 'm', 'id', new.user_id::text))
        or teams->'b' @> jsonb_build_array(jsonb_build_object('kind', 'm', 'id', new.user_id::text)));
  end if;
  return new;
end;
$$;

revoke execute on function public.drop_absent_from_teams() from public, anon, authenticated;

drop trigger if exists attendance_drop_absent on public.match_attendance;
create trigger attendance_drop_absent
  after insert or update of status on public.match_attendance
  for each row execute function public.drop_absent_from_teams();

-- Dọn các buổi sắp tới: ai đã báo vắng mà vẫn còn trong đội hình thì bỏ ra
do $$
declare r record;
begin
  for r in
    select a.match_id, a.user_id
    from match_attendance a join matches m on m.id = a.match_id
    where a.status = 'no' and m.teams is not null and m.starts_at > now() - interval '1 day'
  loop
    update matches set teams = public.drop_slot_from_teams(teams, 'm', r.user_id) where id = r.match_id;
  end loop;
end $$;
