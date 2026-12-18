CREATE TABLE schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());

-- 001_schema.sql
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;

CREATE TABLE departments (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('employee','manager','hr_admin')),
  department_id integer NOT NULL REFERENCES departments,
  manager_id integer REFERENCES users CHECK (manager_id <> id),
  hired_at date NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE leave_types (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  default_days integer NOT NULL CHECK (default_days >= 0),
  is_paid boolean NOT NULL
);

CREATE TABLE holidays (
  date date PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE leave_balances (
  user_id integer REFERENCES users,
  leave_type_id integer REFERENCES leave_types,
  year integer NOT NULL,
  entitled_days integer NOT NULL,
  used_days integer NOT NULL DEFAULT 0 CHECK (used_days BETWEEN 0 AND entitled_days),
  PRIMARY KEY (user_id, leave_type_id, year)
);

CREATE TABLE leave_requests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users,
  leave_type_id integer NOT NULL REFERENCES leave_types ON DELETE RESTRICT,
  start_date date NOT NULL,
  end_date date NOT NULL CHECK (end_date >= start_date),
  days integer NOT NULL CHECK (days > 0),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','cancelled','rejected')),
  approver_id integer REFERENCES users,
  decided_at timestamptz,
  reject_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'rejected' OR reject_reason IS NOT NULL),
  CONSTRAINT leave_requests_no_overlap EXCLUDE USING gist (
    user_id WITH =, daterange(start_date, end_date, '[]') WITH &&
  ) WHERE (status IN ('pending','approved'))
);

CREATE TABLE leave_request_logs (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id integer NOT NULL REFERENCES leave_requests ON DELETE CASCADE,
  actor_id integer NOT NULL REFERENCES users,
  action text NOT NULL,
  from_status text,
  to_status text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX request_logs_request_idx ON leave_request_logs(request_id);


-- 002_department_usage.sql
-- Each request contributes one row per year. Keep recorded days for single-year requests.
CREATE VIEW v_request_years AS
SELECT r.id,r.user_id,r.leave_type_id,r.status,y.year,
 CASE WHEN extract(year FROM start_date)=extract(year FROM end_date) THEN r.days
 ELSE (SELECT count(*)::int FROM generate_series(
   greatest(r.start_date,make_date(y.year,1,1))::timestamp,
   least(r.end_date,make_date(y.year,12,31))::timestamp,interval '1 day') d
   WHERE extract(isodow FROM d)<=5 AND NOT EXISTS (SELECT FROM holidays h WHERE h.date=d::date))
 END AS days
FROM leave_requests r
CROSS JOIN LATERAL generate_series(extract(year FROM start_date)::int,extract(year FROM end_date)::int) y(year);

CREATE VIEW v_department_leave_usage AS
WITH years AS (
  SELECT year FROM leave_balances UNION SELECT year FROM v_request_years
), per_user AS (
  SELECT r.user_id, r.year, sum(r.days) AS total
  FROM v_request_years r WHERE r.status='approved'
  GROUP BY r.user_id, r.year
)
SELECT d.id AS department_id, d.name, y.year,
       count(u.id)::int AS people,
       coalesce(sum(p.total),0)::int AS total_days,
       coalesce(round(sum(p.total)/nullif(count(u.id),0),2),0)::float8 AS average_days
FROM departments d CROSS JOIN years y
LEFT JOIN users u ON u.department_id=d.id
LEFT JOIN per_user p ON p.user_id=u.id AND p.year=y.year
GROUP BY d.id, d.name, y.year;


-- 003_indexes.sql
CREATE INDEX requests_history ON leave_requests(user_id,status,start_date DESC,id DESC);
CREATE INDEX requests_pending ON leave_requests(user_id,start_date) WHERE status='pending';

