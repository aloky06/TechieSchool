"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, BookOpen, ShoppingBag } from "lucide-react";
import { api, friendlyError } from "@/lib/api";
import Notice from "@/components/Notice";

export default function SchoolPage() {
  const { code } = useParams();
  const [school, setSchool] = useState(null);
  const [sets, setSets] = useState([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
        const token = window.localStorage.getItem("techie_token");
        let user = null;
        try { user = JSON.parse(window.localStorage.getItem("techie_user") || "null"); } catch { user = null; }
        if (!token || String(user?.role || "").toUpperCase() !== "PARENT") {
          const next = `/school/${encodeURIComponent(code)}`;
          window.location.replace(`/login?next=${encodeURIComponent(next)}`);
          return;
        }
        const [schoolData, setData] = await Promise.all([
          api(`/schools/${encodeURIComponent(code)}`),
          api(`/schools/${encodeURIComponent(code)}/book-sets`),
        ]);
        if (!active) return;
        setSchool(schoolData?.school || schoolData);
        const list = Array.isArray(setData) ? setData : setData?.bookSets || setData?.items || [];
        setSets(list);
        const firstAvailable = list.find((bookSet) => Number(bookSet.available_stock) > 0);
        if (firstAvailable) setSelected(String(firstAvailable.set_id ?? firstAvailable.id ?? firstAvailable._id ?? ""));
        else setSelected("");
      } catch (e) { if (active) setError(friendlyError(e)); }
      finally { if (active) setLoading(false); }
    }
    if (code) load();
    return () => { active = false; };
  }, [code]);

  return <main className="page-bg"><div className="shell">
    <Link href="/" className="inline-link" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13 }}><ArrowLeft size={15} /> Home</Link>
    <div style={{ marginTop: 24 }}><span className="eyebrow">Your school shop</span><h1 className="page-title" style={{ marginTop: 8 }}>{school?.school_name || "School book sets"}</h1><p className="page-subtitle">Choose the right set for your student and continue to checkout.</p></div>
    <Notice>{error}</Notice>
    {loading ? <div className="card empty-state" style={{ marginTop: 25 }}>Loading school and book set details…</div> : !error && <>
      {sets.length ? <div className="checkout-grid">
        <section className="card">
          <h2 className="panel-title">Available book sets</h2>
          {sets.map((set, index) => {
            const id = String(set.set_id ?? set.id ?? set._id ?? index);
            const available = Number(set.available_stock);
            return <label key={id} className="bookset-card" style={{ cursor: "pointer", borderColor: selected === id ? "var(--forest)" : undefined }}>
              <input aria-label={`Select ${set.set_title || "book set"}`} type="radio" name="bookset" checked={selected === id} disabled={Number.isFinite(available) && available <= 0} onChange={() => setSelected(id)} />
              <span className="book-thumb"><BookOpen size={22} /></span><span><h3>{set.set_title || "School book set"}</h3><p>{[set.class_name, set.academic_year, Number.isFinite(available) ? `${available} available` : ""].filter(Boolean).join(" · ")}</p></span>
              <span className="price">{set.price != null ? `₹${Number(set.price).toLocaleString("en-IN")}` : "Price at checkout"}</span>
            </label>;
          })}
        </section>
        <aside className="card">
          <div className="feature-icon"><ShoppingBag size={20} /></div><h2 className="panel-title">Ready when you are</h2>
          <p className="page-subtitle" style={{ margin: "0 0 20px" }}>Review your details and choose your payment method on the next step.</p>
          <Link className="button button-primary" style={{ width: "100%", opacity: selected ? 1 : .55, pointerEvents: selected ? "auto" : "none" }} href={`/school/${encodeURIComponent(code)}/checkout?setId=${encodeURIComponent(selected)}`}>Continue to checkout <ShoppingBag size={16} /></Link>
          <p className="field-hint">Payment and delivery options depend on what this school supports.</p>
        </aside>
      </div> : <div className="card empty-state" style={{ marginTop: 22 }}>No book sets are currently available for this school.</div>}
    </>}
  </div></main>;
}
