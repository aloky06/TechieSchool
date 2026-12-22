import Link from "next/link";
import { BookOpen, ArrowUpRight } from "lucide-react";

export default function Header() {
  return (
    <header className="shell topbar">
      <Link href="/" className="brand" aria-label="Techie School home">
        <span className="brand-mark"><BookOpen size={19} strokeWidth={2.5} /></span>
        <span>Techie <span style={{ color: "var(--forest)" }}>School</span></span>
      </Link>
      <nav className="nav-links" aria-label="Main navigation">
        <Link href="/#how-it-works">How it works</Link>
        <Link href="/track">Track order</Link>
        <Link href="/vendor/dashboard">For vendors</Link>
        <Link href="/login" className="button button-primary button-small">Get started <ArrowUpRight size={15} /></Link>
      </nav>
    </header>
  );
}
