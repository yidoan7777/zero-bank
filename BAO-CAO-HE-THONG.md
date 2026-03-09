# BÁO CÁO HỆ THỐNG ZERO BANK

## Web Banking với Xác thực Đa yếu tố (MFA/2FA TOTP)

**Ngày lập:** 02/03/2026  
**Phiên bản:** 1.0.0  
**Tên dự án:** Zero Bank (`web-banking-mfa`)

---

## 1. Tổng quan hệ thống

**Zero Bank** là hệ thống Web Banking giả lập được xây dựng nhằm mục đích nghiên cứu và triển khai các cơ chế bảo mật hiện đại trong lĩnh vực ngân hàng trực tuyến. Hệ thống tích hợp **Xác thực Đa yếu tố (MFA/2FA)** dựa trên giao thức **TOTP** (Time-based One-Time Password – RFC 6238) nhằm nâng cao an toàn thông tin và phòng chống tấn công đánh cắp tài khoản.

### 1.1 Công nghệ sử dụng

| Thành phần | Công nghệ | Phiên bản |
|---|---|---|
| Framework | Next.js (App Router) | 14.x |
| Ngôn ngữ | TypeScript | 5.x |
| Giao diện | Tailwind CSS | 3.4.x |
| Cơ sở dữ liệu | SQLite (better-sqlite3) | 11.x |
| Mã hóa mật khẩu | bcryptjs | 2.4.x |
| TOTP/MFA | otplib (RFC 6238) | 13.3.x |
| QR Code | qrcode | 1.5.x |
| Email OTP | nodemailer | 6.10.x |
| UI Library | React | 18.3.x |

### 1.2 Kiến trúc hệ thống

```
Zero Bank
├── server.js              ← Custom Node.js server (lấy IP thật)
├── src/
│   ├── app/
│   │   ├── api/           ← 19 nhóm API Routes (RESTful)
│   │   ├── dashboard/     ← Trang chính (6 trang con)
│   │   ├── admin/         ← Quản trị viên
│   │   ├── login/         ← Đăng nhập
│   │   ├── register/      ← Đăng ký
│   │   ├── mfa/           ← Thiết lập MFA
│   │   ├── profile/       ← Hồ sơ cá nhân
│   │   └── settings/      ← Cài đặt
│   ├── components/        ← AuthProvider (quản lý phiên)
│   └── lib/               ← 6 module lõi
│       ├── db.ts          ← CSDL & khởi tạo bảng
│       ├── auth.ts        ← Xác thực
│       ├── mfa.ts         ← MFA/TOTP
│       ├── session.ts     ← Quản lý phiên
│       ├── security.ts    ← Rate limit, IP, bảo mật
│       └── email.ts       ← Gửi OTP email
└── data/
    └── banking.db         ← File SQLite database
```

---

## 2. Các chức năng chính

### 2.1 Đăng ký tài khoản

| Đặc điểm | Chi tiết |
|---|---|
| Đầu vào | Email, họ tên, mật khẩu |
| Chính sách mật khẩu | Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số, ký tự đặc biệt |
| Thanh đo độ mạnh | Hiển thị trực quan mức độ mạnh của mật khẩu |
| Xác thực email | Gửi mã OTP 6 chữ số đến email trước khi hoàn tất đăng ký |
| Rate limiting | Giới hạn 10 lần thử mỗi IP trong 1 phút |
| Số dư khởi tạo | 1.000.000 VNĐ |
| Số tài khoản | Tự động sinh ngẫu nhiên, duy nhất |

### 2.2 Đăng nhập & Xác thực đa lớp

Quy trình đăng nhập gồm **3 bước xác thực tuần tự**:

```
Bước 1: Email + Mật khẩu (bcrypt)
    ↓ (đúng)
Bước 2: Mã OTP gửi qua Email (6 số, hiệu lực 5 phút)
    ↓ (đúng)
Bước 3: Mã TOTP từ ứng dụng (nếu đã bật MFA)
    ↓ (đúng)
✅ Đăng nhập thành công → Tạo phiên (session)
```

