SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';

-- next statement
-- Hai mốc cùng nhịp 14 ngày, tránh tuần nghỉ Tết trọn vẹn.
WITH slots AS (
 SELECT u.id AS user_id, manager_id, i,
   CASE WHEN u.id%2=0 THEN date '2024-01-10' ELSE date '2025-02-10' END + 14*i AS first_day,
   CASE (i+u.id)%10 WHEN 7 THEN 'rejected' WHEN 8 THEN 'cancelled'
     WHEN 9 THEN 'pending' ELSE 'approved' END AS state
 FROM users u CROSS JOIN LATERAL generate_series(0,CASE WHEN u.id%2=0 THEN 50 ELSE 48 END) i
 WHERE role='employee'
), calendar AS (
 SELECT s.*, first_day + ((user_id+i)%3) AS proposed_end,
   row_number() OVER (PARTITION BY user_id,extract(year FROM first_day) ORDER BY i) AS slot
 FROM slots s
), requests AS (
 SELECT c.*, t.id AS type_id,
   least(date_trunc('year',first_day::timestamp)::date + interval '1 year - 1 day',
    greatest(proposed_end,first_day+work.first_offset))::date AS last_day
 FROM calendar c
 -- Hạn mức tối đa ngay cả khi mỗi đơn dài 3 ngày: 4×3, 1×3, 10×3.
 JOIN leave_types t ON t.code=CASE WHEN slot<=4 THEN 'ANNUAL' WHEN slot=5 THEN 'WEDDING'
   WHEN slot<=15 THEN 'SICK' ELSE 'UNPAID' END
 CROSS JOIN LATERAL (
   SELECT min(k) first_offset FROM generate_series(0,2) k
   WHERE extract(isodow FROM first_day+k)<=5 AND NOT EXISTS
    (SELECT 1 FROM holidays WHERE date=first_day+k)
 ) work
)
INSERT INTO leave_requests(user_id,leave_type_id,start_date,end_date,days,reason,status,
 approver_id,decided_at,reject_reason,created_at,updated_at)
SELECT user_id,type_id,first_day,last_day,
 (SELECT count(*) FROM generate_series(0,last_day-first_day) k
  WHERE extract(isodow FROM first_day+k)<=5 AND NOT EXISTS
   (SELECT 1 FROM holidays WHERE date=first_day+k)),
 'Đơn nghỉ minh họa',state,
 CASE WHEN state IN ('approved','rejected') THEN manager_id END,
 CASE WHEN state IN ('approved','rejected') THEN first_day-3 END,
 CASE WHEN state='rejected' THEN 'Cần bố trí lại lịch' END,
 first_day-5,CASE WHEN state='pending' THEN first_day-5 ELSE first_day-3 END
FROM requests ORDER BY user_id,i;

-- next statement
INSERT INTO leave_request_logs(request_id,actor_id,action,to_status,created_at)
SELECT id,user_id,'create','pending',created_at FROM leave_requests;

-- next statement
INSERT INTO leave_request_logs(request_id,actor_id,action,from_status,to_status,note,created_at)
SELECT id,coalesce(approver_id,user_id),
 CASE status WHEN 'approved' THEN 'approve' WHEN 'rejected' THEN 'reject' ELSE 'cancel' END,
 'pending',status,reject_reason,updated_at
FROM leave_requests WHERE status<>'pending';

-- next statement
WITH used AS (
 SELECT user_id,leave_type_id,extract(year FROM start_date)::int AS year,sum(days) AS total
 FROM leave_requests WHERE status='approved' GROUP BY 1,2,3
)
INSERT INTO leave_balances(user_id,leave_type_id,year,entitled_days,used_days)
SELECT u.id,t.id,y,t.default_days,CASE WHEN t.is_paid THEN coalesce(used.total,0) ELSE 0 END
FROM users u CROSS JOIN leave_types t CROSS JOIN generate_series(2024,2027) y
LEFT JOIN used ON used.user_id=u.id AND used.leave_type_id=t.id AND used.year=y;
