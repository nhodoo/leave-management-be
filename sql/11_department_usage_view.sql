-- Câu hỏi nghiệp vụ: Mỗi phòng nghỉ bao nhiêu ngày?
-- Kỹ thuật: CREATE VIEW
-- Giải thích: Gộp trước theo người rồi chia cho cả người không nghỉ. Chạy sau migration 002.
-- Được dùng ở đâu: ReportsRepository.departmentUsage qua v_department_leave_usage
CREATE OR REPLACE VIEW v_department_leave_usage AS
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
