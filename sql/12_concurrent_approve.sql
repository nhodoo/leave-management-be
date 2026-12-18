-- Câu hỏi nghiệp vụ: Hai người cùng duyệt hai đơn một ngày, chỉ còn một ngày phép thì sao?
-- Kỹ thuật: READ COMMITTED, SELECT FOR UPDATE, UPDATE có điều kiện, hai phiên psql.
-- Giải thích: Dùng hai bảng mô phỏng độc lập. A commit trước, B đọc lại số dư và không thể trừ.
-- Được dùng ở đâu: Bài thực hành Phase 07. tests/workflow.test.ts kiểm tra trên API thật.

-- 1. Chạy một lần ở A trong DB thực hành. Dừng nếu tên bảng đã tồn tại.
BEGIN;
CREATE TABLE lab12_balance (id int PRIMARY KEY, entitled int, used int);
CREATE TABLE lab12_requests (id int PRIMARY KEY, status text);
INSERT INTO lab12_balance VALUES (1, 12, 11);
INSERT INTO lab12_requests VALUES (101, 'pending'), (102, 'pending');
COMMIT;

-- 2. Chạy ở A rồi tạm dừng trước COMMIT.
BEGIN;
SELECT * FROM lab12_balance WHERE id=1 FOR UPDATE;
UPDATE lab12_balance SET used=used+1 WHERE id=1 AND used<entitled;
UPDATE lab12_requests SET status='approved' WHERE id=101;

-- 3. Chạy tại B. SELECT chờ A nhả khóa.
BEGIN;
SELECT * FROM lab12_balance WHERE id=1 FOR UPDATE;

-- 4. Quay lại A, chỉ chạy dòng sau.
COMMIT;

-- 5. Ở B, đã thấy used=12. UPDATE 0 nên đơn 102 vẫn pending.
WITH charged AS (
 UPDATE lab12_balance SET used=used+1 WHERE id=1 AND used<entitled RETURNING id
)
UPDATE lab12_requests SET status='approved' WHERE id=102 AND EXISTS (SELECT FROM charged);
COMMIT;
SELECT * FROM lab12_requests ORDER BY id;

-- 6. Khi học xong, chỉ dọn hai bảng do chính bạn tạo ở bước 1.
-- DROP TABLE lab12_requests, lab12_balance;