**Cơ chế bảo vệ đăng nhập:**
- **Khóa tài khoản tạm thời:** Sau 5 lần đăng nhập sai liên tiếp → khóa 15 phút
- **Rate limiting theo IP:** Tối đa 10 lần thử / phút / IP
- **Ghi log bảo mật:** Mọi lần đăng nhập (thành công/thất bại) đều được ghi vào nhật ký

### 2.3 Xác thực hai yếu tố (MFA/2FA TOTP)

- Thiết lập: Người dùng kích hoạt MFA từ Dashboard → vào trang `/mfa`
- **Quét mã QR** bằng ứng dụng xác thực (Google Authenticator, Authy, Microsoft Authenticator)
- Sau khi bật, mỗi lần đăng nhập yêu cầu mã 6 chữ số từ ứng dụng
- **Giao dịch lớn** (≥ 5.000.000 VNĐ) bắt buộc nhập mã TOTP dù đã đăng nhập
- Giao thức: **TOTP (RFC 6238)**, cửa sổ thời gian 30 giây

### 2.4 Dashboard – Trang chính

Sau khi đăng nhập thành công, người dùng được chuyển đến Dashboard với các chức năng:

| Chức năng | Mô tả |
|---|---|
| **Xem số dư** | Hiển thị số dư tài khoản hiện tại |
| **Thông tin tài khoản** | Số tài khoản, tên chủ tài khoản, email |
| **Lần đăng nhập trước** | Thời gian, IP, thiết bị đăng nhập lần gần nhất |
| **Chuyển khoản nhanh** | Form chuyển tiền (nhập trực tiếp hoặc từ danh bạ) |
| **Danh bạ thụ hưởng** | Quản lý danh sách người nhận thường xuyên |
| **Lịch sử giao dịch** | Xem và lọc (Nhận vào / Chuyển đi), xuất CSV |
| **Thông báo** | Nhận thông báo nhận/chuyển tiền, bật/tắt 2FA |

### 2.5 Chuyển khoản

- **Chuyển khoản thường:** Nhập số tài khoản, số tiền, nội dung
- **Chuyển khoản từ danh bạ:** Chọn nhanh người nhận đã lưu
- **Tra cứu tài khoản:** API `/api/lookup-account` để xác minh số tài khoản trước khi chuyển
- **Bảo mật giao dịch lớn:** Giao dịch ≥ 5.000.000 VNĐ → bắt buộc nhập mã 2FA (TOTP)
- **Ghi log:** Mọi giao dịch được ghi vào bảng `transactions` và `security_log`
- **Thông báo:** Cả người gửi lẫn người nhận đều nhận thông báo tự động

### 2.6 Danh bạ thụ hưởng

- Thêm người thụ hưởng: Lưu **số tài khoản** + **tên gợi nhớ** (+ tên ngân hàng)
- Danh sách: Quản lý, xóa người thụ hưởng
- Chuyển nhanh: Chọn trực tiếp từ danh bạ để chuyển khoản

### 2.7 Lịch sử giao dịch

- Lọc theo loại: **Nhận vào** / **Chuyển đi** / **Tất cả**
- Hiển thị: Thời gian, số tiền, người gửi/nhận, nội dung
- **Xuất CSV:** Tải về file CSV toàn bộ lịch sử giao dịch

### 2.8 Quản lý thẻ (Cards)

- Phát hành thẻ ảo (virtual card)
- Số thẻ hiển thị dạng che (masked): `**** **** **** 1234`
- Trạng thái thẻ: Hoạt động / Khóa
- Hạn mức hàng ngày: Mặc định 50.000.000 VNĐ
- Thông tin hết hạn (tháng/năm)

### 2.9 Tiết kiệm có kỳ hạn (Term Deposits)

- Gửi tiết kiệm với kỳ hạn tùy chọn (tháng)
- Lãi suất áp dụng theo kỳ hạn
- Tính tiền lãi tự động
- Trạng thái: Đang hoạt động / Đáo hạn
- Ngày bắt đầu và ngày đáo hạn

### 2.10 Mục tiêu tiết kiệm (Savings Goals)

