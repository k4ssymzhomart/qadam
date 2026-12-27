-- LT-1 and the production smoke (docs/04 §8.3 verbatim, the counts from the seed): 8 rows, each t.
--   psql "$DB_URL" -v cid=… -v herd='{…}' -v scanners='{…}' -v coupons=300 -v scans=460 -v self=30 -f tests/load/assert.sql
select format('A %s redeemed', :coupons) as check_name, count(*) = :coupons as ok
  from public.coupons where campaign_id = :'cid' and status = 'redeemed'
union all select 'B none active', count(*) = 0 from public.coupons where campaign_id = :'cid' and status = 'active'
union all select format('C %s scan rows', :scans), count(*) = :scans from public.coupon_scans where campaign_id = :'cid'
union all select 'D one redeemed row per coupon, by its redeemer', count(*) = 0 from (
  select k.id from public.coupons k
  left join public.coupon_scans s on s.coupon_id = k.id and s.result = 'redeemed'
  where k.campaign_id = :'cid' group by k.id
  having count(s.id) <> 1 or bool_or(s.scanned_by is distinct from k.redeemed_by)) x
union all select 'E herd: 1 redeemed + 4 already_used each', count(*) = cardinality(:'herd'::text[]) from (
  select k.id from public.coupons k join public.coupon_scans s on s.coupon_id = k.id
  where k.campaign_id = :'cid' and k.token = any (:'herd'::text[]) group by k.id
  having count(*) filter (where s.result = 'redeemed') = 1
     and count(*) filter (where s.result = 'already_used') = 4) y
union all select 'F redeemed only by the 5 scanners', count(*) = 0 from public.coupons
  where campaign_id = :'cid' and status = 'redeemed' and not (redeemed_by = any (:'scanners'::uuid[]))
union all select format('G %s self repeats', :self), count(*) = :self from public.coupon_scans where campaign_id = :'cid' and self_repeat
union all select 'H counters', issued_count = :coupons and redeemed_count = :coupons from public.campaigns where id = :'cid';
