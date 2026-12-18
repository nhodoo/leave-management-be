-- Câu hỏi nghiệp vụ: Duyệt đơn có lương và trừ ngày thế nào?
-- Kỹ thuật: FOR UPDATE, UPDATE RETURNING
-- Giải thích: Service đã khóa đơn pending. Khóa số dư từng năm rồi tăng used nếu đủ. Cùng transaction với đổi trạng thái và log.
-- Được dùng ở đâu: Minh họa lockBalance và Prisma update trong charge.
WITH locked AS (
 SELECT * FROM leave_balances
 WHERE user_id=$1 AND leave_type_id=$2 AND year=$3
 FOR UPDATE
)
UPDATE leave_balances b SET used_days=b.used_days+$4
FROM locked l
WHERE (b.user_id,b.leave_type_id,b.year)=(l.user_id,l.leave_type_id,l.year)
 AND l.used_days+$4 BETWEEN 0 AND l.entitled_days
RETURNING b.used_days;
