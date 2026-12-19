# Leave Management API với NestJS — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng API quản lý nghỉ phép có thể demo theo ba vai trò, kiểm chứng số dư khi có yêu cầu đồng thời và giải thích được SQL thực tế.

**Architecture:** NestJS tổ chức từng nhóm nghiệp vụ thành module. Controller khai báo route bằng decorator và gọi service qua dependency injection, service quyết định nghiệp vụ và quyền, repository chạy SQL tham số hóa. PostgreSQL bảo vệ dữ liệu bằng constraint và khóa dòng. Mỗi giao dịch dùng cùng một client từ đầu đến cuối.

**Tech Stack:** Node.js 20, TypeScript, NestJS (đề xuất dùng Express làm HTTP adapter), PostgreSQL qua Docker Compose, Prisma + SQL, pg cho test, Zod, JWT, ESLint, Prettier. Đề xuất dùng node:test, fetch và node:crypto có sẵn.

**Spec:** Trong `C:/Users/HIEU/Downloads/`, `DESIGN.md` là đặc tả sản phẩm. `CLAUDE.md` và `CLAUDE (1).md` trùng SHA-256, cung cấp quy ước kỹ thuật và cách học. Theo yêu cầu mới của bạn, NestJS thay thế cách dựng ứng dụng Express trực tiếp trong tài liệu gốc. Giữ nguyên hợp đồng HTTP và schema. Các phase, tên file chi tiết và cách kiểm thử dưới đây là đề xuất.

## Global Constraints

