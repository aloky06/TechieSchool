"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, BarChart3, Building2, ClipboardList, LogOut, RefreshCw, Store, Users } from "lucide-react";
import { api, friendlyError } from "@/lib/api";
import Notice from "./Notice";

const paths = {
  vendor: "/vendor/orders",
  "school-admin": "/school-admin/analytics",
  admin: "/admin/summary",
};

const dashboardRoles = {
  vendor: "VENDOR",
  "school-admin": "SCHOOL_ADMIN",
  admin: "SUPER_ADMIN",
};

const dashboardPaths = {
  VENDOR: "/vendor/dashboard",
  SCHOOL_ADMIN: "/school-admin/dashboard",
  SUPER_ADMIN: "/admin/dashboard",
};

const menus = {
  vendor: [["Overview", "/vendor/dashboard", Store], ["Orders", "/vendor/dashboard#orders", ClipboardList], ["Catalog", "/vendor/dashboard#catalog", Building2], ["Settlements", "/vendor/dashboard#settlements", BarChart3]],
  "school-admin": [["Overview", "/school-admin/dashboard", BarChart3], ["Analytics", "/school-admin/dashboard#analytics", ClipboardList], ["Settlements", "/school-admin/dashboard#settlements", ClipboardList]],
  admin: [["Overview", "/admin/dashboard", BarChart3], ["Schools", "/admin/dashboard#schools", Building2], ["Publishers", "/admin/dashboard#publishers", Store], ["Parents & students", "/admin/dashboard#parents", Users], ["Management", "/admin/dashboard#manage", Building2], ["Classes", "/admin/dashboard#classes", ClipboardList], ["User accounts", "/admin/dashboard#users", Users]],
};

function numberValue(value, fallback = "—") {
  return value === undefined || value === null ? fallback : typeof value === "number" ? value.toLocaleString() : value;
}

function Metric({ label, value, note }) {
  return <div className="stat-card"><div className="stat-label">{label}</div><div className="stat-value">{numberValue(value)}</div><div className="stat-foot">{note}</div></div>;
}

function DisplayValue({ value }) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return value.name || value.title || value.order_number || value.orderNo || value.set_title || value.class_name || JSON.stringify(value);
  return String(value);
}

function rowsFrom(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  for (const key of ["items", "bookSets", "settlements", "records", "transactions", "users", "data"]) {
    if (Array.isArray(value[key])) return value[key];
  }
  return [];
}

function DataTable({ rows, emptyText, columns }) {
  if (!rows.length) return <div className="empty-state">{emptyText}</div>;
  const keys = columns || Object.keys(rows[0]).slice(0, 5);
  return <div className="table-wrap"><table><thead><tr>{keys.map((key) => <th key={key}>{key.replace(/([A-Z])/g, " $1").replace(/_/g, " ")}</th>)}</tr></thead><tbody>
    {rows.map((row, index) => <tr key={row.id || row.order_id || row.order_number || row.set_id || row.reference || index}>{keys.map((key) => <td key={key}><DisplayValue value={row[key]} /></td>)}</tr>)}
  </tbody></table></div>;
}

