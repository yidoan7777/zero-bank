/**
 * Custom server để lấy IP thật từ socket khi chạy local (next dev).
 * Khi không có header X-Forwarded-For, tự thêm từ req.socket.remoteAddress.
 */
const { createServer } = require("http");
const { parse } = require("url");
const next = require("next");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  createServer((req, res) => {
    const parsedUrl = parse(req.url, true);
    // Luôn ưu tiên IP thật: nếu chưa có proxy header thì dùng remoteAddress
    if (!req.headers["x-forwarded-for"]) {
      const remote = req.socket?.remoteAddress || "";
      req.headers["x-forwarded-for"] = remote;
    }
    handle(req, res, parsedUrl);
  }).listen(3000, "0.0.0.0", () => {
    console.log("> Zero Bank: http://localhost:3000");
    console.log("> Để lấy IP thật từ thiết bị khác: truy cập http://<IP-máy-này>:3000 (vd: http://192.168.1.x:3000)");
  });
});