- Cập nhật theo yêu cầu mới. Dùng Prisma cho CRUD, SQL tham số hóa cho khóa, lịch và báo cáo. Xem [hướng dẫn Prisma](../../SO-TAY.md#prisma). Controller không import DB hoặc repository. Service kiểm tra quyền kể cả khi đã lọc role bằng guard.
- Mọi route trừ login cần Bearer JWT. Lỗi theo `{"error":{"code":"...","message":"...","details":[]}}`. Chỉ ánh xạ lỗi PostgreSQL ở `src/db/pg-error-mapper.ts`.
- Mỗi module M dưới `src/modules/M/` gồm `M.module.ts`, `M.schema.ts`, `M.controller.ts`, `M.service.ts`, `M.repository.ts`. Mỗi file trong `sql/` có bốn mục comment “Câu hỏi nghiệp vụ / Kỹ thuật / Giải thích / Được dùng ở đâu”.
- Quy trình đề xuất theo CLAUDE cho lúc triển khai: trình bày file và mục tiêu từng phần để người học duyệt, thống nhất trước khi thêm thư viện, mỗi phần một Conventional Commit, không tự push.
- Mỗi ô công việc bên dưới là một phần. Viết ca kiểm thử trước, chạy để thấy lỗi dự kiến, triển khai, chạy lại đến khi đạt rồi cập nhật bài học và commit. Đề xuất `npm test` biên dịch test TypeScript rồi chạy node:test trên DB test riêng. Với SQL dùng `psql -v ON_ERROR_STOP=1 -f <file>` và bắt lỗi dự kiến trong script demo.
- Trước khi đánh dấu xong mỗi phần, cập nhật **một sổ tay duy nhất** tại [docs/SO-TAY.md](../../SO-TAY.md) cho mọi kỹ thuật và khái niệm mới về NestJS, Backend, SQL, Docker và Docker Compose. Ghi lý do dùng, liên kết tới code thật, ví dụ có kết quả, lỗi dễ mắc và câu tự kiểm tra có đáp án. Nếu đã có mục tương ứng, bổ sung vào mục đó. Phân biệt ví dụ minh họa với code đã chạy thử.
- Các mục bài học trong sổ tay gồm mục tiêu, đi qua từng file, luồng chạy, khái niệm, phương án khác và lý do, 2–3 lỗi thường gặp, 3–5 câu tự kiểm tra có đáp án trong `<details>` và lệnh chạy thử với dữ liệu cụ thể.

## Review Focus

1. Hai đơn chạm nhau đúng ngày cuối phải bị chặn kể cả khi khác loại phép (P2, P5).
2. Sửa đơn khi vừa hết số dư phải loại chính đơn đang sửa khỏi tổng pending (P5).
3. Hai thao tác đồng thời không được giữ chỗ, trừ hoặc hoàn phép hai lần (P5, P7).
4. Người ngoài xem chi tiết nhận 404, người cố duyệt trái quyền nhận 403 (P5, P7).
5. Ngày lễ rơi vào cuối tuần chỉ bị loại một lần. Đơn qua năm cần quy tắc phân bổ riêng (P4).

## Các quyết định cần chốt trước khi viết phần liên quan

| Mốc | Khoảng trống trong tài liệu | Đề xuất để review |
|---|---|---|
| P1 | Chọn các gói NestJS, JWT, type definitions và công cụ lint TypeScript | Đề xuất @nestjs/core, @nestjs/common, @nestjs/platform-express, reflect-metadata, rxjs, @nestjs/jwt và @nestjs/testing cho test. Duyệt danh sách trước khi cài. Dùng scrypt của Node cho mật khẩu |
| P2 | Số dư theo năm nhưng đơn có thể qua 31/12 | Tách số ngày làm việc theo năm khi tính pending, trừ và hoàn. Chốt cách lưu phân bổ nếu lịch lễ có thể thay đổi. Chốt múi giờ nghiệp vụ, đề xuất Asia/Ho_Chi_Minh |
| P3 | Role HR có quản lý user, cấp phép năm và xem mọi đơn nhưng bảng API thiếu ba nhóm route. employee+ chưa rõ có gồm HR | Demo bằng seed và xem theo ID trước. Nếu cần đủ quyền HR, bổ sung P8b sau khi duyệt hợp đồng API. Chốt HR có được tự tạo đơn không |
| P4 | PATCH/DELETE loại phép thiếu ID, chưa nói khi thiếu balance hay đổi is_paid sau khi phát sinh đơn | Đề xuất dùng /leave-types/:id, thiếu hạn mức phép có lương coi như 0, bảo vệ lịch sử khi đổi is_paid. Chốt cách xử lý loại chỉ có balance |
| P7 | Demo SQL 12 nói hai manager trong khi mỗi người chỉ có một manager trực tiếp | Dùng hai phiên DB để minh họa khóa, test API với hai request của cùng manager hợp lệ |
| P8 | Chưa định nghĩa mẫu số báo cáo và nơi dùng SQL 08 | Đề xuất tính ngày approved, chia cho toàn bộ nhân viên thuộc phạm vi đã thống nhất. Chốt nơi trả danh sách dùng trên 80% trước khi đổi response |

## Lộ trình

P1 → P2 → P3 → P4 → P5 → P6 → P7 → P8 → P9. P6 là mốc học SQL, bắt đầu tích lũy từ P2. Các truy vấn cần luồng duyệt và báo cáo được nghiệm thu ở P7–P8.

### P1 · Khởi tạo NestJS và thiết lập kiến trúc

- [x] Tạo `package.json`, `tsconfig.json`, `.env.example`, `.gitignore`, `docker-compose.yml`, `src/config/env.ts`, `src/db/database.module.ts`, `src/db/prisma.service.ts`, `src/app.module.ts`, `src/main.ts` và đưa bản thiết kế vào `docs/DESIGN.md`. Bật experimentalDecorators và emitDecoratorMetadata trong tsconfig. Cập nhật [bài Docker](../../SO-TAY.md#docker) theo cấu hình thật, kiểm tra cổng, trạng thái PostgreSQL và khả năng giữ dữ liệu sau khi tạo lại container trên DB thực hành riêng. Dùng NestFactory.create(AppModule) trong main.ts. DatabaseModule export PrismaService dùng chung cho repository và đóng kết nối khi ứng dụng dừng. Dùng Test.createTestingModule với AppModule để kiểm tra khởi tạo và app.close(). Trong `tests/setup.test.ts` kiểm tra thiếu biến bắt buộc thì dừng khởi động và DB hợp lệ trả 1 cho SELECT 1.
- [x] Tạo `eslint.config.mjs`, `.prettierrc`, script build chạy lint rồi tsc. Thử import DB và repository qua đường dẫn tương đối trong controller, ghi lỗi no-restricted-imports vào `docs/SO-TAY.md#nestjs`, bỏ vi phạm mẫu.

**Đạt khi** `docker compose up -d`, `npm run build`, `npm test` thành công trên cấu hình hợp lệ. Có thể khởi động lại app mà không tạo thêm DB.

> Đã kiểm tra trên Node 24.21.0 với PostgreSQL 16. Build, format, 3 test, thử hai import bị cấm, khởi động hai lần và tạo lại container trên volume thử nghiệm đều đạt. Còn thiếu xác minh trên Node 20 do sandbox chặn đọc đường dẫn. Chưa có Git repository.

### P2 · Schema và dữ liệu demo

- [x] Tạo `db/migrations/001_schema.sql` theo mục 3 DESIGN, đủ 7 bảng, PK, FK, CHECK, UNIQUE, RESTRICT, CASCADE và btree_gist. Kiểm tra bằng `sql/09_constraints_demo.sql` trên DB test. Khoảng ngày đóng trùng đầu mút trả 23P01 cho pending/approved cùng user. Rejected, cancelled và user khác không chặn. Thử email trùng, tự quản lý, ngày đảo, thiếu lý do từ chối và số dư âm.
- [x] Tạo `db/seed/001_reference.sql`, `002_users.ts`, `003_requests.sql`, `tests/seed.test.ts`. Seed 6 phòng, khoảng 2.000 user, một HR, vài manager mỗi phòng, ba tài khoản demo đúng DESIGN với mật khẩu băm chỉ dùng dev. Gắn employee demo với manager demo. Nạp ANNUAL 12, SICK 30, UNPAID 0, WEDDING 3 và lịch lễ Việt Nam 2024–2027 đã đối chiếu.
- [x] Dùng generate_series sinh khoảng 100.000 đơn 2024–2026 cách nhau 14 ngày mỗi user, dài 1–3 ngày. Chọn khoảng có ngày làm việc, phân loại theo hạn mức và tạo log, đối soát used từ approved. Dành dữ liệu riêng cho ca kiểm thử có ngày tương lai.

**Đạt khi** chạy lại từ DB test rỗng cho phân bố xấp xỉ 70/10/10/10 theo approved/rejected/cancelled/pending, không có đơn 0 ngày, trùng lịch hoặc số dư sai. Đếm theo user, loại và năm để phát hiện sai lệch bị che bởi tổng toàn hệ thống.

> Phase 02 đã kiểm tra trên Node 24 và PostgreSQL 16. Có 99.051 đơn, 188.197 log, 32.000 số dư. Build, format, 4 test và chạy lại migration/seed đều đạt. Xem [sổ tay](../../SO-TAY.md#phase02).

## Kết quả triển khai P3–P9

Phần này ghi nhận những gì đã áp dụng thay cho các đề xuất ban đầu. Dùng [bảng bằng chứng](../../SUCCESS-METRICS.md) để mở file tương ứng. Lựa chọn về phân quyền, lịch và HR xem [DESIGN](../../DESIGN.md).

### P3 · Xác thực
- [x] AuthModule, JWT, Guard, decorator, ZodPipe, AppError, mapper PostgreSQL và exception filter. Kiểm tra login demo, token hết hạn và tài khoản bị khóa.

### P4 · Loại phép và số dư
- [x] CRUD loại phép, tính số dư, SQL 13 đếm ngày làm việc theo năm trong LeaveRequestsRepository.

### P5 · Đơn của nhân viên
- [x] Tạo, xem, sửa, hủy, lọc và phân trang. Khóa số dư, loại đơn đang sửa khỏi tổng pending, ẩn chi tiết với người ngoài.

### P6 · SQL
- [x] 13 file SQL và [bài học](../../SO-TAY.md#p6), gồm truy vấn dùng trong repository và bài thực hành riêng.

### P7 · Duyệt và hoàn phép
- [x] Manager trực tiếp, bắt buộc lý do từ chối, transaction, log, kiểm thử tranh chấp và rollback.

### P8 · Báo cáo và hiệu năng
- [x] View, index, hai báo cáo và số đo EXPLAIN ANALYZE trong [sổ tay](../../SO-TAY.md#p8).

### P8b · HR
- [x] Xem, tạo, sửa hoặc khóa tài khoản, cấp hạn mức năm, danh sách đơn toàn công ty.

### P9 · Kiểm thử và bàn giao
- [x] README, api.http, sổ tay, bảng success metric. Test HTTP gộp theo luồng tại tests/workflow.test.ts, thử hai client ở tests/locking.test.ts.
- [x] npm run check đạt trên Node 24.21.0 với PostgreSQL 16, gồm 13/13 test theo node:test.
- Git và GitHub thuộc phạm vi người dùng tự thực hiện. Chưa xác minh CI từ xa hoặc Node 20.

### P10 · DTO, Repository và ORM
- [x] Tách DTO tạo và sửa loại phép dựa trên Zod, áp dụng ở controller, service và repository. Kiểm tra HTTP cho trường lạ, PATCH rỗng và chuẩn hóa dữ liệu.
- [x] Viết [ghi chú một trang](../../DTO-REPOSITORY-ORM.md) và cập nhật sổ tay.

### P11 · Docker cho API
- [x] Build image Node 24 nhiều giai đoạn, sinh Prisma Client trong Linux, khởi động API sau khi DB sẵn sàng và migration hoàn tất.
- [x] Kiểm tra build, up, logs, exec, restart, đăng nhập và đọc dữ liệu qua HTTP. Xem [README](../../../README.md#docker) và [sổ tay](../../SO-TAY.md#p11).
