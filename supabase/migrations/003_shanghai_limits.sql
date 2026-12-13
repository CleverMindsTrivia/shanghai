create table if not exists public.shanghai_limits (
 bucket text primary key,
 hits integer not null default 1,
 expires_at timestamptz not null
);
alter table public.shanghai_limits enable row level security;
revoke all on public.shanghai_limits from public, anon, authenticated;
grant select, insert, update, delete on public.shanghai_limits to service_role;
create index if not exists shanghai_limits_expiry on public.shanghai_limits(expires_at);
create or replace function public.shanghai_check_limit(p_key text, p_window integer, p_limit integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare current_hits integer; bucket_key text;
begin
 if length(p_key)>160 or p_window not in (60,600) or p_limit<1 or p_limit>2000 then raise exception 'Invalid rate limit'; end if;
 bucket_key := p_key || ':' || floor(extract(epoch from clock_timestamp()) / p_window)::text;
 insert into public.shanghai_limits as limits(bucket,hits,expires_at)
 values(bucket_key,1,clock_timestamp()+make_interval(secs=>p_window*2))
 on conflict(bucket) do update set hits=limits.hits+1 returning hits into current_hits;
 return current_hits<=p_limit;
end;
$$;
revoke all on function public.shanghai_check_limit(text,integer,integer) from public, anon, authenticated;
grant execute on function public.shanghai_check_limit(text,integer,integer) to service_role;
create or replace function public.shanghai_cleanup()
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare rooms_removed integer; limits_removed integer; voices_removed integer;
begin
 delete from public.shanghai_limits where expires_at<clock_timestamp(); get diagnostics limits_removed=row_count;
 delete from public.shanghai_voice where expires_at<clock_timestamp(); get diagnostics voices_removed=row_count;
 delete from public.shanghai_rooms where expires_at<clock_timestamp(); get diagnostics rooms_removed=row_count;
 return jsonb_build_object('rooms',rooms_removed,'limits',limits_removed,'voice',voices_removed);
end;
$$;
revoke all on function public.shanghai_cleanup() from public, anon, authenticated;
grant execute on function public.shanghai_cleanup() to service_role;
