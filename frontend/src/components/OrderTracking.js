"use client";

import { useEffect, useState } from "react";
import { MapPin, Search, PackageCheck } from "lucide-react";
import { api, friendlyError } from "@/lib/api";
import Notice from "./Notice";

const stages = ["PROCESSING", "PACKED", "READY_TO_SERVE", "SHIPPED", "DELIVERED"];

function statusIndex(status) {
  const value = String(status || "").toLowerCase();
  if (value.includes("deliver")) return 4;
  if (value.includes("ship") || value.includes("transit")) return 3;
  if (value.includes("ready")) return 2;
  if (value.includes("pack")) return 1;
  return 0;
}

export default function OrderTracking({ initialOrderNo = "" }) {
  const [orderNo, setOrderNo] = useState(initialOrderNo);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!initialOrderNo) return undefined;
    lookup(initialOrderNo);
    const timer = window.setInterval(() => lookup(initialOrderNo, true), 30000);
    return () => window.clearInterval(timer);
  }, [initialOrderNo]);

  async function lookup(value, quiet = false) {
    if (!value) return;
    if (!quiet) {
      setBusy(true);
      setError("");
      setOrder(null);
    }
    try {
      const result = await api(`/orders/track/${encodeURIComponent(value.trim())}`);
      setOrder(result?.order || result);
    } catch (e) {
      if (!quiet) setError(friendlyError(e));
    } finally {
      if (!quiet) setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (orderNo.trim()) window.location.href = `/track/${encodeURIComponent(orderNo.trim())}`;
  }

  const status = order?.order_status || order?.status || "Placed";
  const current = statusIndex(status);
  const displayedNumber = order?.order_number || orderNo;

  return <main className="page-bg"><div className="shell" style={{ maxWidth: 760 }}>
    <div style={{ textAlign: "center", padding: "20px 0 25px" }}><div className="feature-icon" style={{ margin: "0 auto 15px" }}><MapPin size={22} /></div><span className="eyebrow">A little peace of mind</span><h1 className="page-title" style={{ marginTop: 9 }}>Track your order.</h1><p className="page-subtitle">Enter the order number you received at checkout.</p></div>
    <form className="card" onSubmit={submit}><label className="form-label" htmlFor="orderNo">Order number</label><div style={{ display: "flex", gap: 10 }}><input className="field" id="orderNo" required value={orderNo} onChange={(e) => setOrderNo(e.target.value)} placeholder="e.g. TS-10482" /><button className="button button-primary" disabled={busy}>{busy ? "Looking…" : <><Search size={16} /> Track</>}</button></div><Notice>{error}</Notice></form>
    {order && <section className="card" style={{ marginTop: 20 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start" }}><div><span className="eyebrow">Order {displayedNumber}</span><h2 style={{ margin: "8px 0 0", fontSize: 22 }}>{String(status).replace(/_/g, " ")}</h2></div><span className="feature-icon" style={{ margin: 0 }}><PackageCheck size={20} /></span></div>
      <div className="status-steps">{stages.map((stage, index) => <div key={stage} className={`status-step ${index <= current ? "done" : ""}`} />)}</div>
      <div className="status-labels">{stages.map((stage) => <span key={stage}>{stage.replace(/_/g, " ")}</span>)}</div>
      {order.payment_status && <p className="field-hint">Payment status: <strong>{String(order.payment_status).replace(/_/g, " ")}</strong></p>}
      <Notice type="info">Order and payment status are shown as returned by the backend. Online payment status is updated by the payment webhook.</Notice>
      {order.message && <p className="page-subtitle">{order.message}</p>}
    </section>}
  </div></main>;
}
