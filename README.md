# Zero Bank - Web Banking với MFA/2FA TOTP

Hệ thống Web Banking giả lập tích hợp **Xác thực Đa yếu tố (MFA/2FA)** dựa trên **TOTP** (Time-based One-Time Password) nguồn mở, nâng cao an toàn thông tin và phòng chống tấn công đánh cắp tài khoản.

## 🔐 Tính năng bảo mật

- **Đăng ký / Đăng nhập** với email và mật khẩu (bcrypt)
- **Chính sách mật khẩu mạnh**: 8+ ký tự, chữ hoa, thường, số, ký tự đặc biệt
- **Rate limiting**: Giới hạn số lần thử đăng nhập/đăng ký theo IP (1 phút)
- **Khóa tài khoản tạm thời**: Sau 5 lần đăng nhập sai → khóa 15 phút
- **MFA/2FA TOTP** - tương thích Google Authenticator, Authy
- **QR Code** để thiết lập MFA nhanh chóng
- **OTP qua email khi đăng nhập**: Sau khi nhập đúng mật khẩu, hệ thống gửi mã 6 chữ số đến email (hiệu lực 5 phút). Cấu hình SMTP qua biến môi trường (xem bên dưới).
- **Xác thực hai bước** khi đăng nhập: OTP email → (nếu bật) MFA TOTP
- **Mã BIN chuyển khoản**: Mọi giao dịch cần mã BIN (6 số, thiết lập tại Hồ sơ → Mã BIN).
- **Chuyển ≥ 5.000.000 VNĐ**: Bắt buộc BIN + OTP email + mã 2FA (TOTP app).
- **Nhật ký bảo mật**: Ghi log đăng nhập, 2FA, đổi mật khẩu, chuyển khoản, step-up
- **Cảnh báo email**: Gửi email khi đăng nhập từ thiết bị/IP mới; khi đăng nhập sai mật khẩu (kèm số lần còn lại trước khi khóa); khi tài khoản bị khóa tạm thời (sau 5 lần sai). Dùng chung cấu hình SMTP với OTP.
- **Đổi mật khẩu** trong Hồ sơ (yêu cầu mật khẩu hiện tại)

### 🛡 Zero Trust (áp dụng trong phiên bản hiện tại)

- **Session server-side**: Phiên đăng nhập lưu trên server (cookie HttpOnly), **timeout 15 phút** (sliding).
- **Bắt buộc MFA khi**: Đăng nhập (OTP email + TOTP nếu bật), Chuyển tiền (TOTP cho giao dịch ≥ 5 triệu), Thay đổi thông tin (đổi mật khẩu yêu cầu xác thực lại nếu IP/thiết bị thay đổi).
- **Step-up Authentication**: Khi **IP lạ** hoặc **thiết bị mới** (User-Agent khác), hành động nhạy cảm (chuyển tiền, đổi mật khẩu) yêu cầu xác thực lại (OTP email). Gọi `/api/auth/send-step-up-otp` rồi `/api/auth/verify-step-up` với mã OTP.
- **Least Privilege**: User thường không truy cập được **Admin** (`/admin`). Chỉ tài khoản có `role = 'admin'` mới xem được danh sách người dùng.
- **Không tin client**: Mọi API bảo vệ lấy `userId` từ session (cookie), không dùng `userId` gửi từ client.

**Tạo tài khoản admin** (sau khi có user): trong thư mục `data/`, mở DB và chạy:  
`UPDATE users SET role='admin' WHERE email='your@email.com';`

### Lấy địa chỉ IP thật

Ứng dụng dùng **custom server** (`node server.js`) khi chạy `npm run dev`: nếu chưa có header **X-Forwarded-For**, server tự thêm IP từ `req.socket.remoteAddress`. Server lắng nghe trên **0.0.0.0** để nhận kết nối từ thiết bị khác trong mạng.

- **Localhost:** Khi truy cập `http://localhost:3000`, IP là `::1` (hiển thị "Localhost").
- **Thiết bị khác:** Để lấy IP thật, từ điện thoại hoặc máy khác truy cập `http://<IP-máy-chạy-server>:3000` (vd: `http://192.168.1.10:3000`).

