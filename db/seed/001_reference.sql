INSERT INTO departments(name) VALUES
 ('Nhân sự'), ('Kỹ thuật'), ('Kinh doanh'), ('Kế toán'), ('Vận hành'), ('Marketing');

-- next statement
INSERT INTO leave_types(code,name,default_days,is_paid) VALUES
 ('ANNUAL','Phép năm',12,true), ('SICK','Nghỉ ốm',30,true),
 ('UNPAID','Nghỉ không lương',0,false), ('WEDDING','Nghỉ kết hôn',3,true);

-- next statement
-- Lịch demo tuần làm việc T2–T6, không hoán đổi ngày làm việc với thứ Bảy.
INSERT INTO holidays(date,name)
SELECT make_date(y,m,d),label
FROM generate_series(2024,2027) y
CROSS JOIN (VALUES (1,1,'Tết Dương lịch'),(4,30,'Ngày Chiến thắng'),
 (5,1,'Quốc tế Lao động'),(9,2,'Quốc khánh')) AS fixed(m,d,label);

-- next statement
INSERT INTO holidays(date,name)
SELECT first_day+i, 'Tết Nguyên đán và nghỉ bù'
FROM (VALUES (date '2024-02-08',7),(date '2025-01-27',5),
 (date '2026-02-16',5),(date '2027-02-04',7)) AS tet(first_day,n)
CROSS JOIN LATERAL generate_series(0,n-1) i;

-- next statement
INSERT INTO holidays(date,name) VALUES
 ('2024-04-18','Giỗ Tổ Hùng Vương'), ('2024-09-03','Quốc khánh'),
 ('2025-04-07','Giỗ Tổ Hùng Vương'), ('2025-09-01','Quốc khánh'),
 ('2026-04-26','Giỗ Tổ Hùng Vương'), ('2026-04-27','Nghỉ bù Giỗ Tổ'),
 ('2026-09-01','Quốc khánh'), ('2026-11-24','Ngày Văn hóa Việt Nam'),
 ('2027-04-16','Giỗ Tổ Hùng Vương'), ('2027-05-03','Nghỉ bù Quốc tế Lao động'),
 ('2027-07-27','Ngày Tổ quốc tri ân và Ngày Thương binh, liệt sĩ'),
 ('2027-09-03','Quốc khánh'), ('2027-11-24','Ngày Văn hóa Việt Nam');