- Tạo mục tiêu tiết kiệm với **tên**, **số tiền mục tiêu**, **hạn chót**
- Theo dõi tiến độ: Số tiền hiện tại / Mục tiêu
- Quản lý nhiều mục tiêu song song

### 2.11 Chuyển khoản định kỳ (Scheduled Transfers)

- Lên lịch chuyển khoản tự động
- Tần suất: Hàng ngày / tuần / tháng
- Quản lý: Bật / tắt / xóa lịch
- Theo dõi: Thời gian chạy gần nhất, lần chạy kế tiếp

### 2.12 Thanh toán hóa đơn (Bills)

Thanh toán các dịch vụ tiện ích với nhà cung cấp có sẵn:

| Mã | Nhà cung cấp | Hạn mức |
|---|---|---|
| EVN | Điện lực (EVN) | 20.000 – 50.000.000 VNĐ |
| WATER | Nước | 10.000 – 5.000.000 VNĐ |
| INTERNET | Internet (VNPT/FPT) | 50.000 – 5.000.000 VNĐ |
| VIETTEL | Điện thoại Viettel | 10.000 – 5.000.000 VNĐ |
| VINAPHONE | Điện thoại Vinaphone | 10.000 – 5.000.000 VNĐ |
| MOBIFONE | Điện thoại Mobifone | 10.000 – 5.000.000 VNĐ |

### 2.13 Tỷ giá (Rates)

- Xem tỷ giá ngoại tệ / lãi suất tham khảo

### 2.14 Hạn mức giao dịch (Limits)

- **Hạn mức chuyển khoản hàng ngày** (daily transfer limit)
- **Hạn mức mỗi giao dịch** (per-transaction limit)
- Cấu hình bởi người dùng hoặc hệ thống

### 2.15 Thông báo (Notifications)

- Nhận thông báo tự động khi: Nhận tiền, chuyển tiền, bật/tắt 2FA
- Phân loại: `info`, `warning`, `success`, ...
- Đánh dấu đã đọc (`read_at`)
- API quản lý: Xem danh sách, đánh dấu đã đọc

### 2.16 Hồ sơ & Đổi mật khẩu

- Xem thông tin hồ sơ cá nhân
- **Đổi mật khẩu:** Yêu cầu nhập mật khẩu hiện tại + mật khẩu mới
- Chính sách mật khẩu mới tuân theo cùng quy tắc đăng ký

### 2.17 Nhật ký bảo mật (Security Log)

Ghi lại toàn bộ các sự kiện bảo mật:
- Đăng nhập (thành công / thất bại)
- Bật / tắt 2FA
- Đổi mật khẩu
- Chuyển khoản
- Xác thực step-up
- Chi tiết: Thời gian, hành động, IP, thiết bị, kết quả

### 2.18 Trang quản trị (Admin)

- **Phân quyền:** Chỉ tài khoản có `role = 'admin'` mới truy cập
- Xem danh sách tất cả người dùng trong hệ thống
- Endpoint: `/admin`, API: `/api/admin`

---

## 3. Hệ thống bảo mật

### 3.1 Mô hình Zero Trust

Hệ thống áp dụng nguyên tắc **Zero Trust** – "Không tin cậy bất kỳ ai":

| Nguyên tắc | Triển khai |
|---|---|
| **Session server-side** | Phiên lưu trên server (cookie HttpOnly), timeout 15 phút (sliding) |
| **Bắt buộc MFA** | Đăng nhập (OTP email + TOTP), Chuyển tiền ≥ 5 triệu (TOTP), Đổi mật khẩu |
| **Step-up Authentication** | IP lạ hoặc thiết bị mới → yêu cầu xác thực lại bằng OTP email |
| **Least Privilege** | User thường không truy cập Admin; phân quyền theo role |
| **Không tin client** | Mọi API lấy `userId` từ session (cookie), không dùng dữ liệu từ client |

### 3.2 Step-up Authentication

