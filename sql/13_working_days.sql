-- Câu hỏi nghiệp vụ: Từ 24/12 đến 02/01 có mấy ngày làm việc?
-- Kỹ thuật: generate_series, NOT EXISTS
-- Giải thích: Tính cả hai đầu, bỏ cuối tuần và lễ, gom theo năm để trừ đúng hạn mức.
-- Được dùng ở đâu: LeaveRequestsRepository.workingDays
SELECT extract(year FROM d)::int AS year,count(*)::int AS days
FROM generate_series($1::date::timestamp,$2::date::timestamp,interval '1 day') d
WHERE extract(isodow FROM d)<=5 AND NOT EXISTS (SELECT 1 FROM holidays h WHERE h.date=d::date)
GROUP BY 1 ORDER BY 1;
