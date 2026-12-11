/**
 * Shared joins for the web progress screen and periodic worker.
 * Requires the contact alias "c". A linked property is not a verified match.
 * An explicit review or a newer import always wins over stale ownership rows.
 */
export const reportCandidateJoins = `
  left join lateral (
    select q.id, q.status, q.result
    from home_resolution_queue q
    where q.contact_id = c.id and q.org_id = c.org_id
    order by q.created_at desc, q.id desc limit 1
  ) match_job on true
  left join lateral (
    select o.*, count(*) over ()::int as active_home_count
    from ownerships o
    where o.contact_id = c.id and o.org_id = c.org_id and o.ended_at is null
    order by o.is_primary_residence desc, o.created_at desc, o.id desc limit 1
  ) report_home on true
  left join properties p on p.id = report_home.property_id
  left join lateral (
    select v.* from valuations v
    where v.property_id = report_home.property_id
    order by v.as_of desc, v.created_at desc, v.id desc limit 1
  ) report_value on true`;

export const verifiedReportMatch = `(
  p.id is not null and report_home.active_home_count = 1 and (
    (match_job.status = 'done' and match_job.result->>'propertyId' = p.id::text
      and match_job.result->>'status' in ('matched','agent_verified'))
    or (match_job.status is null and report_home.resolution_source in ('agent','agent_confirmed_by_feed')
      and report_home.resolution_confidence = 'high')
  )
)`;

export const usableReportEstimate = `(
  report_value.low > 0 and report_value.low <= report_value.mid
  and report_value.mid <= report_value.high
  and report_value.as_of between current_date - 90 and current_date
)`;

export const reportMatchState = `case
  when match_job.status = 'pending' then 'searching'
  when ${verifiedReportMatch} then 'matched'
  when match_job.status is not null or p.id is not null then 'help'
  else 'no_address'
end`;
