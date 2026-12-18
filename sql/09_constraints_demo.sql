-- Câu hỏi nghiệp vụ: DB ngăn dữ liệu sai và trùng lịch như thế nào?
-- Kỹ thuật: CHECK, UNIQUE, EXCLUDE, FK và khối EXCEPTION trong PL/pgSQL.
-- Giải thích: Mỗi lỗi phải đúng SQLSTATE. Cuối bài hoàn tác các dòng thử.
-- Được dùng ở đâu: tests/seed.test.ts, schema thử nghiệm riêng.
DO $$
DECLARE
 d int; u int; other_user int; t int; other_type int; r int;
BEGIN
 BEGIN
  INSERT INTO departments(name) VALUES ('Demo constraints') RETURNING id INTO d;
  INSERT INTO users(email,password_hash,full_name,role,department_id,hired_at)
    VALUES ('a@constraints.invalid','!','A','employee',d,current_date) RETURNING id INTO u;
  INSERT INTO users(email,password_hash,full_name,role,department_id,hired_at)
    VALUES ('b@constraints.invalid','!','B','employee',d,current_date) RETURNING id INTO other_user;
  INSERT INTO leave_types(code,name,default_days,is_paid) VALUES ('TEST_A','A',3,true) RETURNING id INTO t;
  INSERT INTO leave_types(code,name,default_days,is_paid) VALUES ('TEST_B','B',3,true) RETURNING id INTO other_type;
  BEGIN
   UPDATE users SET email='a@constraints.invalid' WHERE id=other_user;
   RAISE EXCEPTION 'Duplicate email accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
   UPDATE users SET manager_id=u WHERE id=u;
   RAISE EXCEPTION 'Self management accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
   INSERT INTO leave_balances VALUES (u,t,2027,3,-1);
   RAISE EXCEPTION 'Negative usage accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  INSERT INTO leave_requests(user_id,leave_type_id,start_date,end_date,days,reason)
   VALUES (u,t,'2027-01-04','2027-01-05',2,'Demo') RETURNING id INTO r;
  BEGIN
   UPDATE leave_requests SET end_date='2027-01-03' WHERE id=r;
   RAISE EXCEPTION 'Reversed dates accepted';
  EXCEPTION WHEN check_violation OR data_exception THEN NULL; END;
  BEGIN
   UPDATE leave_requests SET status='rejected' WHERE id=r;
   RAISE EXCEPTION 'Missing rejection reason accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
   INSERT INTO leave_requests(user_id,leave_type_id,start_date,end_date,days,reason,status)
    VALUES (u,other_type,'2027-01-05','2027-01-06',2,'Demo','approved');
   RAISE EXCEPTION 'Overlapping requests accepted';
  EXCEPTION WHEN SQLSTATE '23P01' THEN RAISE NOTICE '23P01: overlap blocked'; END;
  INSERT INTO leave_requests(user_id,leave_type_id,start_date,end_date,days,reason,status,reject_reason)
   VALUES (u,t,'2027-01-04','2027-01-04',1,'Demo','cancelled',NULL),
          (u,t,'2027-01-05','2027-01-05',1,'Demo','rejected','Demo'),
          (other_user,t,'2027-01-05','2027-01-05',1,'Demo','approved',NULL);
  BEGIN
   DELETE FROM leave_types WHERE id=t;
   RAISE EXCEPTION 'Referenced type deleted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  INSERT INTO leave_request_logs(request_id,actor_id,action,to_status) VALUES (r,u,'create','pending');
  DELETE FROM leave_requests WHERE id=r;
  IF EXISTS(SELECT 1 FROM leave_request_logs WHERE request_id=r) THEN RAISE EXCEPTION 'Cascade failed'; END IF;
  RAISE SQLSTATE 'P0901';
 EXCEPTION WHEN SQLSTATE 'P0901' THEN RAISE NOTICE 'Constraints OK. Demo rows rolled back.'; END;
END $$;
