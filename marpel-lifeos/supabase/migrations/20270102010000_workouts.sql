-- The Workouts section adds five kinds of record. The function is otherwise unchanged, and existing grants stay.
create or replace function public.save_records(p_owner uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_item jsonb; v_row public.records; v_data jsonb; v_rev bigint; v_start bigint; v_count bigint;
  v_c text; v_i text; v_out jsonb := '[]';
begin
  -- The device names the owner it is saving for, so a tab left open under another sign-in cannot mix accounts.
  if p_owner is distinct from auth.uid() or not private.is_active() then
    raise exception 'These records belong to another account.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 500 then
    raise exception 'Too many changes at once.' using errcode = '22023';
  end if;
  select rev into v_rev from public.workspaces where owner_id = p_owner for update;
  v_start := v_rev;
  select count(*) into v_count from public.records where owner_id = p_owner;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_c := v_item ->> 'c'; v_i := v_item ->> 'i'; v_data := nullif(v_item -> 'd', 'null'::jsonb);
    if v_i is null or char_length(v_i) not between 1 and 100 or v_c is null or v_c <> all (array[
        'settings','goals','tasks','habits','businesses','projects','transactions','obligations','savingsGoals','assets','budgets','bills','orders','books','wishes','wishCategories',
        'notes','exercises','workoutPlan','workoutCategories','fitnessGoals','weights','fitnessDays','sleep','dayActivities','routines','reviews','visionItems','coach']) then
      v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'error', 'unknown'); continue;
    end if;
    if octet_length(v_data::text) > 262144 then
      v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'error', 'too_large'); continue;
    end if;
    select * into v_row from public.records where owner_id = p_owner and collection = v_c and id = v_i;
    if found and v_row.rev <> coalesce((v_item ->> 'b')::bigint, 0) then
      v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'conflict', true, 'd', v_row.data, 'p', v_row.pos, 'r', v_row.rev);
      continue;
    end if;
    if not found then
      if v_data is null then v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'r', 0); continue; end if;
      if v_count >= 50000 then v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'error', 'full'); continue; end if;
      v_count := v_count + 1;
    end if;
    v_rev := v_rev + 1;
    insert into public.records as r (owner_id, collection, id, data, pos, rev, deleted)
    values (p_owner, v_c, v_i, v_data, coalesce((v_item ->> 'p')::double precision, 0), v_rev, v_data is null)
    on conflict (owner_id, collection, id) do update
      set data = excluded.data, pos = excluded.pos, rev = excluded.rev, deleted = excluded.deleted, updated_at = now();
    v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'r', v_rev);
  end loop;
  if v_rev <> v_start then update public.workspaces set rev = v_rev where owner_id = p_owner; end if;
  return v_out;
end $$;
