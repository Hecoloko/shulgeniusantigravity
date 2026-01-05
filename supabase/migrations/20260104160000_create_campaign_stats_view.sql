create or replace view view_campaign_stats as
select
  campaign_id,
  coalesce(sum(amount), 0) as total_raised,
  count(distinct person_id) as donor_count,
  count(*) as payment_count
from payments
where status = 'completed'
group by campaign_id;
