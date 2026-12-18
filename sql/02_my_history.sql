-- Câu hỏi nghiệp vụ: Xem trang 2 các đơn approved năm 2026?
-- Kỹ thuật: WHERE, ORDER BY, LIMIT/OFFSET
-- Giải thích: Ví dụ $2=approved, $3=2026, $4=10, $5=10. ID phá hòa khi trùng ngày.
-- Được dùng ở đâu: Bài tập tương đương Prisma findMany với skip, take.
SELECT * FROM leave_requests
WHERE ($1::int IS NULL OR user_id=$1) AND ($2::text IS NULL OR status=$2)
 AND ($3::int IS NULL OR (start_date<make_date($3+1,1,1) AND end_date>=make_date($3,1,1)))
ORDER BY start_date DESC,id DESC LIMIT $4 OFFSET $5;
