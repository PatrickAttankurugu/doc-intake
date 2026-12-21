"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <>
      {items.map((n) => {
        const current = n.href === "/" ? pathname === "/" || pathname.startsWith("/documents") : pathname.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={current ? "page" : undefined}
            className={current ? "text-ink font-medium" : "text-muted hover:text-ink"}
          >
            {n.label}
          </Link>
        );
      })}
    </>
  );
}
