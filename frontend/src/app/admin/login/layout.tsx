import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign in | Radiant Regalia Collection"
};

export default function LoginLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
