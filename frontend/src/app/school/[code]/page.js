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
  const [selectedClass, setSelectedClass] = useState("");
  const [selected, setSelected] = useState("");
  const [parentAuthenticated, setParentAuthenticated] = useState(false);
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState("");
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentLookupError, setStudentLookupError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const classOptions = Array.from(new Map(sets
    .filter((set) => set.class_name)
    .map((set) => {
      const key = JSON.stringify([set.class_name, set.academic_year || ""]);
      return [key, { key, className: set.class_name, academicYear: set.academic_year || "" }];
    })).values());
  const classSets = sets.filter((set) => JSON.stringify([set.class_name, set.academic_year || ""]) === selectedClass);

  useEffect(() => {
    let user = null;
    try { user = JSON.parse(window.localStorage.getItem("techie_user") || "null"); } catch { user = null; }
    setParentAuthenticated(
      Boolean(window.localStorage.getItem("techie_token"))
      && String(user?.role || "").toUpperCase() === "PARENT",
    );
  }, [code]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
        const [schoolData, setData] = await Promise.all([
          api(`/schools/${encodeURIComponent(code)}`),
          api(`/schools/${encodeURIComponent(code)}/book-sets`),
        ]);
        if (!active) return;
        setSchool(schoolData?.school || schoolData);
        const list = Array.isArray(setData) ? setData : setData?.bookSets || setData?.items || [];
        setSets(list);
        const firstClassSet = list.find((bookSet) => bookSet.class_name && Number(bookSet.available_stock) > 0) || list.find((bookSet) => bookSet.class_name);
        const initialClass = firstClassSet ? JSON.stringify([firstClassSet.class_name, firstClassSet.academic_year || ""]) : "";
        setSelectedClass(initialClass);
        const firstAvailable = list.find((bookSet) =>
          JSON.stringify([bookSet.class_name, bookSet.academic_year || ""]) === initialClass
          && Number(bookSet.available_stock) > 0);
        if (firstAvailable) setSelected(String(firstAvailable.set_id ?? firstAvailable.id ?? firstAvailable._id ?? ""));
        else setSelected("");
      } catch (e) { if (active) setError(friendlyError(e)); }
      finally { if (active) setLoading(false); }
    }
    if (code) load();
    return () => { active = false; };
  }, [code]);

  useEffect(() => {
    const option = classOptions.find((item) => item.key === selectedClass);
    if (!parentAuthenticated || !code || !option) {
      setStudents([]);
      setSelectedStudent("");
      setStudentLookupError("");
      return;
    }

    let active = true;
    async function loadStudents() {
      setStudentsLoading(true);
      setStudentLookupError("");
      setStudents([]);
      setSelectedStudent("");
      try {
        const query = new URLSearchParams({
          class: option.className,
          academicYear: option.academicYear,
        });
        const result = await api(`/schools/${encodeURIComponent(code)}/students?${query}`);
        if (active) setStudents(Array.isArray(result?.students) ? result.students : []);
      } catch (e) {
        if (active) setStudentLookupError(friendlyError(e));
      } finally {
        if (active) setStudentsLoading(false);
      }
    }
    loadStudents();
    return () => { active = false; };
  }, [code, parentAuthenticated, selectedClass, sets]);

  function chooseClass(value) {
    setSelectedClass(value);
    setSelectedStudent("");
    const firstAvailable = sets.find((bookSet) =>
      JSON.stringify([bookSet.class_name, bookSet.academic_year || ""]) === value
      && Number(bookSet.available_stock) > 0);
    setSelected(firstAvailable ? String(firstAvailable.set_id ?? firstAvailable.id ?? firstAvailable._id ?? "") : "");
  }

  function continueToCheckout() {
    const student = students.find((item) => String(item.student_id) === selectedStudent);
    if (!student) return;
    window.sessionStorage.setItem(`school-checkout:${code}:${selected}`, JSON.stringify({
      studentId: student.student_id,
      studentName: student.student_name,
    }));
    window.location.href = `/school/${encodeURIComponent(code)}/checkout?setId=${encodeURIComponent(selected)}`;
  }

  return <main className="page-bg"><div className="shell">
    <Link href="/" className="inline-link" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13 }}><ArrowLeft size={15} /> Home</Link>
    <div style={{ marginTop: 24 }}><span className="eyebrow">Your school shop</span><h1 className="page-title" style={{ marginTop: 8 }}>{school?.school_name || "School book sets"}</h1><p className="page-subtitle">Confirm the school, enter the student’s details, choose a class and book set, then continue to checkout.</p></div>
    <Notice>{error}</Notice>
    {loading ? <div className="card empty-state" style={{ marginTop: 25 }}>Loading school and book set details…</div> : !error && <>
      {school && <section className="card" style={{ marginTop: 20 }}>
        <h2 className="panel-title">School details</h2>
        <p><strong>{school.school_name}</strong></p>
        <p className="field-hint">School code: {school.school_code || code}</p>
      </section>}
      {sets.length ? <>
        <section className="card" style={{ marginTop: 18 }}>
          <h2 className="panel-title">Student details</h2>
          <div className="feature-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
            <div className="field-group">
              <label className="form-label" htmlFor="student-class">Class</label>
              <select id="student-class" className="field" required value={selectedClass} onChange={(event) => chooseClass(event.target.value)}>
                {classOptions.map((option) => <option key={option.key} value={option.key}>{option.className}{option.academicYear ? ` · ${option.academicYear}` : ""}</option>)}
              </select>
            </div>
            <div className="field-group">
              <label className="form-label" htmlFor="student-picker">Student</label>
              {parentAuthenticated
                ? <select id="student-picker" className="field" required value={selectedStudent} onChange={(event) => setSelectedStudent(event.target.value)} disabled={studentsLoading || !students.length}>
                  <option value="">{studentsLoading ? "Loading students…" : "Select your student"}</option>
                  {students.map((student) => <option key={student.student_id} value={student.student_id}>{student.student_name}</option>)}
                </select>
                : <div><p className="field-hint">Sign in with the parent/guardian mobile number registered by the school to view your student.</p><Link className="inline-link" href={`/login?next=${encodeURIComponent(`/school/${encodeURIComponent(code)}`)}`}>Parent sign in</Link></div>}
            </div>
          </div>
          {studentLookupError && <Notice>{studentLookupError}</Notice>}
          {parentAuthenticated && !studentsLoading && !studentLookupError && !students.length && <Notice type="info">No student is registered for this class with your mobile number. Please contact the school.</Notice>}
        </section>
        <div className="checkout-grid" style={{ marginTop: 18 }}>
        <section className="card">
          <h2 className="panel-title">Book sets for {classOptions.find((option) => option.key === selectedClass)?.className || "selected class"}</h2>
          {classSets.length ? classSets.map((set, index) => {
            const id = String(set.set_id ?? set.id ?? set._id ?? index);
            const available = Number(set.available_stock);
            return <label key={id} className="bookset-card" style={{ cursor: "pointer", borderColor: selected === id ? "var(--forest)" : undefined }}>
              <input aria-label={`Select ${set.set_title || "book set"}`} type="radio" name="bookset" checked={selected === id} disabled={Number.isFinite(available) && available <= 0} onChange={() => setSelected(id)} />
              <span className="book-thumb"><BookOpen size={22} /></span><span><h3>{set.set_title || "School book set"}</h3><p>{[set.class_name, set.academic_year, Number.isFinite(available) ? `${available} available` : ""].filter(Boolean).join(" · ")}</p></span>
              <span className="price">{set.price != null ? `₹${Number(set.price).toLocaleString("en-IN")}` : "Price at checkout"}</span>
            </label>;
          }) : <div className="empty-state">No book sets are available for this class.</div>}
        </section>
        <aside className="card">
          <div className="feature-icon"><ShoppingBag size={20} /></div><h2 className="panel-title">Ready when you are</h2>
          <p className="page-subtitle" style={{ margin: "0 0 20px" }}>Selected student: {students.find((student) => String(student.student_id) === selectedStudent)?.student_name || "Select your student"}{selectedClass ? ` · ${classOptions.find((option) => option.key === selectedClass)?.className || ""}` : ""}</p>
          <button type="button" className="button button-primary" style={{ width: "100%" }} disabled={!selected || !selectedStudent} onClick={continueToCheckout}>Continue to checkout <ShoppingBag size={16} /></button>
          <p className="field-hint">Payment and delivery options depend on what this school supports.</p>
        </aside>
        </div>
      </> : <div className="card empty-state" style={{ marginTop: 22 }}>No book sets are currently available for this school.</div>}
    </>}
  </div></main>;
}
