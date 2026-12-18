# Leave Management API — Thiết kế

Hệ thống quản lý nghỉ phép nội bộ: nhân viên tạo đơn nghỉ, manager trực tiếp duyệt, HR quản lý loại phép, số ngày phép và xem báo cáo.

## 1. Vai trò

| Role | Làm được gì |
|---|---|
| `employee` | Tạo / sửa / huỷ đơn của mình, xem số ngày phép còn lại |
| `manager` | Mọi quyền của employee + duyệt / từ chối đơn của **nhân viên trực tiếp** (không duyệt đơn của chính mình) |
| `hr_admin` | Quản lý user, loại phép, cấp phép năm, xem mọi đơn và báo cáo |

## 2. Quy tắc nghiệp vụ

1. `start_date` không được ở quá khứ, `end_date >= start_date`.
2. `days` = số **ngày làm việc** trong khoảng, bỏ thứ 7, chủ nhật và ngày lễ (bảng `holidays`). Nếu `days = 0` thì báo lỗi 400.
3. Một người không được có 2 đơn `pending`/`approved` trùng ngày nhau. DB chặn bằng exclusion constraint.
4. Loại phép có lương (`is_paid = true`): khi tạo đơn, kiểm tra `entitled_days - used_days - pending_days >= days`.
5. Chỉ trừ ngày phép (`used_days`) khi đơn được **duyệt**, và phải chạy trong transaction có khoá dòng (`SELECT ... FOR UPDATE`).
6. Huỷ một đơn `approved` chỉ được khi chưa đến `start_date`, và phải hoàn lại `used_days`.
7. Mọi lần đổi trạng thái đều ghi vào `leave_request_logs`.

### Chuyển trạng thái

```
pending ──approve──▶ approved ──cancel (trước start_date)──▶ cancelled
   │
   ├──reject──▶ rejected
   └──cancel──▶ cancelled
```
Các chuyển trạng thái khác trả về `409 INVALID_STATUS_TRANSITION`.

## 3. Schema

```
departments 1──n users (department_id)
users 1──n users (manager_id: quản lý trực tiếp)
users 1──n leave_requests (user_id) ; users 1──n leave_requests (approver_id)
leave_types 1──n leave_requests ; leave_types 1──n leave_balances
users 1──n leave_balances
leave_requests 1──n leave_request_logs
holidays (độc lập)
```

| Bảng | Cột chính | Constraint đáng chú ý |
|---|---|---|
| `departments` | id, name | `UNIQUE(name)` |
| `users` | id, email, password_hash, full_name, role, department_id, manager_id, hired_at, is_active | `UNIQUE(email)`, `CHECK(role IN ('employee','manager','hr_admin'))`, `CHECK(manager_id <> id)`, FK tự tham chiếu |
| `leave_types` | id, code, name, default_days, is_paid | `UNIQUE(code)`, `CHECK(default_days >= 0)` |
| `leave_balances` | user_id, leave_type_id, year, entitled_days, used_days | `PK(user_id, leave_type_id, year)`, `CHECK(used_days BETWEEN 0 AND entitled_days)` |
| `leave_requests` | id, user_id, leave_type_id, start_date, end_date, days, reason, status, approver_id, decided_at, reject_reason, created_at, updated_at | `CHECK(end_date >= start_date)`, `CHECK(days > 0)`, `CHECK(status IN (...))`, `CHECK(status <> 'rejected' OR reject_reason IS NOT NULL)`, FK `leave_type_id ... ON DELETE RESTRICT`, **exclusion constraint chống trùng ngày** |
| `leave_request_logs` | id, request_id, actor_id, action, from_status, to_status, note, created_at | FK `request_id ... ON DELETE CASCADE` |
| `holidays` | date, name | `PK(date)` |

Exclusion constraint (cần `CREATE EXTENSION btree_gist`):
```sql
EXCLUDE USING gist (
  user_id WITH =,
  daterange(start_date, end_date, '[]') WITH &&
) WHERE (status IN ('pending', 'approved'))
```

### Seed
- 6 phòng ban, khoảng 2.000 user (1 hr_admin, mỗi phòng vài manager, còn lại là employee).
- 4 loại phép: `ANNUAL` (12 ngày, có lương), `SICK` (30 ngày, có lương), `UNPAID` (0 ngày, không lương), `WEDDING` (3 ngày, có lương).
- Ngày lễ Việt Nam 2024–2027.
- **Khoảng 100.000 đơn** trong 2024–2026, sinh bằng `generate_series`. Mỗi user có các đơn cách nhau 14 ngày, dài 1–3 ngày để không vi phạm exclusion constraint. Trạng thái phân bổ khoảng 70% approved, 10% rejected, 10% cancelled, 10% pending.
- Dữ liệu cố định để demo: `hr@demo.com`, `manager@demo.com`, `employee@demo.com`, mật khẩu `Password123!` (chỉ dùng cho dev).

## 4. API

Mọi endpoint (trừ login) đều cần `Authorization: Bearer <jwt>`.

| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| POST | `/auth/login` | public | Trả JWT `{ sub, role }` |
| GET | `/me` | đã đăng nhập | |
| POST | `/leave-requests` | employee+ | Tính `days`, kiểm tra số dư, trùng ngày |
| GET | `/leave-requests/me` | employee+ | Lọc `status`, `year`; phân trang `page`, `limit` |
| GET | `/leave-requests/:id` | chủ đơn, manager trực tiếp, hr_admin | Người khác: 404 (không lộ là đơn có tồn tại) |
| PATCH | `/leave-requests/:id` | chủ đơn, chỉ khi `pending` | Sửa ngày / lý do, tính lại `days` |
| POST | `/leave-requests/:id/cancel` | chủ đơn | Theo quy tắc 6 |
| GET | `/approvals/pending` | manager | Đơn chờ duyệt của nhân viên trực tiếp |
| POST | `/leave-requests/:id/approve` | manager trực tiếp | Transaction + `FOR UPDATE` |
| POST | `/leave-requests/:id/reject` | manager trực tiếp | Bắt buộc `reason` |
| GET | `/balances/me?year=` | employee+ | Gồm `entitled`, `used`, `pending`, `remaining` |
| GET/POST/PATCH/DELETE | `/leave-types` | hr_admin (GET: mọi người) | DELETE loại đã có đơn: 409 |
| GET | `/reports/department-usage?year=` | hr_admin | Đọc từ view `v_department_leave_usage` |

### Format lỗi
```json
{ "error": { "code": "LEAVE_OVERLAP", "message": "...", "details": [] } }
```

| HTTP | code | Khi nào |
|---|---|---|
| 400 | `VALIDATION_ERROR` | zod fail, `days = 0` |
| 401 | `UNAUTHORIZED` | thiếu token, token sai hoặc hết hạn |
| 403 | `FORBIDDEN` | sai role, không phải manager trực tiếp, tự duyệt đơn mình |
| 404 | `NOT_FOUND` | không tồn tại hoặc không có quyền xem |
| 409 | `LEAVE_OVERLAP` | Postgres `23P01` (exclusion) |
| 409 | `INSUFFICIENT_BALANCE` | không đủ ngày phép |
| 409 | `INVALID_STATUS_TRANSITION` | ví dụ duyệt một đơn đã huỷ |
| 409 | `CONFLICT` | Postgres `23505` (unique), `23503` (FK khi xoá) |

Ánh xạ mã lỗi Postgres sang AppError đặt tại **một chỗ duy nhất** (`src/db/pg-error-mapper.ts`).

### Bổ sung khi triển khai NestJS

Ứng dụng dùng JWT Bearer, trả `access_token` khi login. employee+ gồm cả manager và HR. Cả ba role được phép gửi đơn cá nhân, chỉ manager trực tiếp mới được xét duyệt. PATCH và DELETE loại phép dùng `/leave-types/:id`. Hai báo cáo và số dư cá nhân yêu cầu year. Xem mẫu body trong [api.http](../api.http).

| API bổ sung | Quyền | Ý nghĩa |
|---|---|---|
| GET, POST /users | hr_admin | Xem, tạo người dùng |
| PATCH /users/:id | hr_admin | Sửa hồ sơ, quản lý, vai trò, trạng thái hoạt động |
| PUT /balances | hr_admin | Đặt hạn mức tuyệt đối theo người, loại phép có lương và năm |
| GET /leave-requests | hr_admin | Xem toàn công ty, lọc status, year, page, limit |
| GET /reports/high-usage?year= | hr_admin | Nhân viên đã dùng trên 80% ANNUAL |

Đơn qua năm được chia ngày làm việc theo từng năm. UNPAID trả remaining bằng null. Báo cáo lấy ngày approved, chia cho toàn bộ người thuộc phòng hiện tại kể cả tài khoản đã khóa. Xem [phạm vi và giới hạn](../README.md).

## 5. Cấu trúc thư mục

Sơ đồ dưới đây là đề xuất ban đầu. Bản NestJS đăng ký route trên controller, dùng *.module.ts thay cho *.routes.ts, khởi động từ main.ts và app.module.ts. Guard, pipe, filter thay các middleware được mô tả dưới đây. Tài liệu học tập tập trung trong [SO-TAY.md](SO-TAY.md). Phần GitHub do người dùng quản lý.

