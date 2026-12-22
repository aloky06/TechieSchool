"use client";

import { useState } from "react";
import { ArrowRight, School } from "lucide-react";

export default function SchoolCodeEntry() {
  const [code, setCode] = useState("");

  function submit(event) {
    event.preventDefault();
    const schoolCode = code.trim();
    if (schoolCode) {
      const next = `/school/${encodeURIComponent(schoolCode)}`;
      window.location.href = `/login?next=${encodeURIComponent(next)}`;
    }
  }

  return <form onSubmit={submit} style={{ display: "flex", gap: 9, flexWrap: "wrap", marginTop: 16 }}>
    <label htmlFor="school-code-entry" className="sr-only">School code</label>
    <div style={{ position: "relative", flex: "1 1 190px" }}>
      <School size={16} style={{ position: "absolute", left: 12, top: 14, color: "#80908a" }} />
      <input id="school-code-entry" className="field" required value={code} onChange={(event) => setCode(event.target.value)} placeholder="Enter your school code" style={{ paddingLeft: 37 }} />
    </div>
    <button className="button button-lime">View school shop <ArrowRight size={15} /></button>
  </form>;
}
