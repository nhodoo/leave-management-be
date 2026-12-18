-- Each request contributes one row per year. Keep recorded days for single-year requests.
CREATE VIEW v_request_years AS
SELECT r.id,r.user_id,r.leave_type_id,r.status,y.year,
 CASE WHEN extract(year FROM start_date)=extract(year FROM end_date) THEN r.days
 ELSE (SELECT count(*)::int FROM generate_series(
   greatest(r.start_date,make_date(y.year,1,1))::timestamp,
   least(r.end_date,make_date(y.year,12,31))::timestamp,interval '1 day') d
   WHERE extract(isodow FROM d)<=5 AND NOT EXISTS (SELECT FROM holidays h WHERE h.date=d::date))
 END AS days
FROM leave_requests r
CROSS JOIN LATERAL generate_series(extract(year FROM start_date)::int,extract(year FROM end_date)::int) y(year);

CREATE VIEW v_department_leave_usage AS
WITH years AS (
  SELECT year FROM leave_balances UNION SELECT year FROM v_request_years
), per_user AS (
  SELECT r.user_id, r.year, sum(r.days) AS total
  FROM v_request_years r WHERE r.status='approved'
  GROUP BY r.user_id, r.year
)
SELECT d.id AS department_id, d.name, y.year,
       count(u.id)::int AS people,
       coalesce(sum(p.total),0)::int AS total_days,
       coalesce(round(sum(p.total)/nullif(count(u.id),0),2),0)::float8 AS average_days
FROM departments d CROSS JOIN years y
LEFT JOIN users u ON u.department_id=d.id
LEFT JOIN per_user p ON p.user_id=u.id AND p.year=y.year
GROUP BY d.id, d.name, y.year;
