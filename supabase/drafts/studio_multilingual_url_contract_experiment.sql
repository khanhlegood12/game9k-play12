-- LOCAL EXPERIMENT ONLY. Deliberately restrictive, not a general HTTPS parser,
-- network safety check, ownership proof or production migration. Do not grant,
-- wire to RPCs or deploy until the URL policy and existing URLs are reviewed.
create function public.game9k_multilingual_url_contract_experiment(value text)
returns boolean language plpgsql immutable set search_path='' as $$
declare authority text; hostname text; port text; labels text[]; label text;
begin
 if value is null or pg_catalog.char_length(value)>2048 or value collate "C" !~ '^https://[!-~]+$' or pg_catalog.strpos(value,pg_catalog.chr(92))>0 then return false; end if;
 authority:=pg_catalog.substring(value,'^https://([^/?#]+)');
 if authority is null or pg_catalog.char_length(authority)-pg_catalog.char_length(pg_catalog.replace(authority,':',''))>1 then return false; end if;
 hostname:=pg_catalog.split_part(authority,':',1);
 if hostname='' or pg_catalog.char_length(hostname)>253 then return false; end if;
 if pg_catalog.strpos(authority,':')>0 then
  port:=pg_catalog.split_part(authority,':',2);
  if port collate "C" !~ '^[0-9]{1,5}$' then return false; end if;
  if port::integer<1 or port::integer>65535 then return false; end if;
 end if;
 labels:=pg_catalog.string_to_array(hostname,'.');
 if pg_catalog.array_length(labels,1)<2 or labels[pg_catalog.array_length(labels,1)] collate "C" !~ '^[A-Za-z]{2,63}$' then return false; end if;
 foreach label in array labels loop
  if pg_catalog.lower(label collate "C") like 'xn--%' or label collate "C" !~ '^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$' then return false; end if;
 end loop;
 return true;
end $$;
revoke all on function public.game9k_multilingual_url_contract_experiment(text) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.game9k_multilingual_url_contract_experiment(text) from service_role; end if;
end $$;
