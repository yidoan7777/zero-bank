import { NextResponse } from "next/server";

// Tỷ giá tham khảo (mock - có thể thay bằng API thật sau)
const MOCK_RATES = [
  { code: "USD", name: "Đô la Mỹ", buy: 24500, sell: 24650, transfer: 24600 },
  { code: "EUR", name: "Euro", buy: 26500, sell: 26700, transfer: 26600 },
  { code: "GBP", name: "Bảng Anh", buy: 31200, sell: 31400, transfer: 31300 },
  { code: "JPY", name: "Yên Nhật", buy: 165, sell: 168, transfer: 166 },
  { code: "CNY", name: "Nhân dân tệ", buy: 3380, sell: 3480, transfer: 3430 },
];

export async function GET() {
  return NextResponse.json({
    updatedAt: new Date().toISOString(),
    note: "Tỷ giá tham khảo, chỉ mang tính minh họa.",
    rates: MOCK_RATES,
  });
}
