-- Câu hỏi nghiệp vụ: Tạo đơn phép năm 2 ngày thế nào?
-- Kỹ thuật: INSERT RETURNING
-- Giải thích: Truyền ID người, ID loại, hai mốc, số ngày làm việc và lý do. Trạng thái mặc định pending.
-- Được dùng ở đâu: Bài tập tương đương Prisma leaveRequest.create.
INSERT INTO leave_requests(user_id,leave_type_id,start_date,end_date,days,reason)
VALUES ($1,$2,$3,$4,$5,$6) RETURNING *;
