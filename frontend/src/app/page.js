import Link from "next/link";
import { ArrowRight, BadgeCheck, BookOpenCheck, Boxes, MapPin, ShieldCheck, Truck } from "lucide-react";
import SchoolCodeEntry from "@/components/SchoolCodeEntry";

const features = [
  [BookOpenCheck, "The right books, together", "School-aligned book sets make it easier to find exactly what your student needs."],
  [Truck, "Know what’s next", "Follow your order from placement to ready for pickup with clear status updates."],
  [ShieldCheck, "A calmer checkout", "Choose online payment or cash on delivery where available. Your school’s options are shown at checkout."],
];

export default function Home() {
  return (
    <main>
      <section className="hero">
        <div className="shell hero-grid">
          <div>
            <span className="eyebrow">School shopping, made simple</span>
            <h1>One less thing<br />on your <em>school list.</em></h1>
            <p className="hero-copy">Find your school’s book sets, place an order in minutes, and stay in the loop all the way to pickup.</p>
            <div className="hero-actions">
              <Link className="button button-primary" href="/login">Get started <ArrowRight size={17} /></Link>
              <Link className="button button-outline" href="/track"><MapPin size={16} /> Track an order</Link>
            </div>
            <div className="hero-note"><div className="avatar-stack"><span className="avatar-dot" /><span className="avatar-dot" /><span className="avatar-dot" /><span className="avatar-dot" /></div><span>Less searching. More school-ready days.</span></div>
          </div>
          <div className="hero-art" aria-label="Illustration of a stack of school books">
            <div className="art-blob">
              <div className="book-stack"><div className="book one" /><div className="book two" /><div className="book three"><BookOpenCheck size={27} color="#186a58" /><div className="book-title">READY<br />FOR SCHOOL</div><div className="book-sub">A brighter start to every term</div></div></div>
            </div>
            <div className="floating-tag tag-top"><span className="tag-icon"><BadgeCheck size={18} /></span><span><strong>School-approved</strong>Book sets that fit</span></div>
            <div className="floating-tag tag-bottom"><span className="tag-icon"><Boxes size={18} /></span><span><strong>Order in one place</strong>Books, without the bustle</span></div>
          </div>
        </div>
      </section>
      <section id="how-it-works" className="section shell">
        <div className="section-heading"><div><span className="eyebrow">A little more organized</span><h2>School essentials,<br />without the scramble.</h2></div><p>Techie School connects families, schools, and local vendors around one simple task: getting students ready for class.</p></div>
        <div className="feature-grid">{features.map(([Icon, title, copy]) => <article className="feature-card" key={title}><div className="feature-icon"><Icon size={20} /></div><h3>{title}</h3><p>{copy}</p></article>)}</div>
      </section>
      <section className="shell" style={{ paddingBottom: 75 }}>
        <div className="cta-band"><div><h2>Start with your school.</h2><p>Enter the school code from your school notice or QR link.</p><SchoolCodeEntry /></div><Link className="button button-lime" href="/login">Parent sign in <ArrowRight size={16} /></Link></div>
      </section>
      <footer className="footer"><div className="shell" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><span>© {new Date().getFullYear()} Techie School</span><span>Helping families feel ready for the school year.</span></div></footer>
    </main>
  );
}