Khi phát hiện **IP mới** hoặc **thiết bị mới** (User-Agent khác so với phiên trước):
1. Hệ thống gửi mã OTP đến email: `POST /api/auth/send-step-up-otp`
2. Người dùng nhập mã xác thực: `POST /api/auth/verify-step-up`
3. Sau khi xác thực → cho phép thực hiện hành động nhạy cảm

### 3.3 Rate Limiting & Brute-force Protection

```
Cơ chế bảo vệ:
┌────────────────────────────────┬──────────────────┐
│ Rate limiting theo IP          │ 10 lần / phút    │
│ Khóa tài khoản sau N lần sai  │ 5 lần → khóa     │
│ Thời gian khóa                │ 15 phút          │
│ Cửa sổ rate limit             │ 60 giây          │
└────────────────────────────────┴──────────────────┘
```

### 3.4 Mã hóa & Bảo mật dữ liệu

- **Mật khẩu:** Mã hóa bằng `bcryptjs` (hash + salt)
- **Session ID:** Cookie HttpOnly, không truy cập từ JavaScript
- **OTP Email:** Có thời hạn 5 phút, mã 6 chữ số ngẫu nhiên
- **TOTP:** Chuẩn RFC 6238, bí mật MFA lưu trong database

### 3.5 Phát hiện IP & Thiết bị

- Hỗ trợ header: `X-Forwarded-For`, `X-Real-IP`, `CF-Connecting-IP`, `True-Client-IP`
- Phân tích User-Agent: Nhận diện trình duyệt (Chrome, Firefox, Edge, Safari, Opera) và hệ điều hành (Windows, macOS, Linux, Android, iOS)
- Custom server (`server.js`) tự động thêm IP từ `req.socket.remoteAddress` khi chạy local

---

## 4. Cơ sở dữ liệu

### 4.1 Danh sách bảng (SQLite)

Hệ thống sử dụng **13 bảng dữ liệu**:

| STT | Tên bảng | Mô tả |
|---|---|---|
| 1 | `users` | Thông tin người dùng, tài khoản, MFA, role |
| 2 | `sessions` | Phiên đăng nhập (server-side) |
| 3 | `transactions` | Lịch sử giao dịch chuyển khoản |
| 4 | `security_log` | Nhật ký sự kiện bảo mật |
| 5 | `beneficiaries` | Danh bạ thụ hưởng |
| 6 | `notifications` | Thông báo hệ thống cho người dùng |
| 7 | `email_otp` | Mã OTP gửi qua email |
| 8 | `pending_registrations` | Đăng ký chờ xác thực email |
| 9 | `system_settings` | Cài đặt hệ thống (key-value) |
| 10 | `face_enrollments` | Dữ liệu nhận diện khuôn mặt |
| 11 | `term_deposits` | Tiết kiệm có kỳ hạn |
| 12 | `savings_goals` | Mục tiêu tiết kiệm |
| 13 | `scheduled_transfers` | Chuyển khoản định kỳ |
| 14 | `cards` | Thẻ ngân hàng (ảo) |
| 15 | `user_limits` | Hạn mức giao dịch của người dùng |
| 16 | `bill_providers` | Nhà cung cấp dịch vụ thanh toán hóa đơn |

### 4.2 Sơ đồ quan hệ chính

```
users (1) ──→ (N) sessions
users (1) ──→ (N) transactions
users (1) ──→ (N) security_log
users (1) ──→ (N) beneficiaries
users (1) ──→ (N) notifications
users (1) ──→ (N) email_otp
users (1) ──→ (1) face_enrollments
users (1) ──→ (N) term_deposits
users (1) ──→ (N) savings_goals
users (1) ──→ (N) scheduled_transfers
users (1) ──→ (N) cards
users (1) ──→ (1) user_limits
```

---

## 5. API Routes

Hệ thống có **19 nhóm API REST**:

