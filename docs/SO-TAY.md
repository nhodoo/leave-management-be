# Sổ tay học NestJS, SQL và Docker qua dự án quản lý nghỉ phép

Sổ tay đi cùng mã nguồn, SQL và test của Phase 01–11. Để chuẩn bị trình bày, bắt đầu ở [bảng bằng chứng](SUCCESS-METRICS.md) và [13 câu hỏi tự kiểm tra](#oral).

## Mục lục

- [Prisma + SQL · Chuyển đổi, ví dụ và câu hỏi review](#prisma)

- [NestJS và luồng request](#nestjs)
- [SQL và cách tính số ngày phép](#sql)
- [Phase 02 · Tạo database và kiểm tra dữ liệu](#phase02)
- [Docker Compose và PostgreSQL](#docker)
- [Tự kiểm tra](#quiz)
- [Lộ trình học theo phase](#roadmap)
- [03 · Đăng nhập và phân quyền](#p3)
- [04 · CRUD và số dư](#p4)
- [05 · Đơn nghỉ, phân trang, đơn qua năm](#p5)
- [06 · 13 câu SQL và cách chạy](#p6)
- [07 · Transaction và khóa](#p7)
- [08 · View, index, HR](#p8)
- [09 · Kiểm thử và xử lý lỗi demo](#p9)
- [10 · DTO, Repository và ORM](#p10)
- [11 · Đóng gói NestJS bằng Docker](#p11)
- [Câu hỏi khi review](#oral)

<a id="prisma"></a>
## Prisma + SQL · Hướng dẫn đọc phiên bản hiện tại

**PostgreSQL 16 lưu dữ liệu. Prisma Client là thư viện TypeScript mà repository gọi để đọc và ghi PostgreSQL.** Docker tiếp tục chạy database. NestJS quản lý vòng đời PrismaService. Bộ sql/01–13 là bài học và dữ liệu đối chiếu cho test. API hiện không tải các file này lúc khởi động.

### 1. Đọc code theo một luồng thật

| Mở file | Tìm dòng nào | Ý nghĩa |
|---|---|---|
| [prisma.config.ts](../prisma.config.ts) và [database-url.ts](../src/config/database-url.ts) | databaseUrl | Ghép các biến DB_* thành URL cho CLI và ứng dụng. Không đưa mật khẩu vào code hay log |
| [schema.prisma](../prisma/schema.prisma) | model LeaveType và @@map | Model TypeScript có tên LeaveType, bảng thật vẫn tên leave_types. Giữ trường snake_case để JSON cũ tiếp tục hoạt động |
| [DatabaseModule](../src/db/database.module.ts) | providers, exports | Khai báo ENV, schema và một PrismaService dùng chung trong ứng dụng |
| [PrismaService](../src/db/prisma.service.ts) | extends PrismaClient | Kế thừa các hàm truy vấn, gọi $connect lúc Nest khởi tạo và $disconnect khi dừng |
| [Controller loại phép](../src/modules/leave-types/leave-types.controller.ts) | @Post | Nhận body qua Zod và kiểm tra quyền HR bằng Guard |
| [Service](../src/modules/leave-types/leave-types.service.ts) | update | Quyết định có được đổi is_paid hay không, gọi repository trong cùng giao dịch |
| [Repository](../src/modules/leave-types/leave-types.repository.ts) | create, update, remove | Dùng Prisma để thực hiện thao tác. Kiểm tra khóa bằng FOR UPDATE trước khi sửa |

Ví dụ tạo loại STUDY. Hai đoạn sau minh họa cùng ý định. Trong ứng dụng, repository nhận data từ service.

```ts
const saved = await this.prisma.leaveType.create({
  data: {code: 'STUDY', name: 'Nghỉ học', default_days: 2, is_paid: true},
});
```

```sql
INSERT INTO leave_types (code, name, default_days, is_paid)
VALUES ('STUDY', 'Nghỉ học', 2, true)
RETURNING *;
```

Prisma trả object đã lưu. Ta đọc saved.id trực tiếp. Khi dùng pg, dữ liệu thường nằm trong result.rows[0]. SQL minh họa không nhất thiết giống từng ký tự với SQL do Prisma sinh. Gửi STUDY lần hai thì PostgreSQL chặn UNIQUE, Prisma chuyển thành P2002 và API trả 409.

### 2. Từ vựng ORM cần nhớ

| Prisma | Ví dụ trong dự án | Khi bị hỏi |
|---|---|---|
| model | User | Mô tả bảng và các quan hệ cho client |
| @id, @unique | User.id, User.email | Khóa chính và cột có giá trị duy nhất |
| @@id | LeaveBalance | Khóa ghép user_id, leave_type_id và year. Mỗi bộ ba chỉ có một hạn mức |
| @relation | User.manager, User.reports | Quan hệ tự tham chiếu. manager_id là khóa ngoại thật, manager là trường điều hướng |
| findUnique | Đọc người dùng theo email hoặc id | Trả null khi không có dòng phù hợp |
| findMany | Danh sách đơn | Trả mảng, có thể rỗng |
| select | [AuthRepository](../src/modules/auth/auth.repository.ts) | Chỉ lấy trường cần thiết. GET /me không lấy password_hash |
| include | [ApprovalsRepository](../src/modules/approvals/approvals.repository.ts) | Lấy tên chủ đơn, phòng và loại phép qua relation. Prisma có thể dùng nhiều câu SQL để ghép dữ liệu |
| where, orderBy | [history](../src/modules/leave-requests/leave-requests.repository.ts) | Lọc trước khi trả kết quả. Sắp xếp theo ngày rồi ID |
| skip, take | Trang 2, limit 10 | Bỏ 10 dòng và lấy tối đa 10 dòng tiếp theo |
| createMany | [seedUsers](../db/seed/002_users.ts) | Ghi nhiều user một lần. Không lặp 2.000 request HTTP |

**Trường ngày.** Prisma trả Date cho cột DATE. [requestDates](../src/db/date.ts) dùng UTC và trả lại YYYY-MM-DD. Ví dụ start_date phải là 2027-03-08, không thêm phần giờ. Riêng created_at là thời điểm thực nên giữ kiểu timestamp. Test HTTP kiểm tra cả ngày trên đơn vừa tạo và ngày trong hàng chờ manager.

### 3. Vì sao vẫn có SQL thuần?

- [balance-queries.ts](../src/modules/balances/balance-queries.ts) khóa dòng bằng FOR SHARE hoặc FOR UPDATE. Việc tính pending theo năm sử dụng view và loại ID đang sửa.
- [workingDays](../src/modules/leave-requests/leave-requests.repository.ts) dùng generate_series và holidays. Một câu SQL trả về số ngày từng năm. Ví dụ hai ngày năm 2027 và một ngày năm 2028 yêu cầu kiểm tra hai dòng balance.
- [ReportsRepository](../src/modules/reports/reports.repository.ts) đọc view và chạy GROUP BY, HAVING. [BalancesRepository](../src/modules/balances/balances.repository.ts) dùng LEFT JOIN để giữ cả loại chưa được cấp.
- [db/tasks.ts](../db/tasks.ts) chạy theo batch hai file SQL nội bộ cố định để tạo danh mục, lịch, gần 100.000 đơn và log. Prisma.raw chỉ nhận các đoạn đã viết trong repo, tách bằng comment next statement. Không truyền input HTTP vào Prisma.raw. Dữ liệu người dùng dùng Prisma create/createMany.
- SQL trong API dùng tagged template. Ví dụ ``tx.$queryRaw`SELECT id FROM leave_requests WHERE id=${id} FOR UPDATE` `` truyền id như giá trị riêng. Chỉ khai báo kiểu generic cho $queryRaw chưa đảm bảo dữ liệu runtime đúng. Cần đối chiếu cột thực trả về và test.

### 4. Transaction là phần quan trọng nhất khi demo

Mở [service đơn](../src/modules/leave-requests/leave-requests.service.ts) tại change, sau đó mở [repository](../src/modules/leave-requests/leave-requests.repository.ts) tại run. Callback nhận một Prisma.TransactionClient, được gọi là db trong service và tx trong repository. Đây là cùng một đối tượng.

```text
$transaction bắt đầu
  find khóa đơn, sau đó đọc status và manager_id
  service kiểm tra chủ đơn hoặc quản lý trực tiếp
  adjust tính lại số ngày theo năm cho phép có lương
  charge khóa balance, kiểm tra giới hạn, dùng Prisma update
  decide cập nhật trạng thái
  log ghi lịch sử
callback trả kết quả → COMMIT
callback ném lỗi → ROLLBACK
```

Khi đã ở trong callback, mọi thao tác liên quan phải dùng tx. Gọi this.prisma để ghi log riêng có thể khiến log dùng kết nối khác và mất tính nguyên tử. Việc nâng cấp ORM không tự giải quyết race condition. Khóa đơn bảo vệ cùng một đơn, khóa số dư bảo vệ hai đơn tranh cùng hạn mức. SQL 03 là bài tập minh họa tương đương, code hiện tại tách bước khóa và bước update.

**Cách chứng minh.** Chạy `npm run test:api`. Đọc [workflow.test.ts](../tests/workflow.test.ts) ở phần hai đơn chỉ còn một ngày và phần ép lỗi log. Khi một ràng buộc thử nghiệm từ chối ghi log, API không được để lại used đã tăng hoặc trạng thái approved.

### 5. Chuyển DB có sẵn sang Prisma mà giữ dữ liệu

| Thao tác | Hướng thay đổi | Thời điểm dùng |
|---|---|---|
| prisma db pull | DB → schema.prisma | Đọc bảng sẵn có. Xem lại thay đổi trước khi giữ kết quả vì có thể ảnh hưởng tên model đã chỉnh |
| npm run db:generate | schema.prisma → Prisma Client | Sau khi đổi schema hoặc cài lại dependencies |
| npm run db:status | Đọc lịch sử migration | Kiểm tra máy đã đồng bộ chưa |
| npm run db:migrate | File migration → DB | Chạy prisma migrate deploy để áp dụng migration chưa chạy |
| npm run db:seed | Seed → dữ liệu mẫu | DB demo mới. Marker seed:demo-v1 ngăn nạp trùng |
| npm run db:studio | Mở giao diện Prisma Studio | Quan sát bảng. Sửa trực tiếp có thể bỏ qua quyền và audit log của API |

**Baseline** là điểm xuất phát cho Prisma Migrate. [0001_baseline](../prisma/migrations/0001_baseline/migration.sql) gồm cả bảng kỹ thuật cũ, btree_gist, CHECK, EXCLUDE, partial index và hai view. Nếu chỉ đọc model trong schema.prisma sẽ không thấy đầy đủ các đối tượng đó. Ba file db/migrations/001–003 được giữ để xem lịch sử. Mọi migration mới thuộc prisma/migrations.

Trên máy hiện tại đã thực hiện xong bước baseline. Trước khi ghi nhận, đã dựng DB thử từ 0001_baseline, kiểm tra trùng khớp 59 cột, 29 ràng buộc, 2 view và 15 index, rồi chạy deploy lần hai để xác nhận không lặp. Chỉ khi tiếp nhận DB **cũ có cấu trúc khớp và chưa có lịch sử Prisma** mới dùng `npx prisma migrate resolve --applied 0001_baseline` một lần. Lệnh này ghi lịch sử chứ không dựng bảng. DB mới trống chạy db:migrate. Không đánh dấu đã áp dụng trên DB trống. Không dùng migrate reset để thử trong DB có dữ liệu cần giữ.

### 6. Câu hỏi khi review Prisma

<details>
<summary>Chuyển ORM có phải chuyển database không?</summary>

Không. PostgreSQL 16 và Docker volume được giữ nguyên. ORM thay cách repository giao tiếp với các bảng. Người dùng API tiếp tục gửi cùng payload và URL. So sánh trước và sau chuyển đổi cho 99.051 đơn, 188.197 log và tổng used_days là 80.297.

</details>

<details>
<summary>Vì sao dùng Prisma mà vẫn giữ pg và 13 file SQL?</summary>

Prisma giúp viết CRUD và quan hệ có kiểu rõ ràng. pg cho phép test mở hai phiên độc lập và quan sát khóa. SQL 01–13 giúp giải thích cơ chế bên dưới, thực hành và đối chiếu. SQL thực thi trong API nâng cao nằm trong các repository và balance-queries.ts.

</details>

<details>
<summary>Vì sao cần ánh xạ lỗi lại sau khi chuyển ORM?</summary>

Prisma thường trả P2002 khi trùng dữ liệu, P2003 khi lỗi FK và P2025 khi không có bản ghi để sửa hoặc xóa. Connector Prisma 6 hiện đưa lỗi EXCLUDE của PostgreSQL vào nội dung lỗi chưa phân loại. [Mapper](../src/db/pg-error-mapper.ts) đọc SQLSTATE 23P01 để trả 409 LEAVE_OVERLAP. Khi nâng phiên bản cần chạy lại ca trùng lịch vì cách biểu diễn lỗi có thể thay đổi.

</details>

<details>
<summary>Prisma có làm truy vấn nhanh hơn không?</summary>

Không thể kết luận chỉ từ việc đổi ORM. Cần đo SQL thực thi, số truy vấn và dữ liệu trả về trên cùng môi trường. Số đo của SQL 10 là cho câu SQL minh họa, không phải benchmark Prisma. Chỉ lấy trường cần bằng select và giới hạn số bản ghi là hai việc có thể kiểm chứng ngay.

</details>

<a id="nestjs"></a>
## NestJS và luồng request

### Cách đọc đường dẫn import

Alias là tên ngắn cho một đường dẫn. Trong [tsconfig.json](../tsconfig.json), `@/` trỏ đến `src/` và `@db-scripts/` trỏ đến thư mục `db/` ở gốc dự án. Ví dụ từ [controller loại phép](../src/modules/leave-types/leave-types.controller.ts) và [test seed](../tests/seed.test.ts) như sau.

```ts
import { ZodPipe, idPipe } from '@/common/validation';
import { LeaveTypesService } from './leave-types.service';
// Trong test seed
import { seed } from '@db-scripts/tasks';
```

Giữ `./` cho file cùng thư mục hoặc thư mục con. Dùng alias khi cần đi lên thư mục cha. Phân biệt `@/db/` (kết nối DB của NestJS) với `@db-scripts/` (script nạp dữ liệu).

**Tại sao cần tsc-alias?** TypeScript dùng paths để tìm file khi kiểm tra kiểu nhưng vẫn có thể giữ nguyên tên alias trong JavaScript. Lệnh `npm run compile` chạy tsc rồi tsc-alias để Node.js tìm được module trong dist. Vì vậy mở dist có thể thấy đường dẫn tương đối, còn mã TypeScript dùng alias. Dùng `npm run build` để chạy cả ESLint và biên dịch. Controller vẫn bị cấm import repository hoặc DB qua alias.

### Phase 01 · Chạy dự án trên máy bạn

Mục tiêu là khởi động NestJS, kiểm tra cấu hình và kết nối PostgreSQL trước khi tạo bảng. Mở Docker Desktop và PowerShell tại thư mục dự án. Cần Node và npm trên PATH. Nếu terminal chưa nhận Node, trên máy này có thể chọn bản đã cài cho riêng phiên PowerShell bằng lệnh sau.

```powershell
$env:Path="$env:LOCALAPPDATA\Author Software\nvm\installs\v24.21.0;$env:Path"
node -v
npm.cmd -v
```

Máy hiện tại đã có .env riêng và thư viện đã cài. Khi dựng từ đầu, chạy `npm.cmd ci`, cấu hình DB_PASSWORD và JWT_SECRET theo [README](../README.md) rồi chạy `npm.cmd run db:generate` trước khi build.

```powershell
docker compose up -d --wait db
npm.cmd run build
npm.cmd run format:check
npm.cmd test
npm.cmd start
```

Kỳ vọng DB healthy, build qua lint và TypeScript, các test đều đạt. Mở http://localhost:3000/ sẽ nhận 404 vì chưa khai báo route. Dừng bằng Ctrl+C. PrismaService mở kết nối lúc khởi động. Test kết nối thực hiện truy vấn thật.

| File | Vai trò |
|---|---|
| [main.ts](../src/main.ts) | NestFactory tạo ứng dụng, bật shutdown hooks và mở cổng PORT. |
| [app.module.ts](../src/app.module.ts) | Module gốc nhập DatabaseModule. |
| [env.ts](../src/config/env.ts) | Zod kiểm tra 6 biến ban đầu và JWT_SECRET bổ sung ở Phase 03. Khi lỗi chỉ báo tên biến. |
| [database.module.ts](../src/db/database.module.ts) | Đăng ký ENV, DB_SCHEMA và PrismaService. |
| [prisma.service.ts](../src/db/prisma.service.ts) | Nhận cấu hình, mở và đóng kết nối theo vòng đời NestJS. |
| [setup.test.ts](../tests/setup.test.ts) | Kiểm tra thiếu mật khẩu, cổng sai, SELECT 1 và đóng pool. |

**Thử quy tắc kiến trúc** trong PowerShell. Lệnh truyền code mẫu qua stdin, không ghi controller vào dự án.

```powershell
"import './db/prisma.service'; import './user.repository';" | node node_modules/eslint/bin/eslint.js --stdin --stdin-filename src/demo.controller.ts
```

[ESLint](../eslint.config.mjs) báo hai lỗi no-restricted-imports. Controller gọi service để giữ quyết định nghiệp vụ tại một nơi. Repository sẽ chịu trách nhiệm truy vấn khi triển khai các module tiếp theo.

### Ví dụ luồng request ở Phase 04

Giả sử bạn đăng nhập với ID 42 và gọi `GET /balances/me?year=2026`. Làm sao backend biết phải lấy số dư của ai, trong năm nào?

| Thành phần | Nhiệm vụ trong ví dụ |
|---|---|
| Guard | Kiểm tra JWT và quyền truy cập. Nếu token hết hạn, dừng request và trả 401. |
| Pipe | Kiểm tra chuỗi `"2026"` từ query và chuyển thành số. Nếu nhập `year=abc`, trả 400. |
| Controller | Nhận ID 42 từ thông tin đăng nhập đã xác thực và năm từ query, rồi gọi service. |
| Service | Áp dụng quy tắc xem số dư cá nhân và tính số ngày còn có thể đăng ký. |
| Repository | Dùng Prisma gửi SQL và tham số đến PostgreSQL để lấy hạn mức, số ngày đã dùng và số ngày đang chờ. |
| Exception Filter | Khi có lỗi, chuyển lỗi thành phản hồi HTTP theo định dạng chung của dự án. |

**Điểm cần nhớ** — Với endpoint `/me`, nếu người dùng tự thêm `?user_id=99`, hệ thống vẫn phải bảo vệ dữ liệu của người 99. ID dùng để truy vấn đến từ danh tính đã xác thực.

### Module, provider và Dependency Injection

Module khai báo những thành phần NestJS cần lắp ghép. Provider là thành phần NestJS có thể tạo và cung cấp cho nơi khác, chẳng hạn một repository. Dependency Injection là cách nhận đối tượng cần dùng từ bên ngoài.

```ts
@Injectable()
export class BalancesService {
  constructor(private readonly repository: BalancesRepository) {}
}
```

Khi tạo `BalancesService`, NestJS tìm provider `BalancesRepository` trong phạm vi module rồi truyền vào constructor. Khi test, ta có thể thay repository bằng bản giả trả về số liệu cố định để kiểm tra công thức mà chưa cần kết nối PostgreSQL.

**Lỗi dễ gặp** — Chỉ viết `@Injectable()` rồi quên đăng ký provider. Nếu provider thuộc module khác, module đó cần export provider và module sử dụng cần import module cung cấp nó.

### Phase 01 · Vì sao phải kiểm tra môi trường bằng Zod?

Khi đọc `process.env.DB_PORT`, Node nhận chuỗi như `"5433"` hoặc nhận `undefined` nếu biến bị thiếu. Khai báo TypeScript không thể kiểm tra giá trị mà người chạy app nhập sau khi biên dịch. Zod đọc giá trị thật lúc khởi động.

```ts
const port = z.coerce.number().int().min(1).max(65535);
port.safeParse('5433'); // success = true, data = 5433
port.safeParse('abc');  // success = false
port.safeParse('0');    // success = false
```

`coerce` chuyển chuỗi thành số trước khi kiểm tra. `parse` ném lỗi khi đầu vào sai, còn `safeParse` trả kết quả để mình chọn cách báo lỗi. Hãy báo tên biến bị thiếu và tránh in mật khẩu. Dừng sớm khi cấu hình sai được gọi là **fail fast**.

### Phase 01 · Pool và vòng đời kết nối

Để chạy `SELECT 1`, ứng dụng mượn một kết nối từ pool. Với một câu đơn lẻ, `pool.query()` tự trả kết nối khi hoàn tất. Mỗi request tạo một pool riêng sẽ khiến số kết nối tăng nhanh. Đây là cơ chế khi dùng pg trực tiếp trong test. Ứng dụng dùng chung PrismaService để Prisma quản lý pool.

Khi cần chạy nhiều câu trong cùng transaction, dùng `pool.connect()` để giữ một client, rồi gọi `client.release()` trong `finally`. Gọi `pool.end()` khi ứng dụng dừng. Nếu gọi sau từng request, request tiếp theo sẽ gặp pool đã đóng.

### Tự kiểm tra NestJS

1. Tại sao giá trị `"5433"` trong môi trường chưa phải là số?
2. Vì sao transaction cần giữ một client?
3. Sau khi kết thúc một transaction, nên dùng `release()` hay `end()`?

<details>
<summary>Xem đáp án NestJS</summary>

1. Node đọc biến môi trường dưới dạng chuỗi. Zod chuyển và kiểm tra trước khi dùng.
2. PostgreSQL gắn transaction với một phiên kết nối. Hai lần gọi pool.query có thể dùng hai phiên khác nhau.
3. Dùng client.release() sau khi commit hoặc rollback để trả client về pool. pool.end() đóng pool khi ứng dụng dừng.

</details>

<a id="phase02"></a>
## Phase 02 · Tạo database và kiểm tra dữ liệu

**Mục tiêu** — Dựng lại cùng một cấu trúc PostgreSQL và bộ dữ liệu demo trên máy mới. Chạy các lệnh dưới đây từ thư mục chứa package.json sau khi cấu hình .env ở Phase 01.

```powershell
docker compose up -d --wait db
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd test
docker compose exec db psql -U leave_dev -d leave_management
```

Trong psql, gõ `\dt` để xem các bảng, `\d leave_requests` để xem constraint, `\q` để thoát. Nếu đổi DB_USER hoặc DB_NAME trong .env, thay cả hai giá trị tương ứng trong lệnh psql. Từ Windows, Node dùng cổng 5433. Lệnh exec chạy psql ngay trong container.

### Đọc mã theo thứ tự chạy

1. [db/tasks.ts](../db/tasks.ts) dùng lại parseEnv và mở Prisma $transaction để seed. Lệnh CLI không cần khởi động HTTP server NestJS. BEGIN mở giao dịch, COMMIT xác nhận thay đổi và ROLLBACK hoàn tác khi lỗi. Khóa advisory theo giao dịch khiến hai lệnh quản lý DB của dự án chờ nhau.
2. [001_schema.sql](../db/migrations/001_schema.sql) là **migration** tạo 7 bảng nghiệp vụ. Đây là file gốc để học. Migrations đang dùng nằm trong prisma/migrations. Bảng _prisma_migrations lưu lịch sử, schema_migrations cũ giữ dấu seed.
3. [001_reference.sql](../db/seed/001_reference.sql) bắt đầu **seed**, tức nạp dữ liệu mẫu. Lệnh seed dừng nếu gặp danh mục có sẵn mà thiếu dấu đã nạp. Khi có dấu seed:demo-v1, lệnh bỏ qua để giữ dữ liệu đã chỉnh. Không dùng seed để khôi phục các dòng đã xóa.
4. [002_users.ts](../db/seed/002_users.ts) tạo 1 HR, 18 manager và 1.981 employee. Ba tài khoản trong DESIGN dùng scrypt với salt ngẫu nhiên riêng. Salt giúp cùng mật khẩu tạo ra các chuỗi băm khác nhau. Tài khoản giả bổ sung có dấu `!` thay cho mật khẩu dùng được. Phase 03 cần từ chối định dạng này. Không dùng dữ liệu demo cho production.
5. [003_requests.sql](../db/seed/003_requests.sql) tạo 51 hoặc 49 đơn mỗi nhân viên. `generate_series` sinh dãy số i, cộng 14 × i vào ngày đầu. `row_number()` đánh số lại theo từng nhân viên và năm để phân loại phép trong hạn mức. Đơn mẫu nằm trọn trong một năm. Chưa quyết định cách chia đơn qua 31/12 cho API. Dữ liệu có cả đơn pending trong quá khứ để luyện truy vấn và hạn mức năm 2027 để thử tạo đơn mới.
6. [seed.test.ts](../tests/seed.test.ts) tạo schema riêng, chạy migration, gọi seed hai lần rồi dọn schema. `lag(start_date)` lấy ngày bắt đầu đơn trước của cùng người để kiểm tra khoảng cách. [SQL 09](../sql/09_constraints_demo.sql) chủ động tạo dữ liệu sai và chỉ chấp nhận mã lỗi dự kiến.

### Đọc các ràng buộc bằng một ví dụ

Trong leave_balances, khóa chính ghép (user_id, leave_type_id, year) cho phép một người có nhiều loại phép qua nhiều năm nhưng chỉ một hạn mức cho mỗi bộ ba. 2.000 người × 4 loại × 4 năm = 32.000 dòng. CHECK ngăn used_days âm hoặc vượt entitled_days. UNPAID có hạn mức và số đã trừ đều bằng 0.

Khóa ngoại manager_id trỏ lại users. CHECK chặn người tự quản lý. Khóa ngoại từ đơn đến loại phép dùng RESTRICT để bảo vệ lịch sử. Từ log đến đơn dùng CASCADE, nên xóa vật lý một đơn sẽ xóa log đi kèm. Hủy đơn trong API phải đổi trạng thái để giữ log.

Giả sử cùng người có đơn 04–05/01 và 05–06/01. Hai khoảng giao nhau ngày 05 vì `'[]'` tính cả hai đầu. Extension btree_gist cho phép GiST so sánh user_id bằng dấu bằng cùng lúc với kiểm tra giao khoảng bằng `&&`. Khi cả hai đơn đều thuộc nhóm pending/approved, PostgreSQL trả 23P01. UNIQUE trên ngày bắt đầu sẽ bỏ sót ví dụ này. Chỉ kiểm tra trước bằng SELECT cũng có thể bỏ sót khi hai request chạy đồng thời.

### Thử truy vấn trong psql

```sql
SELECT status, count(*) AS so_don
FROM leave_requests GROUP BY status ORDER BY status;

SELECT u.email, m.email AS quan_ly
FROM users u JOIN users m ON m.id = u.manager_id
WHERE u.email = 'employee@demo.com';

SELECT t.code, b.entitled_days, b.used_days
FROM leave_balances b JOIN users u ON u.id = b.user_id
JOIN leave_types t ON t.id = b.leave_type_id
WHERE u.email = 'employee@demo.com' AND b.year = 2027;
```

Kỳ vọng 4 trạng thái, manager@demo.com là quản lý trực tiếp và cả 4 loại phép năm 2027 đều chưa dùng. Đừng cộng số ngày từ log vì một đơn đã duyệt có cả dòng tạo và dòng duyệt. Khi so sánh ngày, dùng DATE cho lịch nghỉ, TIMESTAMPTZ cho thời điểm thao tác. Seed dùng múi giờ Asia/Ho_Chi_Minh.

**Lịch demo** áp dụng tuần thứ Hai đến thứ Sáu. Do thiết kế luôn bỏ cuối tuần, lịch không áp dụng hoán đổi thứ Bảy làm bù. Tham khảo lịch công bố cho [2024](https://baochinhphu.vn/thu-tuong-chot-phuong-an-nghi-tet-am-lich-7-ngay-nghi-le-quoc-khanh-4-ngay-102231103172155357.htm), [2025](https://baochinhphu.vn/tet-nguyen-dan-at-ty-2025-thu-tuong-dong-y-nghi-9-ngay-lien-tuc-102241126202134613.htm), [2026](https://xaydungchinhsach.chinhphu.vn/lich-nghi-tet-am-lich-nghi-le-quoc-khanh-2026-cua-can-bo-cong-chuc-vien-chuc-nguoi-lao-dong-thanh-pho-ha-noi-119251024164121427.htm), [2027](https://xaydungchinhsach.chinhphu.vn/lich-nghi-tet-nghi-le-2027-119261115134738791.htm) và [ngày 27/7](https://xaydungchinhsach.chinhphu.vn/ngay-27-7-hang-nam-la-ngay-to-quoc-tri-an-va-ngay-thuong-binh-liet-si-ngay-nghi-le-toan-quoc-nguoi-lao-dong-duoc-huong-nguyen-luong-119261128180718327.htm). Cần đối chiếu lịch nội bộ trước khi dùng cho phép thực tế.

### Tự kiểm tra Phase 02

1. Vì sao không dùng mỗi user_id làm khóa chính của leave_balances?
2. Một đơn rejected trùng ngày với đơn mới có bị chặn không?
3. Vì sao cần cùng một client từ BEGIN đến COMMIT?
4. Nếu seed đã chạy, chạy lại lệnh có sinh thêm 2.000 người không?

<details>
<summary>Xem đáp án Phase 02</summary>

1. Một người có nhiều loại phép và nhiều năm.
2. Không. Điều kiện EXCLUDE chỉ xét pending và approved.
3. Giao dịch gắn với phiên PostgreSQL mà client đang giữ.
4. Không. Dấu seed được ghi trong cùng giao dịch với dữ liệu và lệnh sau sẽ bỏ qua.

</details>

<a id="sql"></a>
## SQL và cách tính số ngày phép

Nhân viên 42 được cấp 12 ngày phép năm, đã dùng 4 ngày và có hai đơn đang chờ duyệt, một đơn 1 ngày và một đơn 2 ngày. Một đơn 5 ngày đã bị từ chối.

Bạn có thể chạy câu sau trong PostgreSQL mà không cần tạo bảng.

```sql
WITH requests(user_id, status, days) AS (
  VALUES (42, 'pending', 1),
         (42, 'pending', 2),
         (42, 'rejected', 5),
         (99, 'pending', 3)
)
SELECT COALESCE(SUM(days), 0) AS pending_days
FROM requests
WHERE user_id = 42 AND status = 'pending';
```

**Kết quả dự kiến** là 3. Service tính `remaining = 12 - 4 - 3 = 5`. Nếu duyệt đơn 2 ngày, số đã dùng tăng lên 6 và số chờ giảm còn 1. Số còn lại vẫn là 5 vì đơn đó đã giữ chỗ từ lúc tạo.

- `WITH` đặt tên cho tập dữ liệu dùng trong câu lệnh này. `VALUES` tạo các dòng mẫu.
- `WHERE` giữ đúng người và trạng thái trước khi cộng. Dữ liệu ví dụ giả định cùng loại phép và cùng năm. Truy vấn thật còn phải xét hai điều kiện này.
- `SUM(days)` cộng số ngày. `COUNT(*)` chỉ đếm số đơn, ở đây là 2.
- `COALESCE` lấy giá trị đầu tiên khác NULL. Thử đổi 42 trong WHERE thành 77. Khi không có dòng phù hợp, SUM trả NULL và COALESCE đổi thành 0.

### Truy vấn có tham số với pg để đối chiếu với Prisma

```ts
const result = await pool.query(
  'SELECT entitled_days, used_days FROM leave_balances WHERE user_id = $1 AND leave_type_id = $2 AND year = $3',
  [42, 1, 2026],
);
```

`$1`, `$2`, `$3` lần lượt nhận 42, 1, 2026. Truyền riêng câu SQL và dữ liệu giúp tránh ghép trực tiếp đầu vào vào câu lệnh. Nếu đảo hai tham số đầu, SQL vẫn có thể chạy nhưng trả sai dữ liệu. Câu này chỉ đọc hạn mức và số đã dùng. Số đang chờ phải lấy từ các đơn.

<a id="docker"></a>
## Docker Compose và PostgreSQL

### Bài 1 · Từ máy Windows đến PostgreSQL

Trong ví dụ này, bạn chạy NestJS trên Windows và chạy PostgreSQL trong Docker. Mục tiêu là kết nối đúng địa chỉ, chạy một câu SQL và kiểm tra dữ liệu còn hay mất khi tạo lại container.

| Khái niệm | Cách hiểu qua dự án |
|---|---|
| Image | Gói có sẵn phần mềm để tạo container. Ví dụ `postgres:16` dùng PostgreSQL phiên bản chính 16. |
| Container | Một môi trường được tạo từ image. Bạn có thể khởi động, dừng hoặc tạo lại nó. |
| Docker Compose | Công cụ đọc file YAML mô tả các dịch vụ, cổng, mạng và nơi lưu dữ liệu của dự án. |
| Service | Tên một dịch vụ trong Compose. Ở đây `db` là tên dùng trong lệnh và trên mạng nội bộ của Compose. |
| Volume | Vùng lưu trữ do Docker quản lý. Gắn volume vào thư mục dữ liệu giúp PostgreSQL đọc lại dữ liệu khi thay container. |
| Dockerfile | File hướng dẫn Docker xây dựng image. Bài này dùng image PostgreSQL có sẵn nên chưa cần viết Dockerfile. |

### Đọc cấu hình Compose

Đây là mẫu độc lập dùng database leave_demo. Cấu hình thật ở [docker-compose.yml](../docker-compose.yml) dùng leave_management và lấy DB_PASSWORD từ .env. Để thực hành riêng, lưu mẫu vào một thư mục trống và mở PowerShell tại đó. Dùng mật khẩu riêng cho bài tập, không đưa mật khẩu thật vào Git.

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_USER: leave_dev
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD}
      POSTGRES_DB: leave_demo
    ports:
      - "127.0.0.1:5433:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

**Vì sao có hai số cổng?** PostgreSQL lắng nghe ở cổng 5432 bên trong container. Docker chuyển kết nối từ cổng 5433 trên máy bạn vào cổng đó. Ví dụ chọn 5433 để bạn dễ phân biệt hai phía.

| Nơi chạy ứng dụng | DB_HOST | DB_PORT |
|---|---|---|
| NestJS chạy trực tiếp trên Windows | `127.0.0.1` | `5433` |
| NestJS chạy trong container cùng mạng Compose với db | `db` | `5432` |

Trong container NestJS, `localhost` trỏ về chính container NestJS. Khi gặp lỗi kết nối, hãy xác định ứng dụng đang chạy ở đâu trước khi sửa cổng.

### Thực hành · Tạo lại container và kiểm tra dữ liệu

**1.** Mở Docker Desktop, sau đó chạy các lệnh sau trong cùng cửa sổ PowerShell. Mật khẩu mẫu chỉ dành cho bài tập cục bộ.

```powershell
$env:POSTGRES_PASSWORD = 'demo-local-only'
docker compose config --quiet
docker compose up -d db
docker compose ps
docker compose exec db pg_isready -U leave_dev -d leave_demo
```

`config --quiet` kiểm tra cấu hình. `up -d` khởi động dịch vụ ở chế độ nền. Đợi đến khi `pg_isready` báo `accepting connections` rồi mới chạy SQL. Nếu chưa sẵn sàng, xem `docker compose logs --tail 30 db` và thử lại.

**2.** Ghi một dòng dữ liệu vào database thực hành.

```powershell
docker compose exec db psql -U leave_dev -d leave_demo -c "CREATE TABLE IF NOT EXISTS docker_demo (id integer PRIMARY KEY, days integer); INSERT INTO docker_demo VALUES (42, 3) ON CONFLICT (id) DO NOTHING;"
```

`exec db` chạy lệnh bên trong container của dịch vụ db. `psql` là công cụ gửi SQL đến PostgreSQL. Lệnh này kiểm tra database từ bên trong container. Để kiểm tra cổng từ Windows, chạy `Test-NetConnection 127.0.0.1 -Port 5433` và tìm `TcpTestSucceeded : True`.

**3.** Chỉ chạy trong thư mục bài tập. Gỡ container rồi tạo lại từ cùng cấu hình.

```powershell
docker compose down
docker compose up -d db
docker compose exec db pg_isready -U leave_dev -d leave_demo
```

Khi PostgreSQL sẵn sàng, đọc lại bản ghi.

```powershell
docker compose exec db psql -U leave_dev -d leave_demo -c "SELECT days FROM docker_demo WHERE id = 42;"
docker compose stop db
```

Kết quả dự kiến là **3**. Container mới gắn lại volume `pgdata` của cùng dự án Compose. `stop` chỉ dừng container, bạn có thể chạy lại bằng `docker compose start db`.

**Cẩn thận với dữ liệu.** Thêm `-v` vào `docker compose down` sẽ xóa cả volume của bài tập và làm mất dữ liệu trong đó. Volume cũng không thay thế bản sao lưu.

### Ba lỗi thường gặp

- **Cổng 5433 đã được dùng.** Đổi cổng phía Windows sang 5434, cập nhật DB_PORT của NestJS trên Windows rồi chạy lại `docker compose up -d db`.
- **Đổi mật khẩu trong cấu hình nhưng đăng nhập vẫn lỗi.** Image PostgreSQL dùng biến khởi tạo khi thư mục dữ liệu còn trống. Với volume cũ, kiểm tra thông tin đăng nhập đã dùng lúc tạo database. Tránh xóa volume để thử sửa lỗi.
- **Container đang chạy nhưng API chưa kết nối được.** Kiểm tra `pg_isready`, log của db và địa chỉ theo bảng trên. Cổng TCP mở cũng chưa chứng minh tài khoản đăng nhập đúng.

### Tự kiểm tra Docker

1. Vì sao từ Windows dùng cổng 5433 còn từ container cùng mạng lại dùng 5432?
2. Thành phần nào giữ lại bản ghi của nhân viên 42 sau khi thay container?
3. Nếu chạy được psql bằng `docker compose exec`, điều đó đã chứng minh NestJS trên Windows kết nối được chưa?

<details>
<summary>Xem đáp án Docker</summary>

1. 5433 là cổng Docker mở trên Windows. 5432 là cổng PostgreSQL lắng nghe trong mạng Compose.
2. Volume pgdata được gắn lại vào thư mục dữ liệu của PostgreSQL.
3. Chưa. Lệnh đó chạy bên trong container. Cần kiểm tra cổng từ Windows và thử kết nối bằng đúng cấu hình của NestJS.

</details>

<a id="quiz"></a>
## Tự kiểm tra

1. Tại sao controller của `/balances/me` lấy user ID từ JWT đã xác thực?
2. Nếu bỏ điều kiện `user_id = 42` trong ví dụ SQL, kết quả là bao nhiêu?
3. Nếu đơn 2 ngày bị từ chối thay vì được duyệt, nhân viên còn được đăng ký bao nhiêu ngày?

<details>
<summary>Xem đáp án</summary>

1. Để người gọi không thể tự chọn ID của người khác và đọc số dư của họ.
2. 6 ngày vì tính cả 3 ngày của người 99.
3. 7 ngày. Hạn mức vẫn là 12, đã dùng 4, chỉ còn 1 ngày đang chờ.

</details>

<a id="roadmap"></a>
## Lộ trình học theo phase

| Phase | Chủ đề thực hành |
|---|---|
| 01 | Khởi động NestJS, module, provider, pool kết nối, Docker Compose, image, container và cổng |
| 02 | Khóa chính, khóa ngoại, CHECK, EXCLUDE, seed dữ liệu, volume và thực hành psql trong container |
| 03 | JWT, guard, decorator, Zod pipe, exception filter |
| 04 | CRUD loại phép, ngày làm việc, số dư |
| 05 | Quyền sở hữu đơn, lọc, phân trang và chống trùng lịch |
| 06 | JOIN, GROUP BY, HAVING và đối chiếu bộ SQL 01–13 |
| 07 | Transaction, rollback, FOR UPDATE và hai phiên psql trong cùng container |
| 08 | View, index và cách đọc EXPLAIN ANALYZE |
| 09 | Kiểm thử tích hợp, E2E và kiểm tra cục bộ |
| 10 | DTO tạo và cập nhật, Zod và Prisma trong module Leave Types |
| 11 | Dockerfile nhiều giai đoạn, Compose, mạng, migration và kiểm tra container |

## Phần thực hành từ Phase 03 đến Phase 09

Đọc theo một ví dụ xuyên suốt. Hãy mở [api.http](../api.http), [bảng bằng chứng](SUCCESS-METRICS.md) và [test HTTP](../tests/workflow.test.ts) cạnh sổ tay. Trước mỗi lần bấm gửi, dự đoán mã HTTP và dữ liệu trong DB rồi đối chiếu kết quả. Phần dưới ghi đúng hành vi hiện tại của ứng dụng. Những đoạn ở Phase 01 mô tả ý tưởng ban đầu.

<a id="p3"></a>
## Phase 03 · Từ mật khẩu đến quyền trên một đơn

### Lần đăng nhập đầu tiên

1. [AppModule](../src/app.module.ts) nhập các module, đăng ký APP_FILTER. [AuthModule](../src/modules/auth/auth.module.ts) cấu hình JwtModule với JWT_SECRET và thời hạn 3.600 giây. Danh sách cấu hình hiện có 7 biến, gồm 6 biến của Phase 01 và JWT_SECRET dài tối thiểu 32 ký tự. Xem [env.ts](../src/config/env.ts) và cách sinh giá trị riêng trong [README](../README.md).
2. [AuthController](../src/modules/auth/auth.controller.ts) nhận POST /auth/login. @Public() gắn metadata cho method. JwtAuthGuard đọc metadata qua Reflector rồi cho phép đăng nhập khi chưa có token. Login có @HttpCode(200) vì POST này trả token.
3. [Schema đăng nhập](../src/modules/auth/auth.schema.ts) kiểm tra email và mật khẩu. [ZodPipe](../src/common/validation.ts) dùng safeParse. Thành công thì chuyển result.data đã xử lý. Sai thì lấy đường dẫn trường và thông báo lỗi. Ví dụ body có thêm role bị z.strictObject từ chối. TypeScript không thể kiểm tra JSON thật lúc chạy.
4. [AuthService](../src/modules/auth/auth.service.ts) gọi [AuthRepository](../src/modules/auth/auth.repository.ts) để tìm tài khoản hoạt động. [Hàm matches](../src/common/password.ts) đọc chuỗi scrypt$salt$key, tính lại khóa từ mật khẩu vừa nhập và salt cũ, so sánh bằng timingSafeEqual. Không có thao tác giải mã mật khẩu. Tài khoản bị khóa, không tồn tại và sai mật khẩu cùng nhận 401. Dùng scrypt bất đồng bộ để tránh giữ luồng xử lý JavaScript trong suốt phép tính.
5. Nếu đúng, service ký JWT có sub là ID người dùng và role là vai trò. Response trả access_token. Phần payload có thể đọc được, nên không đưa mật khẩu hoặc secret vào đó. Chữ ký giúp phát hiện nội dung bị sửa. Khi gửi lại dùng header `Authorization: Bearer <access_token>`.

### Lần gọi GET /me

[JwtAuthGuard](../src/modules/auth/auth.guard.ts) đọc header, xác minh chữ ký và hạn dùng rồi lấy user theo sub. Mỗi request sẽ thêm một truy vấn, đổi lại tài khoản vừa bị khóa bị từ chối ngay. RolesGuard đọc @Roles ở method hoặc controller. @CurrentUser lấy req.user đã kiểm tra. Profile chỉ gồm các cột công khai được SELECT rõ ràng.

**Thứ tự có ý nghĩa.** Guard chạy trước pipe. Employee gửi một body sai vào endpoint chỉ HR được dùng sẽ gặp 403 trước khi Zod kiểm tra body. Manager có role phù hợp vẫn phải là quản lý trực tiếp của đúng người trong đơn. Điều này chỉ xác định được sau khi đọc dữ liệu trong service.

| Hiện tượng | Kết quả | Lý do |
|---|---|---|
| Sai token, hết hạn, tài khoản ngừng hoạt động | 401 | Không xác thực được danh tính hiện tại |
| Employee tạo loại phép, manager duyệt ngoài nhóm | 403 | Đã xác thực nhưng thiếu quyền hành động |
| Manager ngoài nhóm đọc chi tiết | 404 | Không cho suy ra đơn của người khác có tồn tại |
| Ngày bắt đầu ở quá khứ | 400 | Đầu vào không hợp lệ |
| Xóa loại có tham chiếu | 409 | Dữ liệu liên quan cản trở thao tác |

**Luồng lỗi.** [AppError](../src/errors/app-error.ts) mang status, code, message và details. [Mapper](../src/db/pg-error-mapper.ts) đổi 23P01 thành LEAVE_OVERLAP, 23505 là trùng giá trị và 23503 là khóa ngoại thành CONFLICT. [Exception Filter](../src/common/app-exception.filter.ts) trả cùng một cấu trúc JSON. Lỗi bất ngờ trả 500 với thông tin chung. Tránh gửi stack trace hoặc SQL thô cho client.

**Tự thử** trong api.http bằng cách bỏ header ở /me, đổi email thành chuỗi sai định dạng rồi dùng employee gọi /reports/department-usage. Kết quả theo thứ tự là 401, 400, 403.

<a id="p4"></a>
## Phase 04 · CRUD một loại phép

Hãy dùng mã STUDY để không đụng dữ liệu có sẵn. Trong [controller loại phép](../src/modules/leave-types/leave-types.controller.ts), GET có thể dùng với mọi user đã đăng nhập. POST, PATCH và DELETE cần HR. [Schema tạo mới](../src/modules/leave-types/dto/create-leave-type.dto.ts) chuẩn hóa code thành chữ hoa. PATCH dùng partial vì chỉ sửa vài trường, nhưng từ chối object rỗng.

| Lệnh | Điều cần quan sát |
|---|---|
| POST /leave-types với STUDY và 2 ngày | 201, giữ id trả về. RETURNING lấy ngay dòng vừa tạo |
| GET /leave-types | Có loại vừa thêm |
| PATCH /leave-types/:id với default_days bằng 3 | Tên cũ vẫn còn. Hạn mức đã cấp riêng cho từng người không đổi |
| POST trùng mã | 409 do UNIQUE, kể cả khi gửi study |
| DELETE loại vừa tạo chưa dùng | 200. Xóa cùng ID lần nữa trả 404 |
| DELETE loại đã có đơn hoặc hạn mức | 409 do FK. Chỉ thử bằng test biệt lập |

[Service](../src/modules/leave-types/leave-types.service.ts) đọc loại đang sửa trong transaction. Khi đổi is_paid, service kiểm tra đã phát sinh đơn chưa để bảo toàn cách tính lịch sử. [Repository](../src/modules/leave-types/leave-types.repository.ts) dùng FOR UPDATE khi sửa. Khi tạo đơn, repository của đơn đọc loại với FOR SHARE, do đó hai thao tác không thể đồng thời thay đổi chính sách và dùng chính sách cũ để ghi đơn.

### Cách đọc bảng số dư

[BalancesRepository](../src/modules/balances/balances.repository.ts) bắt đầu từ danh mục và LEFT JOIN với hạn mức cùng tổng pending để vẫn thấy loại chưa được cấp. COALESCE biến NULL thành 0. [BalancesService](../src/modules/balances/balances.service.ts) tính remaining. Với UNPAID, remaining trả null vì không áp dụng hạn mức. Đơn không lương vẫn có số ngày, có thể trùng lịch và được tính trong báo cáo khi approved.

Ví dụ có 12 ngày, đã dùng 4, đang chờ 3. Trong 3 ngày chờ có đơn A dài 2 và B dài 1.

| Thao tác | used | pending | remaining |
|---|---:|---:|---:|
| Ban đầu | 4 | 3 | 5 |
| Duyệt A | 6 | 1 | 5 |
| Hủy A trước ngày bắt đầu | 4 | 1 | 7 |
| Từ chối B | 4 | 0 | 8 |

**Tại sao duyệt không làm remaining giảm lần nữa?** Hai ngày đã được giữ ở pending từ lúc tạo. Khi duyệt, chính hai ngày đó chuyển sang used. Nếu vừa tăng used vừa tiếp tục tính đơn approved vào pending thì sẽ trừ hai lần.

<a id="p5"></a>
## Phase 05 · Theo dấu một đơn từ JSON đến DB

Ví dụ trong lịch mẫu, 08 và 09/03/2027 là thứ Hai và thứ Ba. Nếu đã qua mốc này, đổi ngày demo trong api.http. Tài khoản employee mẫu có id 20 trên DB seed mới. Đừng viết cứng ID này trong service.

```json
{"leave_type_id":1,"start_date":"2027-03-08","end_date":"2027-03-09","reason":"Về thăm gia đình"}
```

1. [Schema](../src/modules/leave-requests/leave-requests.schema.ts) cho phép đúng các trường trên. Người gọi không tự quyết định user_id, days, status hay approver_id. Ngày dùng YYYY-MM-DD. [dateOnly](../src/db/date.ts) đổi Date của Prisma thành chuỗi theo UTC để tránh lệch ngày khi đổi múi giờ. Thời điểm tạo và duyệt dùng timestamptz.
2. [Controller](../src/modules/leave-requests/leave-requests.controller.ts) lấy user.id đã xác thực. [Service](../src/modules/leave-requests/leave-requests.service.ts) so sánh chuỗi ngày ISO đã được kiểm tra định dạng với ngày hiện tại ở Asia/Ho_Chi_Minh. Start bằng hôm nay được tạo. End trước start bị từ chối.
3. [SQL 13](../sql/13_working_days.sql) sinh từng ngày từ đầu đến cuối. ISODOW chạy từ 1 thứ Hai đến 7 Chủ nhật. NOT EXISTS loại ngày lễ. Ngày lễ rơi vào Chủ nhật vẫn chỉ bị loại một lần. Nếu không còn dòng nào service trả 400.
4. Với loại có lương, khóa balance theo người, loại và năm. Sau khi lấy được khóa mới tính pending bằng một câu lệnh riêng. Nếu thiếu hạn mức hoặc còn không đủ, trả 409 INSUFFICIENT_BALANCE. Nếu body chỉ sửa lý do, vẫn tính lại với các trường ngày cũ.
5. Prisma create ghi đơn và trả về dòng mới như [SQL 01](../sql/01_create_request.sql), dùng ID đó ghi log create từ NULL sang pending. Cả hai lệnh cùng transaction. Nếu hai đơn trùng lịch lọt đến DB, EXCLUDE trong migration 001 sẽ chặn một đơn. Trường hợp đồng thời thiếu phép và trùng lịch có thể gặp lỗi thiếu phép trước do thứ tự kiểm tra.

**Chi tiết dễ bị hỏi khi PATCH.** Nếu đã dùng 10/12 ngày và A đang giữ 2, remaining hiển thị 0. Sửa A thành 2 ngày vẫn hợp lệ. Truy vấn pending loại A bằng `id IS DISTINCT FROM $4`. Với tạo mới, $4 nhận NULL nên mọi ID thật đều được xét. Dùng `id <> NULL` sẽ cho UNKNOWN và làm sai bộ lọc.

**Phân trang.** [SQL 02](../sql/02_my_history.sql) dùng offset = (page − 1) × limit. Trang 2 với limit 10 bỏ 10 dòng đầu. Thêm id DESC sau start_date DESC giúp kết quả ổn định khi hai đơn cùng ngày. Lọc theo năm dùng giao khoảng nên đơn qua năm có thể xuất hiện trong lịch sử của cả hai năm, còn số dư mỗi năm chỉ tính phần ngày thuộc năm đó. GET /leave-requests/me truyền ID xác thực. GET /leave-requests dành cho HR truyền NULL để bỏ điều kiện người.

**Qua năm.** [SQL 13](../sql/13_working_days.sql) nhóm theo năm. Nếu có 2 ngày năm trước và 1 ngày năm sau, service khóa lần lượt năm nhỏ rồi năm lớn. Thiếu hạn mức ở năm sau làm rollback cả lần ghi. [v_request_years](../db/migrations/002_department_usage.sql) chia pending và báo cáo theo cùng nguyên tắc. Cần giữ lịch ổn định. Nếu lịch thay đổi khiến tổng ngày khác, thao tác trừ hoặc hoàn phép có lương sẽ báo 409. Nếu tổng giữ nguyên nhưng phân bổ đổi giữa hai năm thì thiết kế hiện tại chưa lưu ảnh chụp phân bổ. Có thể bổ sung bảng phân bổ khi quản lý lịch động.

<a id="p6"></a>
## Phase 06 · 13 câu SQL và cách tự giải thích

[Quay lại bảng bằng chứng](SUCCESS-METRICS.md). Cột cuối gợi ý cách kiểm chứng từng phần. Mở file để xem toàn bộ tham số theo đúng thứ tự.

| SQL | Dữ liệu và kỹ thuật | Nơi chạy, điều cần giải thích |
|---|---|---|
| [01](../sql/01_create_request.sql) | user, loại, start, end, days, reason | Repository.create. RETURNING lấy ID không cần SELECT max(id) dễ sai khi ghi đồng thời |
| [02](../sql/02_my_history.sql) | 21, approved, 2026, 10, 10 | History. User 21 trong seed ban đầu có 16 đơn được duyệt năm 2026, trang 2 còn 6 |
| [03](../sql/03_approve_request.sql) | user, loại, năm, số ngày có dấu | Charge. Số dương khi duyệt, âm khi hoàn. Nếu UPDATE 0 thì không được đổi trạng thái |
| [04](../sql/04_delete_leave_type.sql) | ID loại mới | Remove. Không xóa dây chuyền lịch sử nếu FK còn tham chiếu |
| [05](../sql/05_pending_for_manager.sql) | ID quản lý, ví dụ 5 | INNER JOIN chỉ lấy các dòng khớp. Seed ban đầu trả 555 đơn cho manager demo |
| [06](../sql/06_no_leave_this_year.sql) | Năm của CURRENT_DATE trong PostgreSQL | LEFT JOIN giữ người không có đơn approved. Điều kiện IS NULL chọn nhóm chưa nghỉ |
| [07](../sql/07_types_usage.sql) | 2026 | RIGHT JOIN giữ tất cả loại. COUNT(r.id) bỏ dòng NULL. COUNT(*) sẽ đếm thành 1 nếu không có đơn |
| [08](../sql/08_high_usage.sql) | Năm cần xem | WHERE lọc trước khi nhóm. HAVING loại nhóm dùng đúng 80%. Ví dụ 4/5 không qua, 5/5 qua |
| [09](../sql/09_constraints_demo.sql) | Mẫu tự tạo, có khối ngoại lệ | Test seed bắt SQLSTATE mong muốn. Rollback không đặt lại sequence nên ID có thể nhảy |
| [10](../sql/10_index_tuning.sql) | Lịch sử user 20 và hàng chờ manager | EXPLAIN ANALYZE chạy thật. Script tạm thay index trong transaction rồi rollback, chỉ dùng trên bản học tập |
| [11](../sql/11_department_usage_view.sql) | Nhóm theo phòng và năm | Baseline Prisma chứa SQL từ migration 002 để tạo view. ReportsRepository đọc view. Test chạy lại định nghĩa SQL 11 rồi so kết quả |
| [12](../sql/12_concurrent_approve.sql) | Hai phiên cùng tranh 1 ngày còn lại | Chạy từng khối theo thứ tự ghi trong file. Test locking xác nhận phiên B thực sự bị A chặn |
| [13](../sql/13_working_days.sql) | 24/12/2026 đến 02/01/2027 | Sau khi bỏ cuối tuần và 01/01 còn 6 ngày. Không có dòng năm 2027 trong ví dụ này |

### Cách chạy từng câu khi được hỏi

**Các file không có tham số.** Từ PowerShell ở thư mục gốc chạy các lệnh đọc sau. Dữ liệu SQL 06 thay đổi theo năm hiện tại. Lệnh psql trong container nhận nội dung qua stdin vì thư mục sql trên máy không được mount vào container.

```powershell
Get-Content sql/06_no_leave_this_year.sql -Raw -Encoding UTF8 | docker compose exec -T db psql -U leave_dev -d leave_management -v ON_ERROR_STOP=1
Get-Content sql/07_types_usage.sql -Raw -Encoding UTF8 | docker compose exec -T db psql -U leave_dev -d leave_management -v ON_ERROR_STOP=1
```

**File có $1, $2.** Đây là chỗ trống cho giá trị pg gửi riêng, dán thẳng vào psql sẽ báo thiếu tham số. Thử ví dụ này trong PowerShell. Có thể thay bằng SQL 13 với PREPARE work(date,date) và EXECUTE work('2026-12-24','2027-01-02').

```powershell
$query = Get-Content sql/02_my_history.sql -Raw -Encoding UTF8
"PREPARE history(int,text,int,int,int) AS`n$query`nEXECUTE history(21,'approved',2026,10,10);" | docker compose exec -T db psql -U leave_dev -d leave_management -v ON_ERROR_STOP=1
```

**Các câu ghi dữ liệu** nên thử bằng `npm run test:api` để có cả kiểm tra quyền, transaction và log trên schema thử. SQL 03 chỉ xử lý phần cập nhật số dư trong giao dịch duyệt. Chạy riêng nó trên dữ liệu đang dùng có thể khiến số dư lệch với trạng thái và log.

### Phân biệt các kiểu JOIN

Giả sử bảng loại phép có ANNUAL và STUDY. Bảng đơn có hai dòng ANNUAL. INNER JOIN trả hai dòng ANNUAL. Nếu lấy loại phép làm bên trái rồi LEFT JOIN đơn, sẽ có thêm một dòng STUDY kèm các cột đơn NULL. Đổi vị trí hai bảng và dùng RIGHT JOIN vẫn được kết quả ấy. Lọc năm của đơn trong ON giữ lại STUDY, còn WHERE r.year=2026 sau JOIN sẽ loại nó vì NULL không thỏa điều kiện.

<a id="p7"></a>
## Phase 07 · Duyệt, hủy và xử lý đồng thời

[ApprovalsController](../src/modules/approvals/approvals.controller.ts) dùng @Roles('manager'). [ApprovalsRepository](../src/modules/approvals/approvals.repository.ts) lấy hàng chờ. Khi quyết định một đơn cụ thể, controller gọi [LeaveRequestsService.change](../src/modules/leave-requests/leave-requests.service.ts) để dùng chung quy tắc với hủy. Danh sách đã lọc không thay thế kiểm tra ở endpoint duyệt, vì client có thể tự nhập một ID khác.

| Trước | Người gọi và thao tác | Sau | Ảnh hưởng |
|---|---|---|---|
| pending | Quản lý trực tiếp duyệt | approved | Tăng used nếu có lương |
| pending | Quản lý trực tiếp từ chối kèm lý do | rejected | Ngừng giữ chỗ |
| pending | Chủ đơn hủy | cancelled | Ngừng giữ chỗ |
| approved | Chủ đơn hủy trước ngày bắt đầu | cancelled | Hoàn used nếu có lương |

Đã tới ngày đầu tiên của đơn approved thì không được hủy. Trạng thái kết thúc không thể quay lại pending. Với đúng người nhưng chuyển trạng thái sai, API trả 409 INVALID_STATUS_TRANSITION. Không chấp nhận tự duyệt. Log lưu actor, action, from_status, to_status và ghi chú. Đổi lý do khi pending không tạo một lần chuyển trạng thái.

### Nếu hai người bấm cùng lúc

1. Với **cùng ID**, A khóa dòng đơn qua FOR UPDATE OF r. B phải chờ. A duyệt rồi COMMIT. B đọc được trạng thái approved, nên lần duyệt thứ hai dừng ở 409. Chỉ có một lần tăng used.
2. Với **khác ID nhưng cùng số dư**, khóa hai đơn riêng không bảo vệ được một hạn mức dùng chung. Trong API, lockBalance khóa dòng như ví dụ SQL 03 với khóa chính (user_id, leave_type_id, year). Khi đã dùng 11/12, A trừ thêm 1 và commit. B đọc lại 12/12, điều kiện cập nhật không còn đúng. B không được ghi approved.
3. Với **hai yêu cầu tạo đơn khác lịch**, EXCLUDE không bắt được vì ngày không giao nhau. Khóa balance trước, tính lại pending ở câu lệnh tiếp theo. Ở mức READ COMMITTED mặc định, câu lệnh mới thấy dữ liệu A vừa commit. Nếu A đã giữ hết phép, B bị từ chối.
4. Với **duyệt đua với hủy** trước ngày nghỉ, nếu hủy trước thì duyệt gặp 409. Nếu duyệt trước thì hủy hợp lệ sẽ hoàn lại. Cả hai thứ tự đều kết thúc cancelled với số ngày tăng ròng bằng 0.

**Transaction có gì bên trong?** [Repository.run](../src/modules/leave-requests/leave-requests.repository.ts) mở Prisma $transaction, callback nhận tx cho mọi câu lệnh. Thao tác thành công thì COMMIT. Khi ghi log lỗi, ROLLBACK cả đổi trạng thái lẫn số dư. Prisma tự trả kết nối về pool. Dùng nhiều lần pool.query riêng lẻ có thể chạy qua những kết nối khác nhau. Khóa nhiều năm theo thứ tự tăng dần giảm nguy cơ hai giao dịch chờ vòng tròn, còn gọi là deadlock. Khóa dòng không khóa mọi yêu cầu của hệ thống.

**ACID qua một lần duyệt.** Atomicity là ghi trạng thái, số dư, log cùng thành công hoặc cùng thất bại. Consistency là các ràng buộc như used không vượt entitled vẫn đúng. Isolation là giao dịch cạnh tranh không cùng tiêu một ngày cuối. Durability là PostgreSQL giữ dữ liệu đã commit theo cấu hình lưu bền. Docker volume giúp thay container vẫn đọc dữ liệu, còn backup cần quy trình riêng.

**Thử bằng hai phiên.** Mở hai terminal, mỗi terminal chạy `docker compose exec db psql -U leave_dev -d leave_management`. Mở [SQL 12](../sql/12_concurrent_approve.sql), chạy đúng các khối 1–5 theo thứ tự. Hai bảng lab chỉ mô phỏng số dư và hai đơn. Không dán toàn bộ vào một phiên. [Test locking](../tests/locking.test.ts) kiểm tra chính quan hệ chờ bằng pg_blocking_pids. [Test workflow](../tests/workflow.test.ts) mới là nơi thực hiện cả hai HTTP request với một manager hợp lệ.

<a id="p8"></a>
## Phase 08 · Báo cáo, nhân sự và hiệu năng

### Báo cáo phòng ban

[ReportsRepository](../src/modules/reports/reports.repository.ts) lọc năm từ v_department_leave_usage. Trong [migration 002](../db/migrations/002_department_usage.sql), years lấy năm có dữ liệu bằng UNION, per_user cộng số ngày approved của từng người. LEFT JOIN bảo toàn người không nghỉ. COUNT(u.id) đếm số người, NULLIF tránh chia cho 0 và COALESCE đưa kết quả rỗng về 0.

Ví dụ phòng có A nghỉ hai đơn 2 và 3 ngày, B không nghỉ. Tổng là 5, trung bình 2,5. JOIN trực tiếp từng đơn trước khi đếm sẽ có 3 dòng và dễ chia nhầm cho 3. View thường lưu định nghĩa truy vấn. Dữ liệu thay đổi thì kết quả lần đọc sau thay đổi, không cần refresh như materialized view.

Phạm vi hiện tại dùng **phòng ban và tài khoản hiện tại**, có cả người đã khóa. Không có bảng lịch sử chuyển phòng. Nếu yêu cầu thống kê theo phòng tại thời điểm nghỉ, cần lưu thêm thông tin lịch sử. Tất cả đơn approved kể cả không lương được tính. Báo cáo high-usage chỉ xét employee, loại ANNUAL, ngưỡng trên 80%. Danh sách rỗng là hợp lệ khi không ai qua ngưỡng.

### Đọc EXPLAIN ANALYZE

[SQL 10](../sql/10_index_tuning.sql) chạy trên 99.051 đơn seed với hai truy vấn minh họa. Kết quả một lần đo cục bộ trong quá trình triển khai như sau.

| Truy vấn | Trước khi thêm hai index | Sau khi thêm |
|---|---|---|
| 10 đơn approved gần nhất của user 20 | Bitmap Heap Scan dựa trên chỉ mục EXCLUDE, 7,940 ms | Index Scan trên requests_history, 0,061 ms |
| Hàng chờ manager demo, chỉ lấy ID | Seq Scan quét bảng đơn, 16,936 ms | Index Only Scan trên requests_history, 1,692 ms |

- Composite index (user_id, status, start_date DESC, id DESC) đặt hai cột so bằng trước cột sắp xếp. Với LIMIT 10, máy có thể dừng sớm.
- Partial index requests_pending chỉ chứa dòng pending. Ít mục hơn có thể giảm chi phí đọc cho một số truy vấn. Trong lần đo trên planner chọn requests_history cho cả hai. Chưa có căn cứ quy phần tăng tốc cho riêng partial index.
- Seq Scan đọc tuần tự. Index Scan tìm theo index rồi đọc bảng. Index Only Scan có thể lấy cột cần từ index, đôi lúc vẫn phải kiểm tra bảng. Bitmap Heap Scan gom vị trí dòng trước khi đọc trang dữ liệu.
- Xem actual rows, loops, buffers và Execution Time. Chi phí ước lượng không phải mili giây. Thời gian một lần có thể bị ảnh hưởng bởi cache, tải máy và thống kê. SQL 10 đo câu mẫu, không phải thời gian HTTP toàn phần. Tạo thêm index tốn dung lượng và làm tăng công việc khi ghi.
- Chỉ chạy trên DB thực hành riêng. DROP INDEX trong transaction giữ khóa cho tới ROLLBACK. File khôi phục trạng thái index khi kết thúc. Không chạy đồng thời với buổi demo.

### Phase 08b · HR

[UsersService](../src/modules/users/users.service.ts) kiểm tra người quản lý hoạt động, băm mật khẩu khi tạo và ngăn HR tự hạ quyền hay khóa chính mình. PATCH /users/:id chỉ thay trường gửi lên. Bỏ manager_id nghĩa là giữ nguyên, gửi null nghĩa là bỏ quản lý. is_active=false chặn đăng nhập và request tiếp theo bằng token cũ. Chưa có cơ chế tự chuyển đơn cho manager khác khi thay đổi nhân sự.

[PUT /balances](../src/modules/balances/balances.service.ts) đặt hạn mức tuyệt đối theo bộ ba user, loại, năm. Gửi 12 hai lần kết quả vẫn là 12. ON CONFLICT DO NOTHING tạo dòng nếu thiếu, tiếp theo khóa dòng và kiểm tra used + pending. Ví dụ đã dùng 4, pending 3, HR đặt 6 sẽ gặp 409. GET /leave-requests cho HR xem toàn công ty theo trang. Để khóa người dùng, thay is_active thay vì xóa dòng được lịch sử tham chiếu.

<a id="p9"></a>
## Phase 09 · Tự kiểm chứng trước khi trình bày

### Từ bước kiểm tra đến bằng chứng

| Lệnh | Việc thực hiện | Điều chưa chứng minh |
|---|---|---|
| npm run format:check | Prettier kiểm tra bố cục mã TypeScript và cấu hình lint | Không kết luận nghiệp vụ đúng |
| npm run lint | ESLint kiểm tra quy tắc, gồm import sai tầng trong controller | Không ngăn mọi cách viết SQL thủ công |
| npm run build | Lint rồi tsc chuyển TypeScript sang dist | Chưa thử kết nối thật |
| npm run test:api | Chạy NestJS trên cổng tạm, fetch HTTP và kiểm tra PostgreSQL riêng | Chưa kiểm tra tải lớn |
| npm test | Chạy setup, seed, workflow và locking | Không phải CI trên GitHub |
| npm run check | Format, build và test theo thứ tự, dừng nếu có bước lỗi | Cần Docker PostgreSQL đã chạy và .env đúng |

Test runner là node:test. [Setup](../tests/setup.test.ts) dùng TestingModule của Nest để kiểm tra tích hợp. [Seed](../tests/seed.test.ts) tạo schema tên ngẫu nhiên, kiểm tra seed rồi dọn schema. [Workflow](../tests/workflow.test.ts) tạo schema riêng để nhiều kết nối HTTP cùng nhìn thấy dữ liệu, ghi đè DB_SCHEMA khi tạo TestingModule, kiểm tra current_schema rồi dọn đúng schema thử. Chạy tuần tự để hạn chế tranh chấp khi tạo extension. [Locking](../tests/locking.test.ts) mở hai phiên PostgreSQL thật.

**Phân biệt ba mức kiểm thử.** Unit test cô lập một hàm hoặc service với phụ thuộc giả. Integration test kiểm tra nhiều thành phần thật cùng làm việc. E2E gửi HTTP từ bên ngoài vào toàn bộ ứng dụng rồi xác minh kết quả. Bộ hiện tại tập trung vào integration và E2E, không có bộ mock riêng cho từng service.

**Chứng minh rollback.** Trong schema workflow, test thêm CHECK chặn log approve rồi gọi HTTP. Giao dịch đã chạy đến bước ghi log mới phát sinh lỗi. Test đọc lại đơn vẫn pending và used vẫn 0. Bỏ constraint thử nghiệm rồi duyệt lại thành công. Nếu chỉ mock hàm ghi log, khó chứng minh PostgreSQL đã thực sự hoàn tác hai cập nhật trước đó.

### Nếu demo lỗi, kiểm tra theo thứ tự nào?

1. npm không được nhận diện trên Windows. Kiểm tra `node -v` và `npm.cmd -v`, xem lại phần PATH ở Phase 01. Chạy từ thư mục chứa package.json để đọc được file SQL.
2. App dừng với Invalid environment variables. Mở .env trên máy, so tên với .env.example, không in JWT_SECRET hoặc gửi mật khẩu thật. DB_PORT và PORT khác nhau.
3. ECONNREFUSED. Dùng `docker compose ps`, kiểm tra container healthy, cổng phía máy và .env. Nếu báo relation does not exist, chạy migration trước seed.
4. 401 khi token từng dùng được. Kiểm tra tài khoản còn hoạt động, chạy lại ba login và dùng token mới. HTTP 404 ở / là bình thường. Xem /me bằng token.
5. Chọn ngày demo trong tương lai không trùng lịch, có ngày làm việc và hạn mức theo năm. Không xóa volume để xử lý 409. Đọc error.code trước khi kết luận nguyên nhân.
6. Khi đối chiếu số liệu, nhớ rằng thao tác thủ công trong api.http ghi thật lên DB dev. Chạy lại seed không xóa các đơn đã thêm. Dùng test:api nếu cần demo có thể lặp lại mà không thay đổi dữ liệu mẫu.

<a id="oral"></a>
## Bộ câu hỏi tự trả lời khi review

**Cách tập** — Đọc câu hỏi, tự trả lời trong 20–30 giây rồi mở đáp án. Mỗi câu nên có ví dụ, đường dẫn tới code và cách kiểm chứng. Trình bày đúng phần bạn hiểu và phần được công cụ hỗ trợ nếu được hỏi về quá trình làm.

<details>
<summary>1. Mô tả dự án trong 45 giây như thế nào?</summary>

Hệ thống quản lý nghỉ phép có ba vai trò. Nhân viên gửi đơn, manager trực tiếp xét duyệt và HR quản lý chính sách, tài khoản, số dư cùng báo cáo. NestJS chia module theo nghiệp vụ. Controller nhận dữ liệu, service quyết định quyền và quy tắc, repository dùng Prisma Client và SQL tham số hóa. Ví dụ dễ chứng minh nhất là duyệt một đơn hai lần đồng thời. Chỉ một lần thành công, số dư và log thay đổi đúng một lần. Mở tests/workflow.test.ts và chạy npm run test:api.

</details>

<details>
<summary>2. Vì sao dùng NestJS và dependency injection?</summary>

Module khai báo controller và provider. Nest tạo đối tượng và truyền qua constructor. Ví dụ LeaveRequestsService nhận LeaveRequestsRepository, repository nhận PrismaService. Điều này giúp dùng chung pool và thay provider khi cần kiểm thử. Interface TypeScript bị xóa sau biên dịch nên DB_SCHEMA dùng Symbol để Nest nhận diện phụ thuộc lúc chạy.

</details>

<details>
<summary>3. Tại sao có TypeScript, Zod rồi vẫn cần CHECK?</summary>

TypeScript kiểm tra lúc phát triển. Zod xử lý JSON và query thật lúc chạy. CHECK bảo vệ cả câu INSERT trực tiếp vào DB. Ví dụ số ngày âm bị bắt sớm ở API và vẫn bị chặn ở DB nếu một script bỏ qua API. Điều kiện hai đơn giao nhau dùng EXCLUDE vì liên quan nhiều dòng.

</details>

<details>
<summary>4. JWT khác hash mật khẩu thế nào?</summary>

Hash scrypt cho phép kiểm tra mật khẩu mà không lưu bản rõ. JWT là bằng chứng đăng nhập có chữ ký và thời hạn. Client có thể đọc payload nhưng khi thay role, chữ ký cũ sẽ không hợp lệ. Backend còn đọc lại tài khoản từ DB để lấy quyền hiện tại.

</details>

<details>
<summary>5. Vì sao biết ID đơn vẫn chưa chắc được xem?</summary>

ID chỉ định tài nguyên. Service kiểm tra quan hệ giữa user đăng nhập và chủ đơn. Chủ đơn, manager trực tiếp hoặc HR được xem. Người khác nhận 404. Khi cố duyệt trái quyền thì trả 403. Có thể thử bằng hai manager trong workflow.test.ts.

</details>

<details>
<summary>6. Vì sao không cho client gửi số ngày nghỉ và user_id?</summary>

Client có thể thay đổi JSON. API lấy ID từ JWT đã kiểm tra và tự tính số ngày làm việc theo lịch. Nếu khoảng nghỉ chỉ có cuối tuần và lễ, kết quả rỗng và service trả 400. Object có trường lạ bị schema nghiêm ngặt từ chối.

</details>

<details>
<summary>7. Vì sao dùng SQL thuần và $1 thay vì nối chuỗi?</summary>

SQL thuần giúp đọc rõ JOIN, khóa và execution plan. pg gửi giá trị riêng với mẫu SQL nên dấu nháy trong lý do được xem là dữ liệu. Tham số dành cho giá trị. Nếu sau này cho chọn tên cột sắp xếp, cần ánh xạ qua danh sách cột cho phép. Hiện ORDER BY cố định.

</details>

<details>
<summary>8. Khi nào dùng UNIQUE, CHECK, EXCLUDE?</summary>

UNIQUE ngăn hai người trùng email. CHECK đảm bảo một dòng có end_date lớn hơn hoặc bằng start_date. EXCLUDE so sánh các dòng với nhau. Hai đơn cùng người từ ngày 4–5 và 5–6 giao nhau ngày 5. Nếu đều pending hoặc approved thì bị chặn. Đổi sang hai người khác nhau thì hợp lệ.

</details>

<details>
<summary>9. Tại sao có transaction vẫn cần FOR UPDATE?</summary>

Transaction gom thay đổi để commit hoặc rollback cùng nhau. Ở READ COMMITTED, hai giao dịch vẫn có thể đọc cùng một giá trị trước khi ghi. FOR UPDATE buộc người đến sau chờ dòng đang tranh chấp. Hàm charge kiểm tra mức mới nằm trong hạn mức trước khi gọi update. Mở SQL 12 để minh họa.

</details>

<details>
<summary>10. Có thể trừ phép ngay khi tạo đơn không?</summary>

Thiết kế giữ chỗ bằng tổng pending. used chỉ đếm phép đã duyệt. Tạo đơn 2 ngày khi còn 5 làm remaining xuống 3. Duyệt vẫn còn 3, từ chối thay vì duyệt sẽ trả remaining về 5. Cách này giúp HR phân biệt đã dùng và đang chờ.

</details>

<details>
<summary>11. WHERE và HAVING khác nhau ở truy vấn nào?</summary>

SQL 08 dùng WHERE chọn đúng năm và loại ANNUAL trước khi nhóm người. HAVING so sánh tổng đã dùng với 80% hạn mức. Vì khóa chính đã duy nhất theo người, loại, năm nên trường hợp này cũng có thể so trực tiếp từng dòng. GROUP BY ở đây minh họa cách xử lý khi mở rộng sang nhiều loại.

</details>

<details>
<summary>12. Vì sao thêm index mà PostgreSQL không dùng?</summary>

Planner ước lượng chi phí dựa trên thống kê và lượng dữ liệu cần đọc. Nếu cần phần lớn bảng, quét tuần tự có thể rẻ hơn. Trong bài 10, index tổng hợp đã chứa cả cột ID cần cho truy vấn mẫu, nên có thể được chọn thay partial index. Luôn kiểm tra tên index thật trong plan.

</details>

<details>
<summary>13. Nếu phải chỉ ra điểm hạn chế, nên nói gì?</summary>

Lịch đổi ngày làm bù chưa được mô hình hóa, chưa lưu lịch sử chuyển phòng, danh sách user và hàng chờ chưa phân trang. Báo cáo lấy phòng hiện tại. Có thể cải tiến bằng bảng lịch làm việc, bảng phân bổ ngày theo năm và lịch sử phòng ban có ngày hiệu lực. Kết quả local chưa chứng minh CI từ xa hoặc khả năng chịu tải production.

</details>

### Tự đánh giá trong 10 phút

- Phút 1–2. Vẽ ba tầng và giải thích một request qua guard, pipe, controller, service và repository.
- Phút 3–5. Tạo một loại phép, sửa, xóa rồi thử lại cùng thao tác bằng employee.
- Phút 6–7. Tính tay một số dư, giải thích vì sao pending được giữ chỗ. Chạy SQL 02 với trang 2.
- Phút 8–9. Mở SQL 12, dự đoán phiên nào phải chờ và giải thích 409 khi duyệt kép.
- Phút 10. Chỉ ra một giới hạn và cách kiểm chứng bằng test. Nếu chưa giải thích được một bước, mở đúng file tương ứng trong [bảng bằng chứng](SUCCESS-METRICS.md).

<a id="p10"></a>
## Phase 10 · DTO, Repository và ORM

**Bài tập** — Đọc [ghi chú một trang](DTO-REPOSITORY-ORM.md), sau đó tự dự đoán kết quả của các request dưới đây trước khi chạy bằng tài khoản HR. Dùng một mã chưa tồn tại.

| Request | Kết quả và nơi quyết định |
|---|---|
| POST với code là `" study "`, tên hợp lệ, default_days = 2, is_paid = true | 201. Schema trim và đổi mã thành STUDY. PostgreSQL cấp id |
| POST có thêm id = 999 | 400. strictObject chặn trường ngoài hợp đồng |
| POST chỉ gửi tên | 400. DTO tạo mới yêu cầu đủ bốn trường |
| PATCH chỉ gửi tên | 200. Chỉ tên thay đổi, Prisma giữ dữ liệu các cột còn lại |
| PATCH gửi {} hoặc default_days = -1 | 400. Cần ít nhất một trường và số ngày hợp lệ |
| POST trùng code | 409. PostgreSQL kiểm tra UNIQUE, mapper xử lý Prisma P2002 |

**DTO là gì?** Data Transfer Object mô tả dữ liệu đi qua ranh giới giữa các phần của ứng dụng. [CreateLeaveTypeDto](../src/modules/leave-types/dto/create-leave-type.dto.ts) là kiểu đầu vào. Model LeaveType do Prisma sinh mô tả một dòng đã lưu, có thêm id. Khi repository khóa dòng với SELECT *, kiểu trả về là model. Khi tạo, repository chỉ nhận DTO đã qua pipe.

**Tại sao dùng type thay vì class?** Dự án dùng Zod. Nếu khai báo lại từng trường trong class và schema riêng, hai định nghĩa có thể lệch nhau. z.infer suy ra type từ schema. TypeScript chỉ kiểm tra lúc biên dịch, nên [ZodPipe](../src/common/validation.ts) vẫn cần gọi safeParse lúc nhận JSON và trả data đã chuẩn hóa. Nếu controller truyền body gốc thay cho kết quả pipe, code có khoảng trắng sẽ không được chuẩn hóa.

**Tại sao cần hai DTO?** [UpdateLeaveTypeDto](../src/modules/leave-types/dto/update-leave-type.dto.ts) kế thừa quy tắc của trường qua partial. Khi bỏ qua is_paid, Prisma giữ giá trị hiện tại. Khi gửi false, đó là yêu cầu thay đổi thật. [Service](../src/modules/leave-types/leave-types.service.ts) so sánh với undefined để phân biệt hai tình huống, đồng thời kiểm tra loại đã có đơn trong transaction.

**Tự kiểm tra** — Tìm test `login, role checks, user administration and CRUD` ở [workflow.test.ts](../tests/workflow.test.ts). Test gửi dữ liệu qua HTTP và so toàn bộ object trước/sau PATCH. Nếu chỉ kiểm tra tên mới, test có thể bỏ qua lỗi làm mất các trường còn lại. Để chạy, khởi động PostgreSQL rồi dùng `npm run test:api` trên máy có Node và .env.

<a id="p11"></a>
## Phase 11 · Đưa NestJS vào Docker

**Mục tiêu** — Một máy có Docker Desktop có thể build và chạy API cùng PostgreSQL, kể cả khi máy chưa cài Node. Dùng [lệnh trong README](../README.md#docker) tại thư mục gốc. Ví dụ leave_demo ở Phase 01 là bài tập riêng. Cấu hình thật là [docker-compose.yml](../docker-compose.yml).

### Giải thích Dockerfile theo từng tầng

1. **base** dùng Node 24 trên Debian slim, đặt WORKDIR /app. OpenSSL phục vụ Prisma, ca-certificates dùng để xác minh kết nối TLS khi tải gói.
2. **build** sao chép package.json và package-lock.json trước rồi npm ci. Khi chỉ sửa controller, Docker có thể dùng lại lớp cài thư viện. Prisma Client được sinh trong Linux vì thư viện thực thi cho Windows không dùng được ở đây. npm run build chạy lint rồi tsc để tạo dist.
3. **runtime** lấy các file JS đã biên dịch, Prisma schema và migration, hai file SQL seed và cấu hình mà CLI cần. USER node chạy với quyền người dùng thường. Image giữ node_modules của bước build để có Prisma CLI cho demo. Đổi lại image lớn hơn bản chỉ có thư viện production. Nếu tối ưu tiếp, có thể đưa migration sang một tác vụ riêng.

**Build context** là những file Docker có thể đọc lúc build. [.dockerignore](../.dockerignore) giới hạn danh sách đầu vào để .env, .git, node_modules và dist từ máy không vào quá trình build. .gitignore chỉ tác động đến Git. Compose lấy từng giá trị môi trường cần thiết từ máy lúc chạy. Tránh chia sẻ output chứa biến môi trường hoặc log có token.

### Từ lệnh up đến phản hồi API

```text
docker compose up -d --wait
  db khởi động và gắn volume pgdata
  pg_isready thành công
  api chạy prisma migrate deploy
  exec node dist/src/main.js
  healthcheck gọi GET /me không token và nhận 401
  máy thật gửi POST /auth/login rồi GET /me có token để kiểm tra dữ liệu
```

**Vì sao chạy migration lúc khởi động?** Khi build chưa có database đích. db:generate tạo client từ model, còn db:migrate áp dụng các migration chưa chạy lên DB được cấu hình. Dấu && bảo đảm migration lỗi thì API dừng. exec chuyển tiến trình chính sang Node để nhận tín hiệu dừng. Seed chỉ thực hiện theo lệnh riêng vì chứa mật khẩu demo. Trong image dùng `docker compose exec api node dist/db/tasks.js` để chạy mã đã biên dịch.

**Vì sao khác cổng?** Trong mạng Compose, db là tên dịch vụ và 5432 là cổng PostgreSQL. Từ Windows, cổng mặc định là 5433. localhost trong container api là chính container api. EXPOSE 3000 mô tả cổng trong image. Mục ports trong Compose mới ánh xạ cổng ra 127.0.0.1 trên máy.

| Câu hỏi khi demo | Cách kiểm chứng |
|---|---|
| Làm sao biết backend chạy trong Docker? | Xem `docker compose ps`, chạy `docker compose exec api node -v` và xem log khởi động Nest |
| Khác nhau giữa build, up và exec? | Build tạo image, up tạo hoặc khởi động service, exec chạy thêm lệnh bên trong container đang chạy |
| Sửa code rồi restart có cập nhật không? | Không. Image chứa code đã biên dịch, cần `docker compose up -d --build --wait` |
| 401 có chứng minh DB truy vấn được không? | Healthcheck chỉ kiểm tra HTTP và guard. Đăng nhập rồi gọi /me để kiểm tra tài khoản thật |
| Container dừng thì còn đơn không? | PostgreSQL ghi dữ liệu vào volume pgdata. down giữ volume, thêm -v có thể xóa dữ liệu. Volume không thay thế bản sao lưu |
| Tại sao API không lên? | Kiểm tra ps, logs của db và api, cổng trùng, JWT_SECRET ít nhất 32 ký tự và trạng thái migration |

