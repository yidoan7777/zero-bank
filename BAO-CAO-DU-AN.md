# BÁO CÁO DỰ ÁN – ZERO BANK

**Hệ thống Web Banking giả lập với MFA/2FA và mô hình Zero Trust**

---

## 1. TỔNG QUAN DỰ ÁN

### 1.1 Mục tiêu
- Xây dựng ứng dụng web banking mô phỏng với **xác thực đa yếu tố (MFA/2FA)** và **giới hạn truy cập** theo hướng **Zero Trust**.
- Minh họa: *Zero Trust models and how limiting access can strengthen cybersecurity*.

### 1.2 Phạm vi
- Đăng ký / đăng nhập có bảo mật (mật khẩu mạnh, OTP email, TOTP).
- Chuyển khoản có xác thực (mã BIN; giao dịch lớn: BIN + OTP email + 2FA).
- Quản lý phiên & thiết bị, nhật ký bảo mật, cảnh báo email.
- Công nghệ: Next.js 14, TypeScript, SQLite, Tailwind CSS.

---

## 2. CÔNG NGHỆ VÀ THƯ VIỆN SỬ DỤNG

| Thành phần | Công nghệ / Thư viện | Phiên bản / Ghi chú |
|------------|----------------------|----------------------|
| Framework | Next.js (App Router) | 14.x |
| Ngôn ngữ | TypeScript | 5.x |
| Cơ sở dữ liệu | better-sqlite3 | SQLite, file `data/banking.db` |
| Mã hóa mật khẩu | bcryptjs | cost 12 (đăng nhập), 10 (mã BIN) |
| TOTP (2FA) | otplib | RFC 6238, tương thích Google Authenticator |
| QR Code MFA | qrcode | Sinh QR để quét bằng app 2FA |
| Gửi email | nodemailer | OTP, cảnh báo bảo mật, OTP chuyển khoản |
| Giao diện | Tailwind CSS | Utility-first CSS |
| Runtime | Node.js | Custom server `server.js` cho dev (lấy IP client) |

---

## 3. THUẬT TOÁN VÀ CƠ CHẾ BẢO MẬT

### 3.1 Mã hóa mật khẩu – bcrypt
- **Thuật toán:** bcrypt (bcryptjs).
- **Cách dùng:**
  - **Mật khẩu đăng nhập:** `bcrypt.hash(password, 12)` khi đăng ký/đổi mật khẩu; `bcrypt.compare(password, hash)` khi đăng nhập.
  - **Mã BIN chuyển khoản:** `bcrypt.hash(bin, 10)` khi thiết lập/đổi BIN; `bcrypt.compare(bin, hash)` khi chuyển khoản.
- **Lý do:** Chống brute-force nhờ cost factor và salt tích hợp.

### 3.2 TOTP (Time-based One-Time Password) – RFC 6238
- **Thư viện:** otplib (`generateSecret`, `generate`, `verify`, `generateURI`).
- **Cách hoạt động:**
  - **Tạo secret:** `generateSecret()` – secret base32 dùng chung giữa server và app (Google Authenticator, Authy).
  - **Sinh mã 6 số:** `generate({ secret })` – mã thay đổi mỗi 30 giây theo thời gian.
  - **Xác thực:** `verify({ secret, token })` – kiểm tra mã người dùng nhập có khớp với secret và time window hay không.
- **Dùng cho:** Đăng nhập (nếu bật MFA), chuyển khoản ≥ 5.000.000 VNĐ, bật/tắt MFA.

### 3.3 OTP qua email
- **Sinh mã:** `Math.floor(100000 + Math.random() * 900000)` → chuỗi 6 chữ số.
- **Lưu trữ:** Bảng `email_otp` (đăng nhập) hoặc `transfer_otp` (chuyển khoản ≥ 5M), kèm `expires_at`.
- **Hiệu lực:** 5 phút (đăng nhập), 3 phút (OTP chuyển khoản).
- **Gửi mail:** nodemailer (SMTP); nếu không cấu hình SMTP thì in ra console / trả về `devOtp` trong response (môi trường dev).

