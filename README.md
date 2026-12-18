# Leave Management API

Backend NestJS dùng PostgreSQL 16, Prisma 6.19.3, SQL tham số hóa, Zod và JWT. Nhân viên gửi đơn, quản lý trực tiếp xử lý, HR quản lý người dùng, hạn mức, loại phép và báo cáo.

- [Bảng bằng chứng cho 4 success metric](docs/SUCCESS-METRICS.md)
- [Sổ tay và câu hỏi ôn tập từ Phase 01 đến 09](docs/SO-TAY.md)
- [Kịch bản gọi API](api.http) · [Thiết kế](docs/DESIGN.md) · [13 bài SQL](sql/)

## Chạy từ thư mục gốc trong PowerShell

Cần Docker Desktop đang chạy và Node.js kèm npm. Dự án đã được thử trên Node 24.21.0. Mốc Node 20 trong thiết kế và .nvmrc chưa được xác minh đầy đủ. Chạy từ thư mục gốc để CLI, seed và test tìm đúng cấu hình và file SQL.

**Nếu đã có .env**, giữ nguyên mật khẩu database và kiểm tra JWT_SECRET đã được đặt. **Nếu dựng trên máy mới**, chạy một lần để tạo .env riêng với hai giá trị ngẫu nhiên.

```powershell
if (!(Test-Path .env)) {
  $config = Get-Content .env.example -Raw
  $config = $config.Replace('replace_with_local_password', [guid]::NewGuid().ToString('N'))
  $config = $config.Replace('JWT_SECRET=', 'JWT_SECRET=' + [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
  Set-Content .env $config -Encoding ascii
}
```

```powershell
npm.cmd ci
npm.cmd run db:generate
docker compose up -d --wait db
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run check
npm.cmd start
```

Trên máy đã cài, có thể chạy lại trực tiếp từ lệnh Docker. Migration và seed kiểm tra lịch sử trước khi ghi. Seed chỉ dành cho database học tập. Bộ test cần quyền tạo schema và extension btree_gist. Không chạy bằng kết nối production.

## Prisma và SQL

- [Schema Prisma](prisma/schema.prisma) ánh xạ các bảng đang có. [Baseline](prisma/migrations/0001_baseline/migration.sql) giữ cả CHECK, EXCLUDE, btree_gist, view và partial index. Thư mục db/migrations lưu các bản SQL cũ để học.
- CLI và ứng dụng đọc các biến DB_* trong .env. [Cấu hình](prisma.config.ts) ghép URL kết nối. Không cần chép thêm mật khẩu vào DATABASE_URL.
- Trên máy này đã hoàn tất baseline. Máy mới với DB trống dùng `npm run db:migrate`. Nếu tiếp nhận bản sao DB cũ chưa có lịch sử Prisma, đối chiếu schema trước khi làm theo [hướng dẫn baseline](docs/SO-TAY.md#prisma). Không dùng reset hoặc db push trên DB có dữ liệu.
- `npm run db:status` xem trạng thái migration. `npm run db:studio` mở Prisma Studio. Studio thao tác trực tiếp với dữ liệu, có thể bỏ qua kiểm tra quyền và log của API. Chỉ dùng trên DB học tập.
- Chạy `npm run db:generate` sau khi cài thư viện hoặc đổi schema. Gói pg chỉ phục vụ các test SQL cần kết nối riêng.

## Demo 5 phút

1. Mở [api.http](api.http) trong VS Code với REST Client, chạy ba login. Mật khẩu demo chung là `Password123!`. Token có hiệu lực một giờ.
2. Xem loại phép và số dư. Chọn hai ngày làm việc liên tiếp trong tương lai, có hạn mức và không giao đơn khác. Dữ liệu mẫu cấp hạn mức từ 2024 đến 2027. Có thể dùng PUT /balances cho năm khác. Bổ sung lịch lễ nếu làm việc ngoài giai đoạn mẫu.
3. Dùng employee tạo, sửa đơn. Dùng manager duyệt, rồi dùng employee hủy trước ngày nghỉ. Chạy lại GET /balances/me sau từng bước. Thay số năm, ngày và ID ở đầu file nếu cần.
4. Dùng HR tạo, sửa, xóa loại phép mới. Thử gọi báo cáo bằng employee để thấy 403. GET / không có route, nhận 404 là bình thường.
5. Dùng `npm.cmd run test:api` để xem các ca nghiệp vụ tự động. `npm.cmd run check` gồm kiểm tra định dạng, lint, biên dịch và tất cả test. Đây là kiểm tra cục bộ. GitHub và CI từ xa do người dùng quản lý.

## Phạm vi

- Cấu hình mặc định dùng API cổng 3000 và PostgreSQL tại 127.0.0.1:5433. Không chia sẻ .env, JWT hoặc dữ liệu cá nhân.
- Lịch làm việc thứ Hai đến thứ Sáu, dùng múi giờ Việt Nam. Giữ lịch lễ ổn định khi có đơn qua năm. Hạn mức dùng ngày nguyên.
- HR có thể thêm/sửa tài khoản và khóa bằng is_active. Chưa hỗ trợ quên mật khẩu, refresh token hay duyệt thay. Đơn của tài khoản chưa có quản lý trực tiếp cần được HR gán quản lý để xét duyệt.
- Hạn mức là giá trị theo năm. Đổi default_days không tự sửa số ngày đã cấp. Báo cáo dùng phòng ban hiện tại của toàn bộ tài khoản, gồm cả người đã bị khóa, và năm đã phát sinh hạn mức hoặc đơn.
- Các API danh sách người dùng và hàng chờ quản lý hiện trả toàn bộ kết quả trong phạm vi quyền. Đây là dự án học tập, cần bổ sung phân trang ở hai nơi đó và rà soát vận hành trước khi dùng thực tế.
