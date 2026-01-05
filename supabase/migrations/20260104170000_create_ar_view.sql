create or replace view view_ar_stats as
select
  p.id as person_id,
  p.first_name,
  p.last_name,
  p.hebrew_name,
  p.balance,
  p.shul_id,
  
  -- Aging Buckets (Estimated based on outstanding invoices)
  -- Note: True aging requires checking specific unpaid invoice dates.
  -- Limitation: If 'balance' is a single column on people, we rely on it.
  -- BETTER: Join with invoices to get true aging.
  
  coalesce(sum(case when i.status = 'sent' and i.created_at >= now() - interval '30 days' then i.balance_due else 0 end), 0) as current_due,
  coalesce(sum(case when i.status = 'sent' and i.created_at < now() - interval '30 days' and i.created_at >= now() - interval '60 days' then i.balance_due else 0 end), 0) as past_30,
  coalesce(sum(case when i.status = 'sent' and i.created_at < now() - interval '60 days' and i.created_at >= now() - interval '90 days' then i.balance_due else 0 end), 0) as past_60,
  coalesce(sum(case when i.status = 'sent' and i.created_at < now() - interval '90 days' then i.balance_due else 0 end), 0) as past_90

from people p
left join invoices i on p.id = i.person_id and i.status = 'sent'
where p.balance > 0
group by p.id, p.first_name, p.last_name, p.hebrew_name, p.balance, p.shul_id;
