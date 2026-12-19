# Một request đi từ DTO đến PostgreSQL như thế nào?

**Ví dụ** — HR tạo loại nghỉ học qua `POST /leave-types`. Kết quả mong đợi là HTTP 201, một dòng mới trong bảng `leave_types` và ID do PostgreSQL cấp.

```json
{"code":" study ","name":"Nghỉ học","default_days":2,"is_paid":true}
```

```text
HTTP → Guards → ZodPipe → Controller nhận DTO → Service → Repository → Prisma → PostgreSQL
```

### 1. Ai được gửi và dữ liệu nào được nhận?

[Guard](../src/modules/auth/auth.guard.ts) kiểm tra JWT và quyền HR trước khi chạy pipe. Thiếu token trả 401, nhân viên thường nhận 403. [CreateLeaveTypeDto](../src/modules/leave-types/dto/create-leave-type.dto.ts) mô tả dữ liệu đầu vào cho TypeScript. Kiểu này được suy ra từ cùng schema mà [ZodPipe](../src/common/validation.ts) dùng để kiểm tra JSON lúc chạy.

```ts
export type CreateLeaveTypeDto = z.infer<typeof createLeaveTypeSchema>;
```

Schema chuẩn hóa `" study "` thành `"STUDY"`. Nếu gửi `default_days: -1` hoặc tự gán `id`, pipe trả 400 trước khi gọi service. [UpdateLeaveTypeDto](../src/modules/leave-types/dto/update-leave-type.dto.ts) cho phép PATCH một phần, ví dụ chỉ gửi tên mới. Body rỗng bị từ chối.

### 2. Tầng nào làm việc gì?

```ts
// Controller
@Roles('hr_admin')
@Post()
create(@Body(new ZodPipe(createLeaveTypeSchema)) body: CreateLeaveTypeDto) {
  return this.types.create(body);
}

// Service
create(data: CreateLeaveTypeDto) {
  return this.types.create(data);
}

// Repository
create(data: CreateLeaveTypeDto) {
  return this.prisma.leaveType.create({ data });
}
```

Trong [controller](../src/modules/leave-types/leave-types.controller.ts), `this.types` là service. Trong [service](../src/modules/leave-types/leave-types.service.ts), đó là repository. NestJS truyền hai đối tượng khác nhau qua constructor. Tạo mới chỉ cần chuyển tiếp dữ liệu hợp lệ. Khi sửa, service còn ngăn đổi chính sách có lương nếu loại phép đã có đơn.

### 3. Dữ liệu được ghi và trả về ra sao?

[Repository](../src/modules/leave-types/leave-types.repository.ts) dùng Prisma ORM. Trong [schema.prisma](../prisma/schema.prisma), `@@map("leave_types")` ánh xạ model LeaveType đến bảng thật. SQL tương đương về ý nghĩa như sau.

```sql
INSERT INTO leave_types (code, name, default_days, is_paid)
VALUES ('STUDY', 'Nghỉ học', 2, true) RETURNING *;
```

Prisma trả dòng đã tạo qua service và controller. NestJS chuyển thành JSON có thêm `id`. Gửi lại cùng mã, UNIQUE chặn ghi trùng. [Mapper](../src/db/pg-error-mapper.ts) đổi P2002 thành 409 CONFLICT.

**Tự kiểm chứng** — Chạy `npm run test:api` với PostgreSQL đang hoạt động. [Test HTTP](../tests/workflow.test.ts) kiểm tra chuẩn hóa mã, lỗi quyền, dữ liệu sai, trùng mã và PATCH giữ nguyên các trường còn lại.
