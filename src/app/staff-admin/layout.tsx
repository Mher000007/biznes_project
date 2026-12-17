import type { Metadata } from "next";
import AdminLayoutClient from "@/app/admin-secure/AdminLayoutClient";

export const metadata: Metadata = {
  title: "Treeo Staff Console",
  robots: {
    index: false,
    follow: false,
  },
};

export default function StaffAdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminLayoutClient>{children}</AdminLayoutClient>;
}