| STT | Endpoint | Chức năng |
|---|---|---|
| 1 | `/api/auth/*` | Đăng nhập, đăng ký, đăng xuất, OTP email, step-up, xác thực |
| 2 | `/api/mfa/*` | Thiết lập / xác minh / bật-tắt MFA TOTP |
| 3 | `/api/transfer` | Chuyển khoản |
| 4 | `/api/transactions` | Lịch sử giao dịch |
| 5 | `/api/beneficiaries` | Quản lý danh bạ thụ hưởng |
| 6 | `/api/notifications` | Quản lý thông báo |
| 7 | `/api/security-log` | Nhật ký bảo mật |
| 8 | `/api/password-change` | Đổi mật khẩu |
| 9 | `/api/user` | Thông tin người dùng hiện tại |
| 10 | `/api/lookup-account` | Tra cứu tài khoản theo số TK |
| 11 | `/api/cards` | Quản lý thẻ |
| 12 | `/api/bills` | Thanh toán hóa đơn |
| 13 | `/api/rates` | Tỷ giá / lãi suất |
| 14 | `/api/limits` | Hạn mức giao dịch |
| 15 | `/api/term-deposits` | Tiết kiệm có kỳ hạn |
| 16 | `/api/savings-goals` | Mục tiêu tiết kiệm |
| 17 | `/api/scheduled-transfers` | Chuyển khoản định kỳ |
| 18 | `/api/settings` | Cài đặt hệ thống |
| 19 | `/api/admin` | Quản trị viên |

---

## 6. Luồng sử dụng chính

### 6.1 Đăng ký & Đăng nhập

```
[Người dùng] → Đăng ký (email, tên, mật khẩu)
    → Nhập OTP từ email → Tạo tài khoản thành công
    → Đăng nhập (email + mật khẩu)
    → Nhập OTP email (bước 2)
    → Nhập mã TOTP (bước 3, nếu đã bật)
    → Vào Dashboard ✅
```

### 6.2 Chuyển khoản

```
[Dashboard] → Nhập số TK người nhận (hoặc chọn từ danh bạ)
    → Nhập số tiền + nội dung
    → Nếu ≥ 5.000.000 VNĐ → Nhập mã 2FA
    → Xác nhận → Chuyển khoản thành công
    → Thông báo đến cả người gửi & người nhận
```

### 6.3 Thiết lập MFA

```
[Dashboard] → Bảo mật 2FA → Trang /mfa
    → Hiển thị mã QR
    → Quét bằng Google Authenticator / Authy
    → Nhập mã 6 số để xác nhận
    → MFA được bật ✅
```

---

## 7. Hướng dẫn triển khai

### 7.1 Cài đặt & Chạy

```bash
# Cài đặt dependencies
npm install

# Chạy môi trường phát triển
npm run dev

# Truy cập
http://localhost:3000
```

### 7.2 Cấu hình gửi OTP email (tùy chọn)

Tạo file `.env.local` trong thư mục gốc:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=app-password
SMTP_FROM=Zero Bank <noreply@yourdomain.com>
```

> **Lưu ý:** Nếu không cấu hình SMTP, mã OTP sẽ hiển thị trong console và trên màn hình đăng nhập (chế độ dev).

### 7.3 Tạo tài khoản Admin

Trong thư mục `data/`, mở database SQLite và chạy:

```sql
UPDATE users SET role='admin' WHERE email='your@email.com';
```

---

## 8. Tổng kết

**Zero Bank** là một hệ thống Web Banking giả lập hoàn chỉnh với:

- ✅ **18+ chức năng nghiệp vụ** từ cơ bản đến nâng cao
- ✅ **Bảo mật đa lớp** theo mô hình Zero Trust
- ✅ **MFA/2FA TOTP** tương thích các ứng dụng xác thực phổ biến
- ✅ **OTP qua email** cho xác thực đăng nhập và step-up
- ✅ **16 bảng dữ liệu** với hệ thống index tối ưu
- ✅ **19 nhóm API RESTful** phục vụ toàn bộ chức năng
- ✅ **Nhật ký bảo mật** chi tiết cho mọi hoạt động nhạy cảm
- ✅ **Step-up Authentication** khi phát hiện IP/thiết bị lạ
- ✅ **Rate limiting** và **khóa tài khoản tạm thời** chống brute-force

---

*Báo cáo được tạo tự động dựa trên phân tích mã nguồn dự án Zero Bank.*
