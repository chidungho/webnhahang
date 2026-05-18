// API lấy danh sách coupon hiển thị trong popup
import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import promosData from "@/data/promos.json";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function normalizePopupGradient(rawGradient?: string | null): string {
  if (!rawGradient) {
    return "linear-gradient(135deg, #dc2626 0%, #f97316 100%)";
  }

  if (rawGradient.includes("linear-gradient")) {
    return rawGradient;
  }

  const trimmed = rawGradient.trim();

  if (trimmed === "from-red-500 to-orange-500") {
    return "linear-gradient(135deg, #ef4444 0%, #f97316 100%)";
  }

  if (trimmed === "from-amber-500 to-red-500") {
    return "linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)";
  }

  return "linear-gradient(135deg, #dc2626 0%, #f97316 100%)";
}

function getFallbackPopupCoupons() {
  return (promosData as any[]).slice(0, 3).map((promo, index) => ({
    id: index + 1,
    code: String(promo.code || "").toUpperCase(),
    description: promo.description || null,
    discount_type: promo.discountType === "fixed" ? "fixed" : "percentage",
    discount_value: Number(promo.discountValue || 0),
    min_order_amount: Number(promo.minOrderValue || 0),
    max_discount_amount:
      promo.maxDiscount === undefined || promo.maxDiscount === null
        ? null
        : Number(promo.maxDiscount),
    popup_badge: index === 0 ? "Hot" : index === 1 ? "Uu dai" : "Deal",
    popup_gradient: normalizePopupGradient(null),
    popup_priority: index + 1,
  }));
}

export async function GET() {
  try {
    const db = await getDb();
    const coupons = await db
      .collection("coupons")
      .find(
        {
          is_active: true,
          show_in_popup: true,
          $or: [{ valid_until: null }, { valid_until: { $gt: new Date() } }],
        },
        {
          projection: {
            _id: 0,
            id: 1,
            code: 1,
            description: 1,
            discount_type: 1,
            discount_value: 1,
            min_order_amount: 1,
            max_discount_amount: 1,
            popup_badge: 1,
            popup_gradient: 1,
            popup_priority: 1,
          },
        }
      )
      .sort({ popup_priority: 1, created_at: -1 })
      .limit(5)
      .toArray();

    const normalizedCoupons = coupons.map((coupon: any) => ({
      ...coupon,
      popup_gradient: normalizePopupGradient(coupon.popup_gradient),
    }));

    if (normalizedCoupons.length === 0) {
      const hasCoupons = (await db.collection("coupons").estimatedDocumentCount()) > 0;
      if (!hasCoupons) {
        return NextResponse.json({
          success: true,
          data: getFallbackPopupCoupons(),
          fallback: true,
          warning: "Cơ sở dữ liệu chưa có mã giảm giá, đang dùng dữ liệu dự phòng",
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: normalizedCoupons,
    });
  } catch (error: any) {
    console.error("Popup Coupons GET Error:", error);

    return NextResponse.json(
      {
        success: true,
        data: getFallbackPopupCoupons(),
        fallback: true,
        warning: "Không thể kết nối cơ sở dữ liệu, đang dùng dữ liệu dự phòng",
      },
      { status: 200 }
    );
  }
}
