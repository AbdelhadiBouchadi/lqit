import type { Route } from "next";
import Link from "next/link";

interface Props {
  question: string;
  label: string;
  href: Route;
}

/** The line under an auth form that leads to the other one: «Pas encore de compte ? Créer un compte». */
export const AuthSwitchLink = ({ question, label, href }: Props) => (
  <p className="text-[13.5px] text-muted-foreground">
    {question}{" "}
    <Link
      href={href}
      className="rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {label}
    </Link>
  </p>
);
