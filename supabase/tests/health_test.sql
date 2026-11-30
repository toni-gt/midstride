do $$
declare a uuid := 'eeeeeeee-0000-4000-8000-000000000001'; r text := ''; f text := ''; n int; wl uuid; v uuid;
begin
  insert into auth.users (id,email) values (a,'e@t.dev');
  select id into v from exercise_variations limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true);
  execute 'set local role authenticated';
  select count(*) into n from profiles; r := r || 'H1 reads own profile=' || n || '; ';
  update profiles set display_name='Denise' where id=a; get diagnostics n = row_count; r := r || 'H2 updates own profile=' || n || '; ';
  delete from profiles where id=a; get diagnostics n = row_count; r := r || 'H3 profile deleted rows=' || n || ' (want 0); '; if n<>0 then f:=f||'H3 '; end if;
  insert into workout_logs (user_id) values (a) returning id into wl;
  insert into set_logs (user_id,workout_id,variation_id,set_no,reps,weight_kg) values (a,wl,v,1,10,5);
  perform public.finish_workout(wl);
  begin update workout_logs set finished_at = null where id = wl; f := f || 'H4 '; exception when others then r := r || 'H4 reopen blocked; '; end;
  update workout_logs set rating = 'just_right' where id = wl; r := r || 'H5 other edits on finished workout still ok; ';
  begin insert into set_logs (user_id,workout_id,variation_id,set_no,reps,weight_kg) values (a,wl,v,2,10,-5); f := f || 'H6 '; exception when others then r := r || 'H6 negative weight rejected; '; end;
  begin insert into shifts (user_id,starts_at,ends_at,kind) values (a,now(),now()+interval '5 days','day'); f := f || 'H7 '; exception when others then r := r || 'H7 5-day shift rejected; '; end;
  begin insert into body_logs (user_id,weight_kg) values (a,7); f := f || 'H8 '; exception when others then r := r || 'H8 7 kg body weight rejected; '; end;
  execute 'set local role anon';
  begin perform count(*) from exercises; f := f || 'H9 '; exception when others then r := r || 'H9 anon has no table access; '; end;
  raise exception 'HEALTH %|| FAILURES: %', r, coalesce(nullif(f,''),'none');
end $$;