### 3.4 Quản lý phiên (session)
- **ID phiên:** `crypto.randomBytes(24).toString("hex")` (48 ký tự hex).
- **Lưu trữ:** Bảng `sessions`: `id`, `user_id`, `expires_at`, `ip`, `user_agent`, `step_up_verified_at`, `client_public_ip`.
- **Cookie:** `zb_session=<id>; HttpOnly; SameSite=Lax`, không gửi `userId` từ client.
- **Thời hạn:** 15 phút, sliding – mỗi request hợp lệ gọi `touchSession()` để gia hạn.
- **Xác thực:** Mỗi API bảo vệ lấy `userId` từ session (cookie) qua `requireSession()`.

### 3.5 Rate limiting
- **Cơ chế:** In-memory `Map`: key = `login:${ip}` hoặc `register:${ip}`, value = `{ count, resetAt }`.
- **Tham số:** Cửa sổ 1 phút; tối đa 10 lần thử trong 1 phút → chặn (429).
- **Mục đích:** Giảm brute-force và spam đăng ký theo IP.

### 3.6 Khóa tài khoản tạm thời (account lockout)
- **Điều kiện:** Sau 5 lần đăng nhập sai mật khẩu liên tiếp.
- **Thời gian khóa:** 15 phút (`locked_until` trong bảng `users`).
- **Cập nhật:** `incrementLoginAttempts()` tăng `login_attempts`, khi ≥ 5 set `locked_until`; `resetLoginAttempts()` khi đăng nhập thành công.

### 3.7 Step-up authentication
- **Kích hoạt:** Khi IP hoặc User-Agent thay đổi so với phiên hiện tại (và chưa xác thực step-up trong 5 phút gần nhất).
- **Cách xử lý:** Gửi OTP qua email → user nhập OTP → gọi `/api/auth/verify-step-up` → cập nhật `step_up_verified_at`, `ip`, `user_agent` của session.
- **Hành động yêu cầu step-up:** Chuyển khoản, đổi mật khẩu (và các thao tác nhạy cảm tương tự).

### 3.8 Mã BIN chuyển khoản
- **Định dạng:** 6 chữ số, lưu dạng hash bcrypt (cost 10).
- **Thiết lập/đổi:** Hồ sơ → Mã BIN, yêu cầu mật khẩu hiện tại; API `POST /api/profile/transfer-bin`.
- **Sử dụng:** Mọi giao dịch chuyển khoản đều phải gửi `transferBin`; server so sánh với `transfer_bin_hash` bằng `bcrypt.compare`.

### 3.9 Lấy IP client và địa chỉ (geolocation)
- **IP:** Ưu tiên header `X-Forwarded-For`, `X-Real-IP`, `CF-Connecting-IP`, `True-Client-IP`; fallback `req.socket.remoteAddress`. Custom server (`server.js`) set `X-Forwarded-For` từ socket nếu chưa có.
- **IP công khai (hiển thị):** Client gọi api.ipify.org hoặc ipapi.co/json; gửi `publicIp` khi tạo session; lưu `client_public_ip`. Nếu không có thì dùng IP kết nối (nếu là public).
- **Vị trí (country, city):** API server gọi ip-api.com (hoặc ipapi.co) theo IP → hiển thị dạng "Vietnam (Da Nang)" trong Phiên & thiết bị.

### 3.10 Phân quyền (Least Privilege)
- **Role:** `user` (mặc định), `admin`.
- **Kiểm tra:** `isAdmin(userId)` đọc `users.role`; route `/admin` và API admin chỉ cho phép khi `role === 'admin'`.
- **API bảo vệ:** Luôn lấy `userId` từ session, không tin `userId` từ body/query.

---

## 4. CHỨC NĂNG NGHIỆP VỤ

