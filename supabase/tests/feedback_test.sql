do $$
declare me uuid := 'ffffffff-0000-4000-8000-000000000001'; other uuid := 'ffffffff-0000-4000-8000-000000000002'; n int; r text := '';
begin
  insert into auth.users (id, email) values (me, 'f1@t.dev'), (other, 'f2@t.dev');
  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);
  execute 'set local role authenticated';
  insert into feedback (kind, rating, message, contact_ok, platform) values ('idea', 5, 'Love it, add yoga', true, 'android');
  insert into feedback (kind, rating, source) values ('prompt', 4, 'after_workout');
  select count(*) into n from feedback; r := r || 'own rows visible=' || n || ' (want 2); ';
  begin
    insert into feedback (user_id, kind, message) values (other, 'idea', 'spoof');
    r := r || 'BAD spoof accepted; ';
  exception when insufficient_privilege or check_violation then r := r || 'spoofing another member refused; ';
  end;
  begin
    insert into feedback (kind) values ('idea');
    r := r || 'BAD empty accepted; ';
  exception when check_violation then r := r || 'empty feedback refused; ';
  end;
  update feedback set message = 'edited'; get diagnostics n = row_count; r := r || 'edits=' || n || ' (want 0); ';
  delete from feedback; get diagnostics n = row_count; r := r || 'deletes=' || n || ' (want 0); ';
  begin
    for i in 1..30 loop insert into feedback (kind, rating) values ('other', 3); end loop;
    r := r || 'BAD no rate limit; ';
  exception when others then r := r || 'rate limit ok; ';
  end;
  begin
    perform count(*) from private.feedback_inbox; r := r || 'BAD member read inbox';
  exception when insufficient_privilege then r := r || 'inbox hidden from members';
  end;
  raise exception 'FEEDBACK %', r;
end $$;
