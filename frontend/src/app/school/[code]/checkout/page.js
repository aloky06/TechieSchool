"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { api, friendlyError } from "@/lib/api";
import Notice from "@/components/Notice";

function trackHref(orderNumber) {
  return `/track/${encodeURIComponent(orderNumber)}`;
}

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const { code } = useParams();
  const search = useSearchParams();
  const setId = search.get("setId") || search.get("bookSetId") || "";
  const [form, setForm] = useState({ studentName: "", deliveryAddress: "", city: "", state: "", pincode: "" });
  const [paymentMode, setPaymentMode] = useState("ONLINE");
  const [set, setSet] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [orderNo, setOrderNo] = useState("");
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [parent, setParent] = useState(null);
  const [studentId, setStudentId] = useState("");

  useEffect(() => {
    const studentKey = `school-checkout:${code}:${setId}`;
    let studentSelection = null;
    try { studentSelection = JSON.parse(window.sessionStorage.getItem(studentKey) || "null"); } catch { studentSelection = null; }
    if (!studentSelection?.studentId) {
      window.location.replace(`/school/${encodeURIComponent(code)}`);
      return;
    }
    setStudentId(String(studentSelection.studentId));
    setForm((current) => ({ ...current, studentName: studentSelection.studentName || "" }));
    const token = window.localStorage.getItem("techie_token");
    if (!token) {
      const next = `/school/${encodeURIComponent(code)}/checkout?setId=${encodeURIComponent(setId)}`;
      window.location.replace(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
    let user = null;
    try { user = JSON.parse(window.localStorage.getItem("techie_user") || "null"); } catch { user = null; }
    setParent(user);
    setAuthenticated(String(user?.role || "").toUpperCase() === "PARENT");
    setAuthChecked(true);
  }, [code, setId]);

  useEffect(() => {
    let active = true;
    async function loadSet() {
      try {
        const data = await api(`/schools/${encodeURIComponent(code)}/book-sets`);
        const list = Array.isArray(data) ? data : data?.bookSets || [];
        const found = list.find((item) => String(item.set_id) === String(setId));
        if (active) {
          setSet(found || null);
          if (!found) setError("The selected book set is not available for this school.");
        }
      } catch (e) { if (active) setError(friendlyError(e)); }
    }
    if (code && setId) loadSet();
    return () => { active = false; };
  }, [code, setId]);

  async function placeOrder(event) {
    event.preventDefault(); setError(""); setSuccess(""); setBusy(true);
    try {
      const result = await api("/orders", {
        method: "POST",
        body: { setId, studentId: Number(studentId), deliveryAddress: form.deliveryAddress, city: form.city, state: form.state, pincode: form.pincode, paymentMode },
      });
      window.sessionStorage.removeItem(`school-checkout:${code}:${setId}`);
      const order = result?.order;
      const orderNumber = order?.order_number;
      if (orderNumber) setOrderNo(orderNumber);
      if (paymentMode === "COD") {
        if (!orderNumber) {
          setSuccess("Order submitted. The service did not return an order number; contact your school or vendor for confirmation.");
          return;
        }
        window.location.href = trackHref(orderNumber);
        return;
      }

      const payment = result?.payment;
      if (!orderNumber || !payment?.keyId || !payment?.gatewayOrderId || !payment?.amount || !payment?.currency) {
        setSuccess(orderNumber
          ? "Your online order was created, but the service did not return complete payment credentials. Payment is not confirmed."
          : "The order service did not return payment details or an order number. Please contact your school or vendor before retrying.");
        return;
      }

      const ready = await loadRazorpay();
      if (!ready) {
        setError("Razorpay Checkout could not be loaded. Your order was created, but payment was not completed. You can track it below.");
        return;
      }
      const checkout = new window.Razorpay({
        key: payment.keyId,
        order_id: payment.gatewayOrderId,
        amount: payment.amount,
        currency: payment.currency,
        name: "Techie School",
        description: set?.set_title || "School book set",
        prefill: { name: form.studentName, contact: parent?.phone || parent?.phone_number || "" },
        handler: () => {
          setSuccess("Payment submitted. The backend webhook is authoritative for payment status.");
        },
        modal: {
          ondismiss: () => setSuccess("Checkout closed. Payment status will only change when confirmed by the backend webhook."),
        },
      });
      checkout.on("payment.failed", () => setError("Payment was not completed. Check the order status with your school or try again."));
      checkout.open();
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(false); }
  }

  if (!authChecked) return <main className="page-bg"><div className="shell empty-state">Checking your sign-in…</div></main>;
  if (!authenticated) return <main className="page-bg"><div className="shell narrow card"><Notice>You need a parent account to place this order.</Notice><Link className="button button-primary" href={`/login?next=${encodeURIComponent(`/school/${code}/checkout?setId=${setId}`)}`}>Sign in as a parent</Link></div></main>;

  return <main className="page-bg"><div className="shell" style={{ maxWidth: 850 }}>
    <Link href={`/school/${encodeURIComponent(code)}`} className="inline-link" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13 }}><ArrowLeft size={15} /> Back to book sets</Link>
    <h1 className="page-title" style={{ marginTop: 22 }}>Checkout</h1><p className="page-subtitle">Add student and delivery details, then choose your payment method.</p>
    <Notice>{error}</Notice><Notice type="success">{success}</Notice>
    {orderNo && <Link className="inline-link" href={trackHref(orderNo)}>Track this order</Link>}
    <div className="checkout-grid">
      <form className="card" onSubmit={placeOrder}>
        <h2 className="panel-title">Student & delivery details</h2>
        <div className="field-group"><label className="form-label" htmlFor="student-name">Selected student</label><input className="field" id="student-name" required value={form.studentName} readOnly /></div>
        <div className="field-group"><label className="form-label" htmlFor="address">Delivery address</label><input className="field" id="address" required value={form.deliveryAddress} onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })} /></div>
        <div className="feature-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))" }}>
          <div className="field-group"><label className="form-label" htmlFor="city">City</label><input className="field" id="city" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
          <div className="field-group"><label className="form-label" htmlFor="state">State</label><input className="field" id="state" required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></div>
          <div className="field-group"><label className="form-label" htmlFor="pincode">Pincode</label><input className="field" id="pincode" inputMode="numeric" required value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} /></div>
        </div>
        <h2 className="panel-title" style={{ marginTop: 18 }}>Payment method</h2>
        <div className="radio-row">
          <label className={`radio-option ${paymentMode === "ONLINE" ? "selected" : ""}`}><input type="radio" name="payment" value="ONLINE" checked={paymentMode === "ONLINE"} onChange={() => setPaymentMode("ONLINE")} /> <strong>Online</strong><div className="field-hint">Pay using Razorpay Checkout when the service provides credentials.</div></label>
          <label className={`radio-option ${paymentMode === "COD" ? "selected" : ""}`}><input type="radio" name="payment" value="COD" checked={paymentMode === "COD"} onChange={() => setPaymentMode("COD")} /> <strong>Cash on delivery</strong><div className="field-hint">Pay at delivery where supported.</div></label>
        </div>
        <Notice type="info">Online payment status is confirmed by the backend webhook, not by the browser checkout callback.</Notice>
        <button className="button button-primary" style={{ width: "100%" }} disabled={busy || !setId || !set || !studentId}>{busy ? "Submitting…" : "Place order"} <CheckCircle2 size={16} /></button>
      </form>
      <aside className="card"><span className="eyebrow">Order summary</span><h2 style={{ margin: "10px 0", fontSize: 18 }}>{set?.set_title || "Selected book set"}</h2><p className="page-subtitle" style={{ margin: "0 0 16px" }}>{set?.class_name || ""} {set?.academic_year ? `· ${set.academic_year}` : ""}</p><div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: 15, fontSize: 14 }}><span>Total</span><strong>{set?.price != null ? `₹${Number(set.price).toLocaleString("en-IN")}` : "Confirmed by service"}</strong></div></aside>
    </div>
  </div></main>;
}