| Chức năng | Mô tả ngắn |
|-----------|------------|
| Đăng ký | Email, mật khẩu mạnh, họ tên → OTP email → tạo user, số TK tự sinh, số dư mặc định 1.000.000 VNĐ |
| Đăng nhập | Email + mật khẩu → OTP email → (nếu bật) MFA TOTP → tạo session |
| Dashboard | Số dư, thông tin tài khoản, danh bạ thụ hưởng, nút chuyển khoản, dịch vụ (kỳ hạn, tiết kiệm, thẻ, hóa đơn, tỷ giá, …) |
| Chuyển khoản | Số TK nhận, số tiền, nội dung; bắt buộc mã BIN; nếu ≥ 5.000.000 VNĐ: thêm OTP email + mã 2FA |
| Lịch sử giao dịch | Lọc theo nhận vào/chuyển đi, xuất CSV |
| Danh bạ thụ hưởng | Thêm/sử dụng số TK + tên gợi nhớ |
| Thông báo | Nhận tiền, chuyển tiền, bật/tắt 2FA, đăng nhập thiết bị mới; đánh dấu đã đọc |
| Hồ sơ | Đổi mật khẩu, thiết lập mã BIN, giới hạn giao dịch, nhật ký bảo mật, phiên & thiết bị |
| Phiên & thiết bị | Xem danh sách phiên (IP, vị trí, thiết bị, thời gian); đăng xuất từng phiên hoặc tất cả phiên khác |
| Admin | Trang `/admin` chỉ cho `role = 'admin'` (vd: xem danh sách user) |

---

## 5. CHỨC NĂNG BẢO MẬT VÀ ZERO TRUST

- **Không tin client:** Mọi API lấy `userId` từ session (cookie), không dùng dữ liệu client gửi để xác định chủ tài khoản.
- **Luôn xác thực:** Đăng nhập (mật khẩu + OTP email + TOTP nếu bật); chuyển khoản (BIN; giao dịch lớn thêm OTP email + TOTP).
- **Session ngắn hạn:** Timeout 15 phút (sliding), cookie HttpOnly.
- **Step-up:** IP/thiết bị thay đổi → yêu cầu OTP email cho thao tác nhạy cảm.
- **Least privilege:** User không truy cập admin; admin qua kiểm tra role.
- **Nhật ký bảo mật:** Ghi log đăng nhập, 2FA, đổi mật khẩu, chuyển khoản, step-up, BIN, revoke phiên (bảng `security_log`).
- **Cảnh báo email:** Đăng nhập thiết bị/IP mới; đăng nhập sai (số lần còn lại); tài khoản bị khóa (sau 5 lần sai).

---

## 6. CẤU TRÚC CƠ SỞ DỮ LIỆU (CHÍNH)

| Bảng | Mục đích chính |
|------|-----------------|
| users | id, email, password (bcrypt), full_name, account_number, balance, mfa_enabled, mfa_secret, last_login_*, login_attempts, locked_until, role, transfer_bin_hash, … |
| sessions | id, user_id, expires_at, ip, user_agent, step_up_verified_at, client_public_ip |
| transactions | from_user_id, to_user_id, amount, type, description |
| security_log | user_id, action, detail, success |
| email_otp | user_id, code, expires_at (OTP đăng nhập) |
| transfer_otp | user_id, code, expires_at, to_account_number, amount, description (OTP chuyển khoản ≥ 5M) |
| pending_registrations | email, password_hash, full_name, otp_code, expires_at (đăng ký chờ xác thực OTP) |
| beneficiaries | user_id, account_number, short_name, bank_name |
| notifications | user_id, title, message, type, read_at |
| user_limits | user_id, daily_transfer_limit, per_transaction_limit |

(Các bảng khác: term_deposits, savings_goals, scheduled_transfers, cards, bills, bill_providers, face_enrollments, … phục vụ nghiệp vụ mở rộng.)

---

## 7. API CHÍNH

