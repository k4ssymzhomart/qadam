-- LT-2 (docs/04 §8.4): 4 rows, each t.
--   psql "$DB_URL" -v cid=… -v coupons=250 -f tests/load/assert-claim.sql
select format('A %s coupons', :coupons) as check_name, count(*) = :coupons as ok
  from public.coupons where campaign_id = :'cid'
union all select format('B issued_count is %s', :coupons), issued_count = :coupons from public.campaigns where id = :'cid'
union all select 'C nobody has two', count(*) = 0 from (
  select user_id from public.coupons where campaign_id = :'cid' group by user_id having count(*) > 1) x
union all select format('D %s coupons have claim keys', :coupons), count(distinct k.id) = :coupons
  from public.coupons k join private.coupon_claim_keys ck on ck.coupon_id = k.id where k.campaign_id = :'cid';