export default function Dashboard({ role }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [extraError, setExtraError] = useState("");
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [createdSchool, setCreatedSchool] = useState(null);
  const [form, setForm] = useState({ schoolName: "", commissionPercent: "60", platformFeePercent: "5", linkedBankAccountId: "" });
  const [publisher, setPublisher] = useState({ publisherName: "", contactPhone: "", contactEmail: "", delhiveryPickupName: "", pickupAddress: "", platformFeePercent: "5", isInhouse: false, linkedBankAccountId: "" });
  const [classForm, setClassForm] = useState({ schoolId: "", className: "", academicYear: "", enrolledStudents: "" });
  const [studentForm, setStudentForm] = useState({ classKey: "", studentName: "", parentPhone: "" });
  const [schoolStudents, setSchoolStudents] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [catalogDrafts, setCatalogDrafts] = useState({});
  const [accountUsers, setAccountUsers] = useState([]);
  const [userOptions, setUserOptions] = useState({ schools: [], publishers: [] });
  const [credentialDrafts, setCredentialDrafts] = useState({});
  const [newUser, setNewUser] = useState({ phone: "", role: "SCHOOL_ADMIN", linkedEntityId: "", loginId: "", password: "" });
  const [catalogForm, setCatalogForm] = useState({ schoolId: "", className: "", setTitle: "", price: "", availableStock: "", academicYear: "" });
  const isVendor = role === "vendor";
  const isSchool = role === "school-admin";

  async function load() {
    setLoading(true);
    setError("");
    setExtraError("");
    try {
      const endpoints = [api(paths[role])];
      if (isVendor) endpoints.push(api("/vendor/book-sets"), api("/vendor/settlements"));
      if (isSchool) endpoints.push(api("/school-admin/settlements"), api("/school-admin/students"));
      if (role === "admin") endpoints.push(api("/admin/users"), api("/admin/user-options"));
      const results = await Promise.allSettled(endpoints);
      const authFailure = results.find((result) =>
        result.status === "rejected" && result.reason?.status === 401);
      if (authFailure) throw authFailure.reason;
      if (results[0].status === "rejected") throw results[0].reason;
      setData(results[0].value);
      if (isVendor) {
        if (results[1].status === "fulfilled") setCatalog(rowsFrom(results[1].value));
        if (results[2].status === "fulfilled") setSettlements(rowsFrom(results[2].value));
        const failures = [results[1], results[2]].filter((result) => result.status === "rejected");
        if (failures.length) setExtraError(failures.map((result) => friendlyError(result.reason)).join(" "));
      } else if (isSchool) {
        if (results[1].status === "fulfilled") setSettlements(rowsFrom(results[1].value));
        if (results[2].status === "fulfilled") setSchoolStudents(rowsFrom(results[2].value));
        const failures = results.slice(1).filter((result) => result.status === "rejected");
        if (failures.length) setExtraError(failures.map((result) => friendlyError(result.reason)).join(" "));
      } else if (role === "admin") {
        if (results[1].status === "fulfilled") setAccountUsers(rowsFrom(results[1].value));
        if (results[2].status === "fulfilled") setUserOptions(results[2].value);
        const failures = results.slice(1).filter((result) => result.status === "rejected");
        if (failures.length) setExtraError(failures.map((result) => friendlyError(result.reason)).join(" "));
      }
    }
    catch (e) {
      if (e?.status === 401) {
        setAuthorized(false);
        window.localStorage.removeItem("techie_token");
        window.localStorage.removeItem("techie_user");
        const next = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        window.location.replace(`/login?next=${encodeURIComponent(next)}`);
        return;
      }
      setError(friendlyError(e));
    }
    finally { setLoading(false); }
  }

  useEffect(() => {
    let user = null;
    try { user = JSON.parse(window.localStorage.getItem("techie_user") || "null"); } catch { user = null; }
    const token = window.localStorage.getItem("techie_token");
    const actualRole = String(user?.role || "").toUpperCase();
    const requiredRole = dashboardRoles[role];
    if (token && actualRole === requiredRole) {
      setAuthorized(true);
      return;
    }
    if (token && actualRole && actualRole !== requiredRole) {
      window.location.replace(dashboardPaths[actualRole] || "/");
      return;
    }
    const next = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.location.replace(`/login?next=${encodeURIComponent(next)}`);
  }, [role]);

  useEffect(() => {
    if (authorized) load();
  }, [role, authorized]);

  const title = isVendor ? "Vendor dashboard" : isSchool ? "School overview" : "Platform overview";
  const summary = data && (data.summary || data.analytics || data);
  const orders = isSchool ? (data?.classes || []) : Array.isArray(data) ? data : data?.orders || data?.recentOrders || [];
  const registeredSchools = Array.isArray(data?.schools) ? data.schools : [];
  const registeredPublishers = Array.isArray(data?.publishers) ? data.publishers : [];
  const parentAccounts = Array.isArray(data?.parents) ? data.parents : [];
  const studentRoster = Array.isArray(data?.students) ? data.students : [];
  const studentOrders = Array.isArray(data?.studentOrders) ? data.studentOrders : [];
  const schoolClasses = Array.isArray(data?.classes) ? data.classes : [];
  const settlementSummary = summary?.settlements;
  const settlementMetric = Array.isArray(settlementSummary)
    ? `${settlementSummary.length} records`
    : settlementSummary?.total_amount ?? settlementSummary?.gross_amount ?? settlementSummary?.amount ?? settlementSummary?.total_settlements ?? settlementSummary?.count
      ?? (settlementSummary && typeof settlementSummary === "object"
        ? Object.entries(settlementSummary).filter(([, value]) => ["string", "number"].includes(typeof value)).slice(0, 2).map(([key, value]) => `${key.replace(/_/g, " ")}: ${value}`).join(" · ")
        : settlementSummary);
  const openVendorOrders = orders.filter((order) => ["PROCESSING", "PACKED"].includes(order.delivery_status)).length;
  const readyVendorOrders = orders.filter((order) => order.delivery_status === "READY_TO_SERVE").length;
  const completedVendorOrders = orders.filter((order) => order.delivery_status === "DELIVERED").length;
  const metrics = isVendor
    ? [["Open orders", openVendorOrders, "Orders waiting to be fulfilled"], ["Ready for pickup", readyVendorOrders, "Marked ready by your team"], ["Completed", completedVendorOrders, "Orders delivered"]]
    : isSchool
      ? [["Orders this term", summary?.totals?.total_orders, "Across your school"], ["Gross sales", summary?.totals?.gross_sales != null ? `₹${Number(summary.totals.gross_sales).toLocaleString("en-IN")}` : undefined, "Total sales returned by analytics"], ["Settlements", settlementMetric, "Settlement summary from analytics"]]
      : [["Schools", summary?.counts?.schools, "Registered on the platform"], ["Publishers", summary?.counts?.publishers, "Connected partners"], ["Parents", summary?.counts?.parents, "Registered parent accounts"], ["Students", summary?.counts?.students, "Added to school rosters"], ["Orders", summary?.counts?.orders, "Platform-wide total"]];

  async function markReady(id) {
    setBusy(String(id)); setMessage(""); setError("");
    try {
      await api(`/vendor/orders/${encodeURIComponent(id)}/ready`, { method: "PATCH" });
      setMessage("Order updated as ready."); await load();
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(""); }
  }

  async function submitManage(kind, event) {
    event.preventDefault(); setMessage(""); setError("");
    const isSchoolForm = kind === "school";
    try {
      const result = await api(isSchoolForm ? "/admin/schools" : "/admin/publishers", {
        method: "POST",
        body: isSchoolForm
          ? { ...form, commissionPercent: Number(form.commissionPercent), platformFeePercent: Number(form.platformFeePercent) }
          : { ...publisher, platformFeePercent: Number(publisher.platformFeePercent) },
      });
      setMessage(`${isSchoolForm ? "School" : "Publisher"} submitted successfully.`);
      setCreatedSchool(isSchoolForm ? result?.school || null : null);
      if (isSchoolForm) setForm({ schoolName: "", commissionPercent: "60", platformFeePercent: "5", linkedBankAccountId: "" });
      else setPublisher({ publisherName: "", contactPhone: "", contactEmail: "", delhiveryPickupName: "", pickupAddress: "", platformFeePercent: "5", isInhouse: false, linkedBankAccountId: "" });
      await load();
    } catch (e) { setError(friendlyError(e)); }
  }

  async function submitClass(event) {
    event.preventDefault(); setMessage(""); setError(""); setBusy("class");
    try {
      await api("/admin/classes", {
        method: "POST",
        body: { ...classForm, enrolledStudents: Number(classForm.enrolledStudents) },
      });
      setClassForm({ schoolId: "", className: "", academicYear: "", enrolledStudents: "" });
      setMessage("Class enrollment configuration submitted.");
      await load();
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(""); }
  }

  async function submitStudent(event) {
    event.preventDefault(); setMessage(""); setError("");
    const selectedClass = schoolClasses.find((item) =>
      JSON.stringify([item.class_name, item.academic_year]) === studentForm.classKey);
    if (!selectedClass) {
      setError("Select a class and academic year before adding the student.");
      return;
    }
    setBusy("new-student");
    try {
      await api("/school-admin/students", {
        method: "POST",
        body: {
          studentName: studentForm.studentName,
          parentPhone: studentForm.parentPhone,
          className: selectedClass.class_name,
          academicYear: selectedClass.academic_year,
        },
      });
      setStudentForm({ classKey: "", studentName: "", parentPhone: "" });
      setMessage("Student added to the class roster.");
      await load();
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(""); }
  }

  async function provisionCredentials(userId, event) {
    event.preventDefault(); setMessage(""); setError(""); setBusy(`credentials-${userId}`);
    const draft = credentialDrafts[userId] || {};
    try {
      await api(`/admin/users/${encodeURIComponent(userId)}/credentials`, {
        method: "PUT",
        body: { loginId: draft.loginId || "", password: draft.password || "" },
      });
      setCredentialDrafts((current) => ({ ...current, [userId]: { ...current[userId], password: "" } }));
      setMessage("Login credentials saved for this user.");
      await load();
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(""); }
  }

  async function createUser(event) {
    event.preventDefault(); setMessage(""); setError(""); setBusy("new-user");
    try {
      await api("/admin/users", {
        method: "POST",
        body: {
          ...newUser,
          linkedEntityId: newUser.linkedEntityId || null,
        },
      });
      setNewUser({ phone: "", role: "SCHOOL_ADMIN", linkedEntityId: "", loginId: "", password: "" });
      setMessage("User account created.");
      await load();
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(""); }
  }

  async function createBookSet(event) {
    event.preventDefault(); setMessage(""); setError(""); setBusy("new-bookset");
    try {
      await api("/vendor/book-sets", {
        method: "POST",
        body: {
          ...catalogForm,
          price: Number(catalogForm.price),
          availableStock: Number(catalogForm.availableStock),
        },
      });
      setCatalogForm({ schoolId: "", className: "", setTitle: "", price: "", availableStock: "", academicYear: "" });
      setMessage("Book set added to your catalog.");
      await load();
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(""); }
  }

  async function updateBookSet(id, draft) {
    if (!id) return;
    setMessage(""); setError(""); setBusy(`bookset-${id}`);
    try {
      await api(`/vendor/book-sets/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: { setTitle: draft.setTitle, price: Number(draft.price), availableStock: Number(draft.availableStock) },
      });
      setMessage("Book set and stock updated.");
      await load();
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(""); }
  }

  function changeCatalogDraft(item, id, key, value) {
    setCatalogDrafts((current) => ({
      ...current,
      [id]: { setTitle: item.set_title || "", price: item.price ?? "", availableStock: item.available_stock ?? "", ...current[id], [key]: value },
    }));
  }

  function signOut() {
    window.localStorage.removeItem("techie_token");
    window.localStorage.removeItem("techie_user");
    window.location.href = "/login";
  }

  if (!authorized) return <main className="page-bg"><div className="shell empty-state">Checking your sign-in…</div></main>;

  return (
    <main className="page-bg">
      <div className="shell dashboard-layout">
        <aside className="side-nav" aria-label="Dashboard navigation">
          {(menus[role] || []).map(([label, href, Icon], index) => <Link className={index === 0 ? "active" : ""} href={href} key={href}><Icon size={17} />{label}</Link>)}
          <button type="button" className="button button-outline button-small" style={{ marginTop: 10, justifyContent: "flex-start" }} onClick={signOut}><LogOut size={15} /> Sign out</button>
        </aside>
        <section className="dash-main">
          <div className="dash-header">
            <div><h1>{title}</h1><p>A clear snapshot of what’s happening today.</p></div>
            <button type="button" onClick={load} className="button button-outline button-small" disabled={loading}><RefreshCw size={14} /> Refresh</button>
          </div>
          <Notice>{error}</Notice><Notice>{extraError}</Notice><Notice type="success">{message}</Notice>
          {role === "admin" && createdSchool && <section className="card" style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
            {createdSchool.qr_code_url && <img src={createdSchool.qr_code_url} width="160" height="160" alt={`QR code for ${createdSchool.school_name}`} />}
            <div><h2 className="panel-title">School onboarded</h2><p>{createdSchool.school_name}</p><p><strong>School code: {createdSchool.school_code}</strong></p><Link className="inline-link" href={`/school/${encodeURIComponent(createdSchool.school_code)}`}>Open school storefront</Link></div>
          </section>}
          {loading && <div className="card empty-state">Loading your latest data…</div>}
          {!loading && !error && <>
            <div className="stat-grid">{metrics.map(([label, value, note]) => <Metric key={label} label={label} value={value} note={note} />)}</div>
            <div className="dashboard-content">
              {role === "admin" && <section id="schools" className="card">
                <h2 className="panel-title">Registered Schools</h2>
                {registeredSchools.length ? <div className="table-wrap"><table><thead><tr>
                  <th>School ID</th><th>School Name</th><th>School Code</th><th>Status</th><th>Commission % / Platform Fee %</th><th>Storefront</th><th>QR code</th>
                </tr></thead><tbody>
                  {registeredSchools.map((school) => <tr key={school.school_id}>
                    <td>{school.school_id}</td><td>{school.school_name}</td><td>{school.school_code}</td><td>{school.status}</td>
                    <td>{school.commission_percent}% / {school.platform_fee_percent}%</td>
                    <td><Link className="inline-link" href={`/school/${encodeURIComponent(school.school_code)}`}>Open storefront <ArrowUpRight size={13} /></Link></td>
                    <td>{school.qr_code_url
                      ? <a className="button button-outline button-small" href={school.qr_code_url} target="_blank" rel="noopener noreferrer" aria-label={`View QR code for ${school.school_name}`}>QR code</a>
                      : "—"}</td>
                  </tr>)}
                </tbody></table></div> : <div className="empty-state">No schools are registered yet.</div>}
              </section>}
              {role === "admin" && <section id="publishers" className="card">
                <h2 className="panel-title">Registered Publishers</h2>
                <DataTable
                  rows={registeredPublishers}
                  columns={["publisher_id", "publisher_name", "contact_email", "contact_phone", "platform_fee_percent", "is_inhouse"]}
                  emptyText="No publishers are registered yet."
                />
              </section>}
              {role === "admin" && <section id="parents" className="card">
                <h2 className="panel-title">Parent Accounts</h2>
                <DataTable
                  rows={parentAccounts}
                  columns={["user_id", "phone", "students", "orders", "created_at"]}
                  emptyText="No parent accounts are registered yet."
                />
              </section>}
              {role === "admin" && <section id="students" className="card">
                <h2 className="panel-title">Student Roster</h2>
                <DataTable
                  rows={studentRoster}
                  columns={["student_id", "student_name", "school_name", "class_name", "academic_year", "parent_phone", "orders", "paid_orders"]}
                  emptyText="No students have been added by schools yet."
                />
              </section>}
              {role === "admin" && <section id="student-orders" className="card">
                <h2 className="panel-title">Student Orders</h2>
                <DataTable
                  rows={studentOrders}
                  columns={["student_name", "parent_phone", "school_name", "publisher_name", "class_name", "order_number", "payment_status", "delivery_status"]}
                  emptyText="No student orders are available yet."
                />
              </section>}
              <section className="card" id={isSchool ? "analytics" : "orders"}>
                <h2 className="panel-title">{isVendor ? "Recent orders" : isSchool ? "Class purchase progress" : "Platform summary"}</h2>
                {isSchool ? schoolClasses.length ? <div className="table-wrap"><table><thead><tr><th>Class</th><th>Year</th><th>Enrollment</th><th>Purchased</th><th>Pending</th><th>Progress</th></tr></thead><tbody>
                  {schoolClasses.map((item, index) => {
                    const enrolled = Number(item.enrolled_students || 0);
                    const purchased = Number(item.students_purchased || 0);
                    const pending = Number(item.students_pending || 0);
                    const purchasedPercent = enrolled > 0 ? Math.min(100, purchased / enrolled * 100) : 0;
                    const pendingPercent = enrolled > 0 ? Math.min(100 - purchasedPercent, pending / enrolled * 100) : 0;
                    return <tr key={`${item.class_name || "class"}-${item.academic_year || index}`}>
                      <td>{item.class_name || "Class"}</td><td>{item.academic_year || "—"}</td><td>{enrolled}</td><td>{purchased}</td><td>{pending}</td>
                      <td style={{ minWidth: 130 }}><div aria-label={`${purchased} purchased, ${pending} pending`} style={{ display: "flex", height: 8, background: "#e7ece5", borderRadius: 8, overflow: "hidden" }}><div style={{ height: "100%", width: `${purchasedPercent}%`, background: "var(--forest)" }} /><div style={{ height: "100%", width: `${pendingPercent}%`, background: "#e8b75f" }} /></div><small className="muted">{enrolled ? `${Math.round(purchasedPercent)}% purchased · ${Math.round(pendingPercent)}% pending` : "Configure enrollment to show progress"}</small></td>
                    </tr>;
                  })}
                </tbody></table></div> : <div className="empty-state">No classes were returned by analytics. Enrollment counts will appear here after classes are configured.</div>
                  : orders.length ? <div className="table-wrap"><table><thead><tr>{Object.keys(orders[0]).slice(0, 5).map((key) => <th key={key}>{key.replace(/([A-Z])/g, " $1").replace(/_/g, " ")}</th>)}{isVendor && <th>Action</th>}</tr></thead><tbody>
                    {orders.map((order, index) => {
                      const orderId = order.order_id ?? order.id;
                      const readyStatus = ["READY_TO_SERVE", "SHIPPED", "DELIVERED"].includes(order.delivery_status);
                      return <tr key={orderId || order.order_number || index}>{Object.keys(orders[0]).slice(0, 5).map((key) => <td key={key}><DisplayValue value={order[key]} /></td>)}{isVendor && <td><button className="button button-soft button-small" type="button" disabled={!orderId || readyStatus || busy === String(orderId)} onClick={() => markReady(orderId)}>{busy === String(orderId) ? "Saving…" : readyStatus ? order.delivery_status.replace(/_/g, " ") : "Ready to serve"} <ArrowUpRight size={13} /></button></td>}</tr>;
                    })}
                  </tbody></table></div> : <div className="empty-state">No recent records were returned by the service.</div>}
              </section>
              {isVendor && <>
                <section id="catalog" className="card">
                  <div className="section-heading" style={{ marginBottom: 15 }}><div><h2 className="panel-title" style={{ marginBottom: 0 }}>Book sets & stock</h2><p style={{ fontSize: 13, marginTop: 6 }}>Edit catalog details and available quantities. Changes are sent to the vendor service.</p></div></div>
                  {catalog.length ? <div className="table-wrap"><table><thead><tr><th>Book set</th><th>Class</th><th>Price</th><th>Stock</th><th>Update</th></tr></thead><tbody>
                    {catalog.map((item, index) => {
                      const id = item.set_id ?? item.id ?? item._id;
                      const key = String(id ?? index);
                      const draft = catalogDrafts[key] || { setTitle: item.set_title || "", price: item.price ?? "", availableStock: item.available_stock ?? "" };
                      return <tr key={key}>
                        <td><input className="field" aria-label="Book set title" value={draft.setTitle} onChange={(e) => changeCatalogDraft(item, key, "setTitle", e.target.value)} /></td>
                        <td>{item.class_name || "—"}</td>
                        <td><input className="field" aria-label="Book set price" type="number" min="0" step="0.01" value={draft.price} onChange={(e) => changeCatalogDraft(item, key, "price", e.target.value)} /></td>
                        <td><input className="field" aria-label="Available stock" type="number" min="0" step="1" value={draft.availableStock} onChange={(e) => changeCatalogDraft(item, key, "availableStock", e.target.value)} /></td>
                        <td><button className="button button-soft button-small" type="button" disabled={!id || busy === `bookset-${id}`} onClick={() => updateBookSet(id, draft)}>{busy === `bookset-${id}` ? "Saving…" : "Save"}</button></td>
                      </tr>;
                    })}
                  </tbody></table></div> : <div className="empty-state">No catalog items were returned. Add a book set below to get started.</div>}
                </section>
                <form id="new-book-set" className="card" onSubmit={createBookSet}>
                  <h2 className="panel-title">Add a book set</h2>
                  <div className="feature-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))" }}>
                    <div><label className="form-label" htmlFor="bookset-school">School ID</label><input id="bookset-school" className="field" required value={catalogForm.schoolId} onChange={(e) => setCatalogForm({ ...catalogForm, schoolId: e.target.value })} /></div>
                    <div><label className="form-label" htmlFor="bookset-class">Class</label><input id="bookset-class" className="field" required value={catalogForm.className} onChange={(e) => setCatalogForm({ ...catalogForm, className: e.target.value })} /></div>
                    <div><label className="form-label" htmlFor="bookset-name">Set title</label><input id="bookset-name" className="field" required value={catalogForm.setTitle} onChange={(e) => setCatalogForm({ ...catalogForm, setTitle: e.target.value })} /></div>
                    <div><label className="form-label" htmlFor="bookset-price">Price</label><input id="bookset-price" className="field" type="number" min="0" step="0.01" required value={catalogForm.price} onChange={(e) => setCatalogForm({ ...catalogForm, price: e.target.value })} /></div>
                    <div><label className="form-label" htmlFor="bookset-stock">Available stock</label><input id="bookset-stock" className="field" type="number" min="0" step="1" required value={catalogForm.availableStock} onChange={(e) => setCatalogForm({ ...catalogForm, availableStock: e.target.value })} /></div>
                    <div><label className="form-label" htmlFor="bookset-year">Academic year</label><input id="bookset-year" className="field" required value={catalogForm.academicYear} onChange={(e) => setCatalogForm({ ...catalogForm, academicYear: e.target.value })} /></div>
                  </div>
                  <button className="button button-primary" style={{ marginTop: 17 }} disabled={busy === "new-bookset"}>{busy === "new-bookset" ? "Adding…" : "Add to catalog"} <ArrowUpRight size={15} /></button>
                </form>
                <section id="settlements" className="card"><h2 className="panel-title">Settlements</h2><p className="page-subtitle" style={{ margin: "-9px 0 15px" }}>Payout and settlement records returned for your vendor account.</p><DataTable rows={settlements} emptyText="No settlement records are currently available." /></section>
              </>}
              {isSchool && <section id="settlements" className="card"><h2 className="panel-title">School settlements</h2><p className="page-subtitle" style={{ margin: "-9px 0 15px" }}>Review the latest settlement records associated with your school.</p><DataTable rows={settlements} emptyText="No settlement records are currently available." /></section>}
              {isSchool && <section id="students" className="card">
                <h2 className="panel-title">Add a student to a class</h2>
                <p className="page-subtitle" style={{ margin: "-9px 0 15px" }}>Parents sign in with this mobile number to see and select the student. Student names are only shown to the matching parent.</p>
                {schoolClasses.length ? <form onSubmit={submitStudent}>
                  <div className="feature-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))" }}>
                    <div><label className="form-label" htmlFor="student-class-roster">Class and academic year</label><select id="student-class-roster" className="field" required value={studentForm.classKey} onChange={(e) => setStudentForm({ ...studentForm, classKey: e.target.value })}>
                      <option value="">Select a class</option>
                      {schoolClasses.map((item) => {
                        const key = JSON.stringify([item.class_name, item.academic_year]);
                        return <option key={key} value={key}>{item.class_name} · {item.academic_year}</option>;
                      })}
                    </select></div>
                    <div><label className="form-label" htmlFor="student-roster-name">Student name</label><input id="student-roster-name" className="field" required maxLength={120} value={studentForm.studentName} onChange={(e) => setStudentForm({ ...studentForm, studentName: e.target.value })} /></div>
                    <div><label className="form-label" htmlFor="student-parent-phone">Parent/guardian mobile</label><input id="student-parent-phone" className="field" type="tel" autoComplete="tel" required value={studentForm.parentPhone} onChange={(e) => setStudentForm({ ...studentForm, parentPhone: e.target.value })} placeholder="+91 9876543210" /></div>
                  </div>
                  <button className="button button-primary" style={{ marginTop: 16 }} disabled={busy === "new-student"}>{busy === "new-student" ? "Adding…" : "Add student"} <ArrowUpRight size={15} /></button>
                </form> : <div className="empty-state">No classes are configured for this school yet. Ask the platform admin to configure a class first.</div>}
                <h3 className="panel-title" style={{ marginTop: 25 }}>Class roster</h3>
                <DataTable rows={schoolStudents} emptyText="No students have been added to this school yet." />
              </section>}
              {role === "admin" && <section id="manage" className="feature-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))" }}>
                <form className="card" onSubmit={(e) => submitManage("school", e)}>
                  <h2 className="panel-title"><Building2 size={17} style={{ verticalAlign: "middle", marginRight: 7 }} /> Add a school</h2>
                  <label className="form-label" htmlFor="school-name">School name</label><input id="school-name" className="field" required value={form.schoolName} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} />
                  <label className="form-label" htmlFor="school-commission" style={{ marginTop: 14 }}>Commission percent</label><input id="school-commission" className="field" type="number" min="0" max="100" step="0.01" required value={form.commissionPercent} onChange={(e) => setForm({ ...form, commissionPercent: e.target.value })} />
                  <label className="form-label" htmlFor="school-platform-fee" style={{ marginTop: 14 }}>Platform fee percent</label><input id="school-platform-fee" className="field" type="number" min="0" max="100" step="0.01" required value={form.platformFeePercent} onChange={(e) => setForm({ ...form, platformFeePercent: e.target.value })} />
                  <label className="form-label" htmlFor="school-bank" style={{ marginTop: 14 }}>Linked bank account ID (optional for COD)</label><input id="school-bank" className="field" value={form.linkedBankAccountId} onChange={(e) => setForm({ ...form, linkedBankAccountId: e.target.value })} />
                  <button className="button button-primary" style={{ marginTop: 17, width: "100%" }}>Submit school</button>
                </form>
                <form className="card" onSubmit={(e) => submitManage("publisher", e)}>
                  <h2 className="panel-title"><Users size={17} style={{ verticalAlign: "middle", marginRight: 7 }} /> Add a publisher</h2>
                  <label className="form-label" htmlFor="publisher-name">Publisher name</label><input id="publisher-name" className="field" required value={publisher.publisherName} onChange={(e) => setPublisher({ ...publisher, publisherName: e.target.value })} />
                  <label className="form-label" htmlFor="publisher-phone" style={{ marginTop: 14 }}>Contact phone</label><input id="publisher-phone" className="field" required value={publisher.contactPhone} onChange={(e) => setPublisher({ ...publisher, contactPhone: e.target.value })} />
                  <label className="form-label" htmlFor="publisher-email" style={{ marginTop: 14 }}>Contact email</label><input id="publisher-email" className="field" type="email" required value={publisher.contactEmail} onChange={(e) => setPublisher({ ...publisher, contactEmail: e.target.value })} />
                  <label className="form-label" htmlFor="pickup-name" style={{ marginTop: 14 }}>Delhivery pickup name</label><input id="pickup-name" className="field" required value={publisher.delhiveryPickupName} onChange={(e) => setPublisher({ ...publisher, delhiveryPickupName: e.target.value })} />
                  <label className="form-label" htmlFor="pickup-address" style={{ marginTop: 14 }}>Pickup address</label><textarea id="pickup-address" className="field" required rows={2} value={publisher.pickupAddress} onChange={(e) => setPublisher({ ...publisher, pickupAddress: e.target.value })} />
                  <label className="form-label" htmlFor="publisher-fee" style={{ marginTop: 14 }}>Platform fee percent</label><input id="publisher-fee" className="field" type="number" min="0" max="100" step="0.01" required value={publisher.platformFeePercent} onChange={(e) => setPublisher({ ...publisher, platformFeePercent: e.target.value })} />
                  <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 14, fontSize: 13 }}><input type="checkbox" checked={publisher.isInhouse} onChange={(e) => setPublisher({ ...publisher, isInhouse: e.target.checked })} /> In-house publisher</label>
                  <label className="form-label" htmlFor="publisher-bank" style={{ marginTop: 14 }}>Linked bank account ID (optional for COD)</label><input id="publisher-bank" className="field" value={publisher.linkedBankAccountId} onChange={(e) => setPublisher({ ...publisher, linkedBankAccountId: e.target.value })} />
                  <button className="button button-primary" style={{ marginTop: 17, width: "100%" }}>Submit publisher</button>
                </form>
                <form id="classes" className="card" onSubmit={submitClass}>
                  <h2 className="panel-title"><ClipboardList size={17} style={{ verticalAlign: "middle", marginRight: 7 }} /> Configure a class</h2>
                  <label className="form-label" htmlFor="class-school-id">School ID</label><input id="class-school-id" className="field" required value={classForm.schoolId} onChange={(e) => setClassForm({ ...classForm, schoolId: e.target.value })} />
                  <label className="form-label" htmlFor="class-name" style={{ marginTop: 14 }}>Class name</label><input id="class-name" className="field" required value={classForm.className} onChange={(e) => setClassForm({ ...classForm, className: e.target.value })} placeholder="e.g. Grade 4" />
                  <label className="form-label" htmlFor="academic-year" style={{ marginTop: 14 }}>Academic year</label><input id="academic-year" className="field" required value={classForm.academicYear} onChange={(e) => setClassForm({ ...classForm, academicYear: e.target.value })} placeholder="e.g. 2026–27" />
                  <label className="form-label" htmlFor="enrolled-students" style={{ marginTop: 14 }}>Enrolled students</label><input id="enrolled-students" className="field" type="number" min="0" step="1" required value={classForm.enrolledStudents} onChange={(e) => setClassForm({ ...classForm, enrolledStudents: e.target.value })} />
                  <button className="button button-primary" style={{ marginTop: 17, width: "100%" }} disabled={busy === "class"}>{busy === "class" ? "Submitting…" : "Save class configuration"}</button>
                </form>
              </section>}
              {role === "admin" && <section id="users" className="card">
                <h2 className="panel-title"><Users size={17} style={{ verticalAlign: "middle", marginRight: 7 }} /> Create a user account</h2>
                <p className="page-subtitle" style={{ margin: "-9px 0 15px" }}>Create a school, publisher, parent, or admin login. Passwords are never shown after saving.</p>
                <form onSubmit={createUser}>
                  <div className="feature-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))" }}>
                    <div><label className="form-label" htmlFor="new-user-phone">Phone number</label><input id="new-user-phone" className="field" type="tel" autoComplete="tel" required value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} placeholder="+91 9876543210" /></div>
                    <div><label className="form-label" htmlFor="new-user-role">Role</label><select id="new-user-role" className="field" required value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value, linkedEntityId: "" })}>
                      <option value="SCHOOL_ADMIN">School admin</option><option value="VENDOR">Publisher</option><option value="PARENT">Parent</option><option value="SUPER_ADMIN">Super admin</option>
                    </select></div>
                    {(newUser.role === "SCHOOL_ADMIN" || newUser.role === "VENDOR") && <div>
                      <label className="form-label" htmlFor="new-user-entity">{newUser.role === "SCHOOL_ADMIN" ? "School" : "Publisher"}</label>
                      <select id="new-user-entity" className="field" required value={newUser.linkedEntityId} onChange={(e) => setNewUser({ ...newUser, linkedEntityId: e.target.value })}>
                        <option value="">Select {newUser.role === "SCHOOL_ADMIN" ? "a school" : "a publisher"}</option>
                        {(newUser.role === "SCHOOL_ADMIN" ? userOptions.schools : userOptions.publishers).map((entity) => {
                          const id = newUser.role === "SCHOOL_ADMIN" ? entity.school_id : entity.publisher_id;
                          const name = newUser.role === "SCHOOL_ADMIN" ? entity.school_name : entity.publisher_name;
                          return <option key={id} value={id}>{name}</option>;
                        })}
                      </select>
                    </div>}
                    <div><label className="form-label" htmlFor="new-user-login-id">Login ID</label><input id="new-user-login-id" className="field" autoComplete="off" minLength={3} maxLength={50} pattern="[A-Za-z0-9._-]{3,50}" required value={newUser.loginId} onChange={(e) => setNewUser({ ...newUser, loginId: e.target.value })} /></div>
                    <div><label className="form-label" htmlFor="new-user-password">Initial password</label><input id="new-user-password" className="field" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} /></div>
                  </div>
                  <button className="button button-primary" style={{ marginTop: 17 }} disabled={busy === "new-user"}>{busy === "new-user" ? "Creating…" : "Create user"} <ArrowUpRight size={15} /></button>
                </form>
                <h2 className="panel-title" style={{ marginTop: 30 }}>Existing user credentials</h2>
                <p className="page-subtitle" style={{ margin: "-9px 0 15px" }}>Set or reset login IDs and passwords for existing accounts. Passwords are never shown after saving.</p>
                {accountUsers.length ? <div className="table-wrap"><table><thead><tr><th>User</th><th>Phone</th><th>Role</th><th>Login ID</th><th>New password</th><th>Action</th></tr></thead><tbody>
                  {accountUsers.map((user) => {
                    const id = String(user.user_id);
                    const draft = credentialDrafts[id] || { loginId: user.login_id || "", password: "" };
                    return <tr key={id}>
                      <td>{id}</td><td>{user.phone}</td><td>{String(user.role || "").replace(/_/g, " ")}</td>
                      <td><form id={`credentials-${id}`} onSubmit={(event) => provisionCredentials(id, event)}><input className="field" aria-label={`Login ID for user ${id}`} autoComplete="off" minLength={3} maxLength={50} required value={draft.loginId} onChange={(event) => setCredentialDrafts((current) => ({ ...current, [id]: { ...draft, loginId: event.target.value } }))} /></form></td>
                      <td><input form={`credentials-${id}`} className="field" aria-label={`New password for user ${id}`} type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={draft.password} onChange={(event) => setCredentialDrafts((current) => ({ ...current, [id]: { ...draft, password: event.target.value } }))} /></td>
                      <td><button form={`credentials-${id}`} className="button button-soft button-small" disabled={busy === `credentials-${id}`}>{busy === `credentials-${id}` ? "Saving…" : "Save"}</button></td>
                    </tr>;
                  })}
                </tbody></table></div> : <div className="empty-state">No user accounts are available to configure.</div>}
              </section>}
            </div>
          </>}
        </section>
      </div>
    </main>
  );
}
