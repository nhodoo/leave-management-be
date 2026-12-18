-- Câu hỏi nghiệp vụ: Ai đã dùng trên 80% phép năm?
-- Kỹ thuật: GROUP BY, HAVING
-- Giải thích: So sánh sau khi tổng hợp. Đúng 80% không được tính.
-- Được dùng ở đâu: ReportsRepository.highUsage
SELECT u.id,u.full_name,sum(b.used_days)::int AS used,sum(b.entitled_days)::int AS entitled
FROM leave_balances b JOIN users u ON u.id=b.user_id JOIN leave_types t ON t.id=b.leave_type_id
WHERE t.code='ANNUAL' AND b.year=$1 AND u.role='employee'
GROUP BY u.id HAVING sum(b.used_days)>0.8*sum(b.entitled_days)
ORDER BY u.id;