```
├── db/
│   ├── migrations/        # 001_..., 002_..., chạy theo thứ tự
│   └── seed/
├── sql/                   # 12+ câu truy vấn nghiệp vụ có giải thích (mục 6)
├── src/
│   ├── config/            # đọc env bằng zod
│   ├── db/                # pool, transaction helper, pg-error-mapper
│   ├── errors/            # AppError + các lớp con
│   ├── middlewares/       # auth, requireRole, validate, errorHandler
│   ├── modules/
│   │   ├── auth/          # *.controller.ts, *.service.ts, *.repository.ts, *.schema.ts, *.routes.ts
│   │   ├── leave-requests/
│   │   ├── approvals/
│   │   ├── balances/
│   │   ├── leave-types/
│   │   └── reports/
│   ├── app.ts
│   └── server.ts
├── tests/                 # tuỳ chọn: test cho các luồng chính
├── docs/
│   ├── DESIGN.md
│   └── learn/             # file giải thích sau mỗi phần
├── api.http               # các request mẫu (VS Code REST Client)
├── docker-compose.yml
└── .github/workflows/ci.yml
```
ESLint `no-restricted-imports`: `**/*.controller.ts` không được import `src/db/**` và `**/*.repository.ts`.

## 6. Bộ SQL nghiệp vụ (`sql/`)

Mỗi file mở đầu bằng comment: **Câu hỏi nghiệp vụ / Kỹ thuật / Giải thích / Được dùng ở**.

| File | Câu hỏi nghiệp vụ | Kỹ thuật |
|---|---|---|
| `01_create_request.sql` | Nhân viên tạo đơn nghỉ phép năm 2 ngày | INSERT ... RETURNING |
| `02_my_history.sql` | Lịch sử đơn của tôi năm 2026, lọc theo trạng thái, trang 2 | SELECT, WHERE, ORDER BY, LIMIT/OFFSET |
| `03_approve_request.sql` | Duyệt đơn và trừ ngày phép | UPDATE trong transaction, `FOR UPDATE` |
| `04_delete_leave_type.sql` | Xoá loại phép chưa dùng; thử xoá loại đã dùng thì bị FK chặn | DELETE, `ON DELETE RESTRICT` |
| `05_pending_for_manager.sql` | Đơn chờ duyệt của nhân viên trực tiếp, kèm tên, phòng ban, loại phép | INNER JOIN nhiều bảng |
| `06_no_leave_this_year.sql` | Nhân viên nào chưa nghỉ ngày nào năm nay (để HR nhắc) | LEFT JOIN + `IS NULL` |
| `07_types_usage.sql` | Mọi loại phép kèm số đơn trong năm, kể cả loại chưa ai dùng; so sánh với LEFT JOIN | RIGHT JOIN |
| `08_high_usage.sql` | Nhân viên đã dùng trên 80% phép năm | GROUP BY + HAVING |
| `09_constraints_demo.sql` | Thử tạo đơn trùng ngày, ngày kết thúc trước ngày bắt đầu, số dư âm → DB chặn | Constraint (CHECK, UNIQUE, EXCLUDE) |
| `10_index_tuning.sql` | Tra đơn theo `user_id + status + start_date` và hàng chờ duyệt bị chậm | Composite index + partial index `WHERE status = 'pending'`, EXPLAIN ANALYZE trước/sau |
| `11_department_usage_view.sql` | Báo cáo theo phòng ban: tổng ngày nghỉ, số người, trung bình mỗi người | CREATE VIEW |
| `12_concurrent_approve.sql` | Hai manager cùng duyệt hai đơn của một người làm vượt số dư → khoá dòng xử lý ra sao | Transaction, `FOR UPDATE`, demo bằng 2 phiên psql |
| `13_working_days.sql` (bonus) | Từ 24/12 đến 02/01 có bao nhiêu ngày làm việc | `generate_series` + loại trừ cuối tuần, ngày lễ |

Theo lựa chọn Prisma + SQL, bộ 13 file là ví dụ học tập và đối chiếu. CRUD, phân trang và quan hệ dùng Prisma Client. SQL 03 tương ứng với khóa dòng và cập nhật trong $transaction. SQL 05 minh họa quan hệ manager trong Prisma. SQL 08, 13 tương ứng với $queryRaw trong repository. SQL 11 tương ứng với view được tạo trong [migration Prisma](../prisma/migrations/0001_baseline/migration.sql). Xem [sổ tay](SO-TAY.md#prisma).

## 7. Đối chiếu với success metric

| Metric | Bằng chứng trong repo |
|---|---|
| ≥10 câu SQL gồm SELECT, INSERT, UPDATE, DELETE, JOIN (INNER/LEFT/RIGHT), index, constraint, view, có giải thích | [13 bài SQL](SO-TAY.md#p6), [migration](../db/migrations/) |
| API/feature có CRUD, validation, xử lý lỗi, phân quyền | CRUD `/leave-types` và `/leave-requests`, `*.schema.ts` (zod), `errors/` + `errorHandler`, `requireRole` + kiểm tra manager trực tiếp |
| ESLint + Prettier, build không lỗi lint | `eslint.config.mjs`, `.prettierrc`, `npm run build` = lint + tsc, CI xanh |
| Tổ chức theo controller / service / repository, không có truy vấn DB trong controller | `src/modules/*`, rule `no-restricted-imports` ([demo](SO-TAY.md#nestjs)) |

Đối chiếu kết quả thực tế tại [SUCCESS-METRICS.md](SUCCESS-METRICS.md). Chưa xác minh CI từ xa.