**Header ưu tiên:** X-Forwarded-For → X-Real-IP → CF-Connecting-IP → True-Client-IP. Hỗ trợ IPv4, IPv6, dạng `for=ip`, dấu ngoặc `[::1]`, cổng `ip:port`.

**Production (có proxy):** Cấu hình Nginx/Apache truyền IP client:

- **Nginx** (trong `location`):
  ```nginx
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Real-IP $remote_addr;
  ```
- **Apache** (mod_proxy): bật `ProxyPreserveHost` và module headers, hoặc dùng `RequestHeader set X-Forwarded-For %{REMOTE_ADDR}s`.

Sau khi cấu hình, nhật ký đăng nhập và thông báo "thiết bị/IP mới" sẽ hiển thị đúng IP client.

## 🛠 Công nghệ

- **Next.js 14** (App Router)
- **TypeScript**
- **otplib** - thư viện TOTP RFC 6238
- **bcryptjs** - mã hóa mật khẩu
- **better-sqlite3** - cơ sở dữ liệu (SQLite)
- **nodemailer** - gửi OTP qua email
- **Tailwind CSS** - giao diện

## 🚀 Chạy dự án

```bash
npm install
npm run dev
```

Truy cập: http://localhost:3000

### Gửi OTP qua email (tùy chọn)

Nếu **không** cấu hình SMTP, mã OTP sẽ in ra console và (trong dev) hiển thị trên màn hình đăng nhập.

**Hướng dẫn chi tiết:** xem file **[HUONG-DAN-SETUP-OTP-EMAIL.md](./HUONG-DAN-SETUP-OTP-EMAIL.md)** – gồm cấu hình Gmail, Outlook, Yahoo, SendGrid, Brevo, Mailgun và xử lý lỗi.

Cấu hình nhanh (Gmail): tạo `.env.local` với:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=app-password
SMTP_FROM=Zero Bank <noreply@yourdomain.com>
```

## ✨ Tính năng nghiệp vụ

- **Dashboard**: Số dư, thông tin tài khoản, lần đăng nhập trước
- **Danh bạ thụ hưởng**: Lưu số TK + tên gợi nhớ, chuyển nhanh từ danh bạ
- **Chuyển khoản**: Có hoặc không qua danh bạ; giao dịch ≥ 5M yêu cầu mã 2FA
- **Lịch sử giao dịch**: Lọc theo Nhận vào / Chuyển đi, **Xuất CSV**
- **Thông báo**: Nhận tiền, chuyển tiền, bật/tắt 2FA; đánh dấu đã đọc
- **Hồ sơ & Bảo mật**: Đổi mật khẩu, xem **Nhật ký bảo mật** (security log)

## Luồng sử dụng

1. **Đăng ký** → Mật khẩu đủ mạnh (thanh độ mạnh hiển thị), tạo tài khoản (số dư: 1,000,000 VNĐ)
2. **Đăng nhập** → Email + mật khẩu → Nhập mã OTP gửi đến email → (nếu bật) mã 2FA app
3. **Thiết lập MFA** (Dashboard → Bảo mật 2FA) → Quét QR bằng Google Authenticator
4. **Đăng xuất và đăng nhập lại** → Nhập mã 6 chữ số từ app
5. **Chuyển khoản** → Chọn từ danh bạ hoặc nhập số TK; nếu ≥ 5.000.000 VNĐ → nhập mã 2FA
6. **Hồ sơ** → Đổi mật khẩu, xem nhật ký bảo mật

## Cấu trúc thư mục

```
src/
├── app/
│   ├── api/          # API routes (auth, MFA, transfer, transactions)
│   ├── dashboard/    # Trang dashboard
│   ├── login/        # Đăng nhập
│   ├── register/     # Đăng ký
│   └── mfa/          # Thiết lập MFA
├── components/       # AuthProvider
└── lib/              # db, auth, mfa
```
