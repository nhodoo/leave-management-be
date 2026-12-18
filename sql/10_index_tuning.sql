-- Câu hỏi nghiệp vụ: Hai truy vấn được lợi gì từ index?
-- Kỹ thuật: Composite index, partial index, EXPLAIN ANALYZE
-- Giải thích: Chỉ chạy ở DB học tập vì DDL giữ khóa. ROLLBACK khôi phục chỉ mục gốc.
-- Được dùng ở đâu: So sánh với migration 003
BEGIN;
SET LOCAL lock_timeout='3s';
DROP INDEX IF EXISTS requests_history,requests_pending;
ANALYZE leave_requests;
EXPLAIN (ANALYZE,BUFFERS) SELECT * FROM leave_requests WHERE user_id=20 AND status='approved' ORDER BY start_date DESC,id DESC LIMIT 10;
EXPLAIN (ANALYZE,BUFFERS) SELECT r.id FROM users u JOIN leave_requests r ON u.id=r.user_id WHERE u.manager_id=(SELECT id FROM users WHERE email='manager@demo.com') AND r.status='pending' ORDER BY r.start_date;

CREATE INDEX requests_history ON leave_requests(user_id,status,start_date DESC,id DESC);
CREATE INDEX requests_pending ON leave_requests(user_id,start_date) WHERE status='pending';
ANALYZE leave_requests;
EXPLAIN (ANALYZE,BUFFERS) SELECT * FROM leave_requests WHERE user_id=20 AND status='approved' ORDER BY start_date DESC,id DESC LIMIT 10;
EXPLAIN (ANALYZE,BUFFERS) SELECT r.id FROM users u JOIN leave_requests r ON u.id=r.user_id WHERE u.manager_id=(SELECT id FROM users WHERE email='manager@demo.com') AND r.status='pending' ORDER BY r.start_date;
ROLLBACK;
