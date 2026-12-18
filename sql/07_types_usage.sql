-- Câu hỏi nghiệp vụ: Mỗi loại có bao nhiêu đơn năm 2026?
-- Kỹ thuật: RIGHT JOIN
-- Giải thích: COUNT(r.id) không đếm NULL. Đảo vị trí hai bảng và dùng LEFT JOIN cũng cho cùng kết quả.
-- Được dùng ở đâu: Bài tập HR trong psql
SELECT t.code,count(r.id) AS requests FROM v_request_years r
RIGHT JOIN leave_types t ON r.leave_type_id=t.id AND r.year=2026
GROUP BY t.code ORDER BY t.code;
