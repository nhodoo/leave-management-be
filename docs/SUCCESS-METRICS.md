# Bằng chứng cho 6 mục kỹ thuật

Mỗi hàng có liên kết tương đối đến mã nguồn trong dự án. Khi đưa dự án lên GitHub, có thể lấy liên kết đến từng mục bằng biểu tượng cạnh tiêu đề. Để cố định phiên bản, mở file mã nguồn ở commit đã đánh giá rồi sao chép đường dẫn đến những dòng cần dẫn. Không đưa file .env hoặc token thật vào minh chứng.

| Yêu cầu | Mở trước | Cách kiểm chứng |
|---|---|---|
| 1. Ít nhất 10 truy vấn có giải thích | [13 bài SQL](../sql/) · [giải thích từng bài](SO-TAY.md#p6) | Chạy SQL 06, 07 trong psql, xem SQL 12 trong hai phiên |
| 2. CRUD, validation, lỗi và phân quyền | [CRUD loại phép](../src/modules/leave-types/leave-types.controller.ts) · [nghiệp vụ đơn](../src/modules/leave-requests/leave-requests.service.ts) | Chạy [api.http](../api.http) và `npm run test:api` |
| 3. Lint, format, build và test | [ESLint](../eslint.config.mjs) · [Prettier](../.prettierrc) · [scripts](../package.json) | `npm run check`. CI từ xa chưa được xác minh |
| 4. Phân tầng Controller → Service → Repository | [Controller](../src/modules/leave-requests/leave-requests.controller.ts) · [Service](../src/modules/leave-requests/leave-requests.service.ts) · [Repository](../src/modules/leave-requests/leave-requests.repository.ts) | Theo dõi cùng một hàm create và thử quy tắc cấm import trong [sổ tay](SO-TAY.md#nestjs) |
| 5. DTO, Repository và ORM trong một module | [Ghi chú một trang](DTO-REPOSITORY-ORM.md) · [DTO](../src/modules/leave-types/dto/) · [Repository](../src/modules/leave-types/leave-types.repository.ts) · [Prisma](../prisma/schema.prisma) | POST và PATCH /leave-types bằng HR. Thử body có id hoặc PATCH rỗng để thấy 400 |
| 6. Đóng gói và chạy ứng dụng bằng Docker | [Dockerfile](../Dockerfile) · [Compose](../docker-compose.yml) · [.dockerignore](../.dockerignore) · [README](../README.md#docker) | Build image, chạy api và db, xem logs, exec kiểm tra Prisma rồi gọi /me bằng JWT |

## 1. SQL có thể chạy lại

- [INSERT](../sql/01_create_request.sql), [SELECT và phân trang](../sql/02_my_history.sql), [UPDATE và khóa](../sql/03_approve_request.sql), [DELETE](../sql/04_delete_leave_type.sql).
- [INNER JOIN](../sql/05_pending_for_manager.sql), [LEFT JOIN](../sql/06_no_leave_this_year.sql), [RIGHT JOIN](../sql/07_types_usage.sql) và [HAVING](../sql/08_high_usage.sql).
- [Constraint](../sql/09_constraints_demo.sql), [đo index](../sql/10_index_tuning.sql), [view](../sql/11_department_usage_view.sql), [hai phiên song song](../sql/12_concurrent_approve.sql), [ngày làm việc](../sql/13_working_days.sql).
- [Migration 001](../db/migrations/001_schema.sql) tạo ràng buộc. [002](../db/migrations/002_department_usage.sql) tạo view. [003](../db/migrations/003_indexes.sql) tạo chỉ mục.
- [Schema Prisma](../prisma/schema.prisma) và [baseline đang dùng](../prisma/migrations/0001_baseline/migration.sql) là nguồn triển khai. Các file SQL 01–13 phục vụ học tập và kiểm thử. [Repository đơn](../src/modules/leave-requests/leave-requests.repository.ts) gọi Prisma CRUD, [hàng chờ](../src/modules/approvals/approvals.repository.ts) dùng relation, [khóa dòng](../src/modules/balances/balance-queries.ts) và [báo cáo](../src/modules/reports/reports.repository.ts) dùng $queryRaw. [Cách đối chiếu](SO-TAY.md#prisma).

## 2. Demo API và lỗi

| Thao tác | Kỳ vọng | Bằng chứng |
|---|---|---|
| HR tạo, đọc danh sách, đổi tên rồi xóa loại chưa dùng | 201, 200, 200, 200 | [Service](../src/modules/leave-types/leave-types.service.ts) · [Repository](../src/modules/leave-types/leave-types.repository.ts) |
| Gửi default_days âm | 400 VALIDATION_ERROR | [DTO tạo](../src/modules/leave-types/dto/create-leave-type.dto.ts) · [ZodPipe](../src/common/validation.ts) |
| Thiếu JWT hoặc tài khoản đã khóa | 401 UNAUTHORIZED | [Xác thực](../src/modules/auth/auth.service.ts) |
| Employee gọi báo cáo | 403 FORBIDDEN | [Guard](../src/modules/auth/auth.guard.ts) · [Reports](../src/modules/reports/reports.controller.ts) |
| Manager khác nhóm xem đơn | 404 NOT_FOUND | [detail](../src/modules/leave-requests/leave-requests.service.ts) |
| Gửi hai đơn trùng ngày khi hạn mức còn đủ | 409 LEAVE_OVERLAP | [Mapper](../src/db/pg-error-mapper.ts) · [Filter](../src/common/app-exception.filter.ts) |
| Duyệt hai lần | Chỉ một lần thành công, lần kia 409 | [Transaction](../src/modules/leave-requests/leave-requests.repository.ts) · [Test HTTP](../tests/workflow.test.ts) |

CRUD đầy đủ minh họa ở loại phép. Đơn nghỉ được hủy bằng đổi trạng thái để giữ lịch sử. Không có DELETE đơn trong thiết kế.

## 3. Bằng chứng chạy cục bộ

Đã chạy `npm run check` với Node 24.21.0 và PostgreSQL 16. Prettier, ESLint, TypeScript và 13/13 test đều đạt theo bộ đếm node:test, bao gồm cả test cha. Đây là kết quả local. Phần GitHub và CI từ xa do người dùng tự thực hiện.

- [Khởi động và đóng kết nối](../tests/setup.test.ts)
- [Chạy migration, seed và đối soát](../tests/seed.test.ts)
- [API qua HTTP và dữ liệu biệt lập](../tests/workflow.test.ts)
- [Kiểm tra khóa bằng hai client PostgreSQL](../tests/locking.test.ts)

## 4. Đường đi của một yêu cầu

Mở [controller](../src/modules/leave-requests/leave-requests.controller.ts) tại `@Post()`. Tìm `create` rồi `validate` ở [service](../src/modules/leave-requests/leave-requests.service.ts). Sang [repository](../src/modules/leave-requests/leave-requests.repository.ts) xem `workingDays`, `lockBalance`, `pending`, `create` và `log`. Cuối cùng mở [SQL 01](../sql/01_create_request.sql) để so sánh RETURNING với kết quả Prisma create. Service dùng ID đăng nhập, controller không nhận user_id do người gửi tự chọn.

**Khi trình bày**, hãy chạy lại một trường hợp thành công và một trường hợp thất bại, chỉ ra code quyết định kết quả và nêu giới hạn bạn đã kiểm chứng. Có thể bắt đầu bằng [bộ câu hỏi cuối sổ tay](SO-TAY.md#oral).

## 5. DTO, Repository và ORM

Đọc [luồng POST /leave-types](DTO-REPOSITORY-ORM.md) rồi xem [CreateLeaveTypeDto](../src/modules/leave-types/dto/create-leave-type.dto.ts) và [UpdateLeaveTypeDto](../src/modules/leave-types/dto/update-leave-type.dto.ts). [Test HTTP](../tests/workflow.test.ts) kiểm tra mã có khoảng trắng được chuẩn hóa, field thừa bị từ chối và PATCH chỉ sửa tên vẫn giữ số ngày.

## 6. Docker cho Backend

[Hướng dẫn chạy](../README.md#docker) gồm build, run, logs và exec. Khi demo, mở `docker compose ps` để chỉ ra hai service api và db. Gọi /auth/login rồi /me với token giúp kiểm chứng kết nối tới PostgreSQL. [Sổ tay Phase 11](SO-TAY.md#p11) giải thích từng bước và các lỗi thường gặp.
