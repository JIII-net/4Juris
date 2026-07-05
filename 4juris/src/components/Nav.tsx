"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/today", label: "Today" },
  { href: "/cases", label: "Cases" },
  { href: "/quick-add", label: "+", plus: true },
  { href: "/money", label: "Money" },
  { href: "/sent", label: "Sent" },
];

export default function Nav() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Primary">
      {tabs.map((t) =>
        t.plus ? (
          <Link key={t.href} href={t.href} aria-label="Quick add">
            <span className="plus" aria-hidden>+</span>
          </Link>
        ) : (
          <Link key={t.href} href={t.href}
            className={path.startsWith(t.href) ? "active" : ""}
            aria-current={path.startsWith(t.href) ? "page" : undefined}>
            {t.label}
          </Link>
        ),
      )}
    </nav>
  );
}
