"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import OrderTracking from "@/components/OrderTracking";

function TrackEntry() {
  const search = useSearchParams();
  return <OrderTracking initialOrderNo={search.get("orderNo") || ""} />;
}

export default function TrackPage() {
  return <Suspense fallback={<main className="page-bg"><div className="shell empty-state">Loading order tracker…</div></main>}><TrackEntry /></Suspense>;
}
