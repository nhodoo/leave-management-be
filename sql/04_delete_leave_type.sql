-- Câu hỏi nghiệp vụ: Xóa loại phép chưa dùng thế nào?
-- Kỹ thuật: DELETE, ON DELETE RESTRICT
-- Giải thích: Truyền ID mới để xóa. Nếu có đơn hoặc số dư tham chiếu, FK trả 23503.
-- Được dùng ở đâu: Bài tập tương đương Prisma leaveType.delete.
DELETE FROM leave_types WHERE id=$1 RETURNING *;
