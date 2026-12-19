# Leave Management API

Backend NestJS dùng PostgreSQL 16, Prisma 6.19.3, SQL tham số hóa, Zod và JWT. Nhân viên gửi đơn, quản lý trực tiếp xử lý, HR quản lý người dùng, hạn mức, loại phép và báo cáo.

- [Bảng bằng chứng cho 6 mục kỹ thuật](docs/SUCCESS-METRICS.md)
- [Một trang về DTO → Repository → ORM](docs/DTO-REPOSITORY-ORM.md)
- [Sổ tay và câu hỏi ôn tập từ Phase 01 đến 11](docs/SO-TAY.md)
- [Kịch bản gọi API](api.http) · [Thiết kế](docs/DESIGN.md) · [13 bài SQL](sql/)

## Chạy từ thư mục gốc trong PowerShell

Cách A chỉ cần Docker Desktop đang chạy với Linux containers. Cách B dùng thêm Node.js và npm trên máy để sửa code và chạy test. Chọn một cách để tránh hai API cùng chiếm cổng 3000.

**Nếu đã có .env**, giữ nguyên mật khẩu database và kiểm tra JWT_SECRET đã được đặt. **Nếu dựng trên máy mới**, chạy một lần để tạo .env riêng với hai giá trị ngẫu nhiên.

```powershell
if (!(Test-Path .env)) {
  $config = Get-Content .env.example -Raw
  $config = $config.Replace('replace_with_local_password', [guid]::NewGuid().ToString('N'))
  $config = $config.Replace('JWT_SECRET=', 'JWT_SECRET=' + [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
  Set-Content .env $config -Encoding ascii
}
```

<a id="docker"></a>
### Cách A · Chạy cả NestJS và PostgreSQL bằng Docker

[Dockerfile](Dockerfile) tạo image Node 24 và sinh Prisma Client trong Linux. [Compose](docker-compose.yml) đọc biến từ .env, chờ PostgreSQL healthy rồi khởi động API. Mỗi lần khởi động, API chạy `prisma migrate deploy` trước khi lắng nghe HTTP. Nếu migration lỗi, xem logs trước khi thử lại. Không reset DB đang có dữ liệu.

```powershell
# Build image
docker compose build api

# Run cả hai service ở chế độ nền và chờ healthy
docker compose up -d --wait
docker compose ps

# Logs và exec
docker compose logs --tail 30 api
docker compose exec api node -v
docker compose exec api npm run db:status

# Dữ liệu demo cho DB học tập mới. Bỏ qua nếu đã seed.
docker compose exec api node dist/db/tasks.js
```

Muốn theo dõi log liên tục, chạy `docker compose logs -f api`, nhấn Ctrl+C để thoát xem log. Dùng `docker compose exec api sh` để vào shell, gõ `exit` để ra. Với PostgreSQL theo .env.example, chạy `docker compose exec db psql -U leave_dev -d leave_management`.

**Thử HTTP sau khi seed** bằng PowerShell. Đổi 3000 nếu đã đổi PORT trong .env.

```powershell
$base = 'http://127.0.0.1:3000'
$body = @{email='employee@demo.com'; password='Password123!'} | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -ContentType 'application/json' -Body $body
Invoke-RestMethod -Uri "$base/me" -Headers @{Authorization="Bearer $($login.access_token)"}
```

Kết quả có email employee@demo.com và role employee. Healthcheck gọi GET /me **không gửi token**, vì vậy 401 là kết quả mong đợi của phép thử đó.

```powershell
# Build lại sau khi sửa code, hoặc tạo lại container sau khi đổi .env
docker compose up -d --build --wait
# Khởi động lại API đang có, không build lại
docker compose restart api
# Dừng và gỡ container, giữ volume pgdata
docker compose down
```

| Nơi kết nối | Địa chỉ mặc định |
|---|---|
| Trình duyệt, Postman hoặc api.http trên máy | http://127.0.0.1:3000 |
| API trong Compose → PostgreSQL | db:5432 |
| NestJS hoặc công cụ DB trên máy → PostgreSQL | 127.0.0.1:5433 |

Không thêm `-v` vào lệnh down nếu muốn giữ dữ liệu. Khi cổng 3000 bận, dừng API local hoặc sửa PORT ở .env rồi chạy lại up. DB_PORT chỉ đổi cổng phía máy. Không cần đổi DB_HOST trong .env khi chuyển cách chạy.

### Cách B · Chạy NestJS trên máy và PostgreSQL trong Docker

Dùng Node 24 đã thử trên máy phát triển. Nếu vừa chạy cách A, dừng API container bằng `docker compose stop api`. Lệnh cuối dưới đây chạy HTTP ở foreground.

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
