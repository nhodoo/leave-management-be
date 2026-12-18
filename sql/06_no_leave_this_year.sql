-- Câu hỏi nghiệp vụ: Nhân viên nào chưa nghỉ trong năm nay?
-- Kỹ thuật: LEFT JOIN, IS NULL
-- Giải thích: Đặt điều kiện trạng thái trong ON để giữ người không có đơn được duyệt.
-- Được dùng ở đâu: Bài tập HR trong psql
SELECT u.id,u.full_name FROM users u
LEFT JOIN v_request_years r ON r.user_id=u.id AND r.status='approved'
 AND r.year=extract(year FROM current_date) AND r.days>0
WHERE u.role='employee' AND r.id IS NULL;