| Nhóm | Method | Route (ví dụ) | Mô tả ngắn |
|------|--------|----------------|-------------|
| Auth | POST | /api/auth/login | Đăng nhập (email, password) → trả về requiresEmailOtp + tempToken |
| Auth | POST | /api/auth/verify-email-otp | Xác thực OTP email → tạo session hoặc yêu cầu MFA |
| Auth | POST | /api/auth/verify-mfa | Xác thực TOTP → tạo session |
| Auth | POST | /api/auth/send-step-up-otp | Gửi OTP step-up |
| Auth | POST | /api/auth/verify-step-up | Xác thực step-up, cập nhật session |
| Auth | POST | /api/auth/logout | Xóa session, xóa cookie |
| Auth | POST | /api/auth/register | Gửi OTP đăng ký |
| Auth | POST | /api/auth/register-verify-otp | Xác thực OTP đăng ký, tạo user |
| User | GET | /api/user | Thông tin user (từ session), có hasTransferBin |
| Profile | POST | /api/profile/transfer-bin | Thiết lập/đổi mã BIN (currentPassword, newBin) |
| Transfer | POST | /api/transfer/send-otp | Gửi OTP chuyển khoản (cho giao dịch ≥ 5M) |
| Transfer | POST | /api/transfer | Chuyển khoản (bắt buộc transferBin; ≥ 5M: transferOtp, mfaToken) |
| Sessions | GET | /api/sessions | Danh sách phiên (IP, vị trí, thiết bị, thời gian) |
| Sessions | DELETE | /api/sessions | Thu hồi một phiên (sessionId) |
| Sessions | POST | /api/sessions | Đăng xuất tất cả phiên khác |
| MFA | GET/POST | /api/mfa/setup, enable, disable | Thiết lập/bật/tắt TOTP |

---

## 8. LUỒNG XỬ LÝ CHÍNH

### 8.1 Đăng nhập
1. POST /api/auth/login (email, password) → rate limit, kiểm tra khóa, so sánh bcrypt.
2. Tạo OTP 6 số, lưu email_otp, gửi email (nodemailer) → trả về tempToken, requiresEmailOtp.
3. Client nhập OTP → POST /api/auth/verify-email-otp (tempToken, code, publicIp) → kiểm tra OTP, (option) phát hiện thiết bị/IP mới → log, thông báo, gửi email cảnh báo.
4. Nếu user bật MFA: trả về requiresMfa, client nhập TOTP → POST /api/auth/verify-mfa (tempToken, token, publicIp) → verify TOTP (otplib), tạo session, set cookie.

### 8.2 Chuyển khoản
1. User nhập TK nhận, số tiền, nội dung, **mã BIN**.
2. Nếu số tiền ≥ 5.000.000: gọi POST /api/transfer/send-otp → gửi OTP email, lưu transfer_otp; user nhập OTP + mã 2FA (TOTP).
3. POST /api/transfer (toAccountNumber, amount, description, transferBin, [transferOtp], [mfaToken]).
4. Server: requireSession → kiểm tra transferBin (bcrypt), nếu ≥ 5M kiểm tra transfer_otp và mfaToken (otplib) → trừ/cộng balance, ghi transactions, log, thông báo.

### 8.3 Phiên & thiết bị
- GET /api/sessions: đọc sessions của user_id từ session, với mỗi phiên gọi API geolocation (ip-api.com/ipapi.co) để lấy country, city → trả về danh sách kèm ipDisplay, location, isCurrent.
- DELETE /api/sessions (sessionId): chỉ xóa phiên thuộc user hiện tại.
- POST /api/sessions: xóa mọi phiên khác, giữ phiên hiện tại.

---

## 9. TÓM TẮT THUẬT TOÁN / KỸ THUẬT

- **Mã hóa:** bcrypt (mật khẩu, mã BIN).
- **Mã một lần theo thời gian:** TOTP (otplib, RFC 6238) cho 2FA.
- **OTP ngẫu nhiên:** Sinh 6 chữ số, lưu kèm thời hạn, gửi qua email (nodemailer).
- **Phiên:** ID ngẫu nhiên (crypto), lưu server, cookie HttpOnly, sliding 15 phút.
- **Chống lạm dụng:** Rate limit theo IP (Map, 1 phút / 10 lần); lockout 5 lần sai → 15 phút.
- **Step-up:** So sánh IP và User-Agent với session, OTP email để xác thực lại.
- **Địa chỉ:** IP từ header hoặc socket; geolocation qua ip-api.com/ipapi.co.
- **Phân quyền:** Role user/admin; kiểm tra trên server, không tin client.

---

*Báo cáo mô tả đầy đủ chức năng, thuật toán và công nghệ sử dụng trong dự án Zero Bank.*
