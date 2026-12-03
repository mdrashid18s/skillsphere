import Link, { type LinkProps } from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";

export interface SmartLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: LinkProps["href"] | string;
  title?: string;
  children: ReactNode;
}

/**
 * Semantic Link wrapper (HopeFairy pattern): auto-derives accessible `title`, `aria-label`,
 * and safe `rel="noopener noreferrer"` on external URLs so link equity and screen readers stay consistent.
 */
export function SmartLink({ href, title, children, rel, target, ...rest }: SmartLinkProps) {
  const derivedTitle = title ?? (typeof children === "string" ? children : undefined);
  const derivedAria = rest["aria-label"] ?? derivedTitle;
  const hrefStr = typeof href === "string" ? href : "";
  const isExternal = hrefStr.startsWith("http://") || hrefStr.startsWith("https://");

  if (isExternal) {
    return (
      <a
        href={hrefStr}
        title={derivedTitle}
        aria-label={derivedAria}
        target={target ?? "_blank"}
        rel={rel ?? "noopener noreferrer"}
        {...rest}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} title={derivedTitle} aria-label={derivedAria} target={target} rel={rel} {...rest}>
      {children}
    </Link>
  );
}
