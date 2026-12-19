"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import SeatPackageCustomizer from "@/components/packages/SeatPackageCustomizer";
import { getApiUrl } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { ArrowLeft, Loader2, Utensils } from "lucide-react";

export default function PackageDetailPage() {
  const params = useParams();
  const packageId = typeof params?.id === "string" ? params.id : "";
  const { locale } = useI18n();

  const [loading, setLoading] = useState(true);
  const [offerData, setOfferData] = useState<any>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!packageId) return;
    let active = true;
    setLoading(true);
    setNotFound(false);

    axios
      .get(`${getApiUrl()}/offers/${packageId}`)
      .then((res) => {
        if (!active) return;
        if (res.data?.success && res.data?.data) {
          setOfferData(res.data.data);
        } else {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [packageId]);

  return (
    <div className="min-h-screen flex flex-col bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <Navbar />
      <main className="flex-1 pt-20 pb-16">
        {loading ? (
          <div className="flex flex-col items-center justify-center min-h-[55vh] gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
            <p className="text-sm text-[hsl(var(--muted-foreground))]">
              {locale === "hy" ? "Բեռնվում է փաթեթի մանրամասները..." : "Loading package details..."}
            </p>
          </div>
        ) : notFound || !offerData?.business ? (
          <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[hsl(var(--muted))] mx-auto flex items-center justify-center text-[hsl(var(--muted-foreground))]">
              <Utensils className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold">
              {locale === "hy" ? "Փաթեթը չի գտնվել" : "Package not found"}
            </h1>
            <p className="text-sm text-[hsl(var(--muted-foreground))]">
              {locale === "hy"
                ? "Հնարավոր է այս փաթեթը հեռացվել է կամ ժամանակավորապես անհասանելի է։"
                : "This event package may have been removed or is temporarily unavailable."}
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{locale === "hy" ? "Վերադառնալ գլխավոր էջ" : "Back to Homepage"}</span>
            </Link>
          </div>
        ) : (
          <SeatPackageCustomizer rawOffer={offerData} business={offerData.business} />
        )}
      </main>
      <Footer />
    </div>
  );
}
