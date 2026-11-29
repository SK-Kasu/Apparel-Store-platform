import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Staff | Radiant Regalia Collection"
};

export default function StaffLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
