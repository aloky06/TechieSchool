"use client";

import { useParams } from "next/navigation";
import OrderTracking from "@/components/OrderTracking";

export default function TrackOrderPage() {
  const params = useParams();
  const orderNo = Array.isArray(params.orderNo) ? params.orderNo[0] : params.orderNo;
  return <OrderTracking initialOrderNo={orderNo || ""} />;
}
