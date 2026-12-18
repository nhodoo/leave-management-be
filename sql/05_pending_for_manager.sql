-- Câu hỏi nghiệp vụ: Ai đang chờ tôi duyệt?
-- Kỹ thuật: INNER JOIN
-- Giải thích: Lọc theo manager_id hiện tại của chủ đơn.
-- Được dùng ở đâu: Minh họa relation owner, department và type trong ApprovalsRepository.pending.
SELECT r.*,u.full_name,d.name AS department,t.name AS leave_type
FROM leave_requests r
INNER JOIN users u ON u.id=r.user_id
INNER JOIN departments d ON d.id=u.department_id
INNER JOIN leave_types t ON t.id=r.leave_type_id
WHERE u.manager_id=$1 AND r.status='pending'
ORDER BY r.start_date,r.id;
