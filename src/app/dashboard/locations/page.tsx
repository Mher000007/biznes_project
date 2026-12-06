"use client";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useAlert } from "@/context/AlertContext";
import api from "@/lib/api";
import { compressImageFile } from "@/lib/imageUtils";
import {
  MapPin,
  Plus,
  Trash2,
  Edit2,
  Star,
  Clock,
  Phone,
  Camera,
  X,
  Search,
  CheckCircle2,
  ExternalLink,
  CalendarDays,
  Loader2,
} from "lucide-react";
import { LocationSelect } from "@/components/ui/LocationSelect";
import { InternationalPhoneInput } from "@/components/ui/InternationalPhoneInput";
import { useI18n } from "@/i18n";
import dynamic from "next/dynamic";
import Link from "next/link";

const LeafletMap = dynamic(() => import("@/components/map/LeafletMap"), { ssr: false });
const LocationPicker = dynamic(() => import("@/components/map/LocationPicker"), { ssr: false });

interface OperatingHourEntry {
  day: string;
  open: string;
  close: string;
  closed: boolean;
}

const DEFAULT_BRANCH_HOURS: OperatingHourEntry[] = [
  { day: "Monday", open: "10:00", close: "23:00", closed: false },
  { day: "Tuesday", open: "10:00", close: "23:00", closed: false },
  { day: "Wednesday", open: "10:00", close: "23:00", closed: false },
  { day: "Thursday", open: "10:00", close: "23:00", closed: false },
  { day: "Friday", open: "10:00", close: "23:59", closed: false },
  { day: "Saturday", open: "10:00", close: "23:59", closed: false },
  { day: "Sunday", open: "10:00", close: "23:00", closed: false },
];

interface Location {
  _id: string;
  name: string;
  description?: string;
  address: string;
  city: string;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  phone?: string;
  workingHours?: string;
  operatingHours?: OperatingHourEntry[];
  coverImage?: string;
  images?: string[];
  rating?: number;
  reviewCount?: number;
  bookingCount?: number;
  isPrimary: boolean;
  active?: boolean;
  status?: "approved" | "pending_review" | "rejected";
  externalPlaceId?: { _id: string; name: string } | string | null;
  requestedExternalPlaceId?: { _id: string; name: string } | string | null;
}

export default function DashboardLocations() {
  const { t, locale } = useI18n();
  const lang: "hy" | "en" | "ru" = locale === "en" || locale === "ru" ? locale : "hy";
  const { currentUser } = useAuth();
  const { showAlert } = useAlert();

  const [locations, setLocations] = useState<Location[]>([]);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [businessSlug, setBusinessSlug] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<{
    name: string;
    description: string;
    address: string;
    city: string;
    phone: string;
    workingHours: string;
    operatingHours: OperatingHourEntry[];
    coverImage: string;
    images: string[];
    isPrimary: boolean;
    active: boolean;
    coordinates: { latitude: number; longitude: number };
    requestedExternalPlaceId?: string;
  }>({
    name: "",
    description: "",
    address: "",
    city: "",
    phone: "",
    workingHours: "",
    operatingHours: DEFAULT_BRANCH_HOURS,
    coverImage: "",
    images: [],
    isPrimary: false,
    active: true,
    coordinates: { latitude: 40.1872, longitude: 44.5152 },
  });

  // External place lookup inside Add/Edit branch modal
  const [extQuery, setExtQuery] = useState("");
  const [extResults, setExtResults] = useState<any[]>([]);
  const [searchingExt, setSearchingExt] = useState(false);
  const [selectedMapLinkLabel, setSelectedMapLinkLabel] = useState("");

  const photoInputRef = useRef<HTMLInputElement>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchLocations = async () => {
    try {
      setLoading(true);
      let bId = businessId || (currentUser as any)?.businessId || (currentUser as any)?.business?._id;
      if (!bId || !businessSlug) {
        const bizRes = await api.get("/businesses/me/all");
        const firstBiz = bizRes.data?.data?.[0];
        if (firstBiz) {
          bId = firstBiz._id;
          setBusinessSlug(firstBiz.slug || "");
        }
      }

      if (bId) {
        setBusinessId(bId);
        const res = await api.get(`/businesses/${bId}/locations?includeInactive=true&withStats=true`);
        setLocations(res.data.data || []);
      }
    } catch (err) {
      console.error("Failed to fetch locations", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLocations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  useEffect(() => {
    if (isModalOpen || deleteTargetId) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isModalOpen, deleteTargetId]);

  useEffect(() => {
    const q = extQuery.trim();
    if (q.length < 2) {
      setExtResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearchingExt(true);
      try {
        const res = await api.get(`/locations/horeca/search?q=${encodeURIComponent(q)}`);
        if (active && res.data?.success) {
          setExtResults(res.data.results || []);
        }
      } catch {
        if (active) setExtResults([]);
      } finally {
        if (active) setSearchingExt(false);
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [extQuery]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 8 - formData.images.length);
    const toProcess = files.slice(0, remainingSlots);
    if (toProcess.length === 0) {
      showAlert({
        message: lang === "hy" ? "Մասնաճյուղի համար կարող եք կցել առավելագույնը 8 նկար" : "Maximum 8 photos per branch",
        type: "error",
      });
      return;
    }

    try {
      const compressed = await Promise.all(
        toProcess.map((f) => compressImageFile(f, { maxWidth: 1200, maxHeight: 800, quality: 0.78 }))
      );
      setFormData((prev) => {
        const nextImages = [...prev.images, ...compressed].slice(0, 8);
        return {
          ...prev,
          images: nextImages,
          coverImage: prev.coverImage || nextImages[0] || "",
        };
      });
    } catch {
      showAlert({ message: "Failed to process image upload", type: "error" });
    } finally {
      if (e.target) e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessId) return;
    setSaving(true);

    try {
      const openDays = formData.operatingHours.filter((d) => !d.closed);
      const summaryHours =
        openDays.length > 0 ? `${openDays[0].open} - ${openDays[0].close}` : "Closed";

      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        address: formData.address.trim(),
        city: formData.city.trim(),
        phone: formData.phone.trim() || "",
        workingHours: formData.workingHours.trim() || summaryHours,
        operatingHours: formData.operatingHours,
        coverImage: formData.coverImage || formData.images[0] || "",
        images: formData.images,
        isPrimary: formData.isPrimary,
        active: formData.active,
        coordinates: formData.coordinates,
        ...(formData.requestedExternalPlaceId ? { requestedExternalPlaceId: formData.requestedExternalPlaceId } : {}),
      };

      if (editingId) {
        await api.put(`/businesses/locations/${editingId}`, payload);
      } else {
        await api.post(`/businesses/${businessId}/locations`, payload);
      }

      setIsModalOpen(false);
      setEditingId(null);
      fetchLocations();
    } catch (err: any) {
      console.error("Failed to save location", err);
      showAlert({ message: err.response?.data?.message || "Error saving location", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await api.delete(`/businesses/locations/${deleteTargetId}`);
      setDeleteTargetId(null);
      fetchLocations();
    } catch (err: any) {
      showAlert({ message: err.response?.data?.message || "Error deleting location", type: "error" });
    } finally {
      setIsDeleting(false);
    }
  };

  const openEdit = (loc: Location) => {
    setFormData({
      name: loc.name,
      description: loc.description || "",
      address: loc.address,
      city: loc.city,
      phone: loc.phone || "",
      workingHours: loc.workingHours || "",
      operatingHours:
        Array.isArray(loc.operatingHours) && loc.operatingHours.length === 7
          ? loc.operatingHours
          : DEFAULT_BRANCH_HOURS,
      coverImage: loc.coverImage || loc.images?.[0] || "",
      images: Array.isArray(loc.images) ? loc.images : loc.coverImage ? [loc.coverImage] : [],
      isPrimary: loc.isPrimary,
      active: loc.active !== false,
      coordinates: loc.coordinates || { latitude: 40.1872, longitude: 44.5152 },
    });
    setExtQuery("");
    setExtResults([]);
    setSelectedMapLinkLabel(
      typeof loc.requestedExternalPlaceId === "object" && loc.requestedExternalPlaceId?.name
        ? loc.requestedExternalPlaceId.name
        : ""
    );
    setEditingId(loc._id);
    setIsModalOpen(true);
  };

  const openAdd = () => {
    setFormData({
      name: "",
      description: "",
      address: "",
      city: "Yerevan",
      phone: "",
      workingHours: "",
      operatingHours: DEFAULT_BRANCH_HOURS,
      coverImage: "",
      images: [],
      isPrimary: locations.length === 0,
      active: true,
      coordinates: { latitude: 40.1872, longitude: 44.5152 },
    });
    setExtQuery("");
    setExtResults([]);
    setSelectedMapLinkLabel("");
    setEditingId(null);
    setIsModalOpen(true);
  };

  if (!loading && !businessId) {
    return <div className="p-8">Please complete your business profile first.</div>;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t.dashboard.locations.myLocations}</h1>
          <p className="text-[hsl(var(--muted-foreground))]">{t.dashboard.locations.manageBranches}</p>
        </div>
        <button onClick={openAdd} className="btn-primary flex items-center gap-2 self-start sm:self-auto">
          <Plus className="w-4 h-4" /> {t.dashboard.locations.addBranch}
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center p-12">
          <div className="animate-pulse flex items-center gap-2">
            <MapPin className="text-[hsl(var(--primary))]" /> Loading...
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {locations.length > 0 && (
            <div className="rounded-xl border border-[hsl(var(--border))] overflow-hidden bg-[hsl(var(--card))] p-1 shadow-sm">
              <LeafletMap
                center={
                  locations[0]?.coordinates
                    ? [locations[0].coordinates.latitude, locations[0].coordinates.longitude]
                    : [40.1872, 44.5152]
                }
                zoom={12}
                height="280px"
                readonly={true}
                fitAllBounds={true}
                hideRadarControl={true}
                markers={locations.map((loc) => ({
                  id: loc._id,
                  lat: loc.coordinates?.latitude || 40.1872,
                  lng: loc.coordinates?.longitude || 44.5152,
                  name: loc.name,
                  isOpen: loc.active !== false,
                  popupContent: `<b>${loc.name}</b><br/>${loc.address}, ${loc.city}`,
                }))}
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {locations.map((loc) => {
              const cover = loc.coverImage || loc.images?.[0];
              const photoCount = loc.images?.length || (cover ? 1 : 0);
              const isInactive = loc.active === false;

              return (
                <div
                  key={loc._id}
                  className={`border border-[hsl(var(--border))] bg-[hsl(var(--card))] rounded-2xl overflow-hidden shadow-sm relative flex flex-col justify-between ${
                    isInactive ? "opacity-75" : ""
                  }`}
                >
                  {/* Branch Cover Strip */}
                  {cover ? (
                    <div className="relative h-36 w-full bg-[hsl(var(--muted))]">
                      <img src={cover} alt={loc.name} className="w-full h-full object-cover" />
                      <span className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-black/70 text-white flex items-center gap-1">
                        <Camera className="w-3 h-3" /> {photoCount}
                      </span>
                    </div>
                  ) : (
                    <div className="h-24 w-full bg-[hsl(var(--muted))]/40 border-b border-[hsl(var(--border))] flex items-center justify-center text-xs text-[hsl(var(--muted-foreground))] gap-1.5">
                      <Camera className="w-4 h-4 opacity-50" />
                      {lang === "hy" ? "Մասնաճյուղի նկարներ չկան" : "No branch photos yet"}
                    </div>
                  )}

                  <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-lg flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span>{loc.name}</span>
                        </h3>
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                          {loc.isPrimary && (
                            <span className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                              {(t.dashboard.locations as any).primary || "Գլխավոր"}
                            </span>
                          )}
                          {isInactive && (
                            <span className="bg-rose-500/15 text-rose-500 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                              {lang === "hy" ? "Անջատված" : "Inactive"}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-[hsl(var(--muted-foreground))] text-xs mt-1">
                        {loc.address}, {loc.city}
                      </p>

                      {/* Rating + Booking Monitoring Strip */}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          {(loc.rating || 0).toFixed(1)} ({loc.reviewCount || 0})
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 text-xs font-semibold">
                          <CalendarDays className="w-3.5 h-3.5" />
                          {loc.bookingCount || 0} {lang === "hy" ? "ամրագրում" : "bookings"}
                        </span>
                        {loc.externalPlaceId ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> {lang === "hy" ? "Կապված քարտեզում" : "Map linked"}
                          </span>
                        ) : loc.requestedExternalPlaceId ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 text-[10px] font-bold">
                            {lang === "hy" ? "Սպասում է ադմինի կապմանը" : "Pending map link"}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-[hsl(var(--muted-foreground))]">
                        {loc.phone && (
                          <div className="flex items-center gap-2">
                            <Phone className="w-3.5 h-3.5" /> {loc.phone}
                          </div>
                        )}
                        {loc.workingHours && (
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5" /> {loc.workingHours}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[hsl(var(--border))] flex items-center justify-between gap-2">
                      {businessSlug ? (
                        <Link
                          href={`/business/${businessSlug}?branch=${loc._id}`}
                          className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                        >
                          {lang === "hy" ? "Դիտել էջն ու կարծիքները" : "View branch & reviews"}
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEdit(loc)}
                          className="px-3 py-1.5 bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] rounded-lg hover:bg-[hsl(var(--border))] transition-colors text-xs font-semibold flex items-center gap-1"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          {lang === "hy" ? "Խմբագրել" : "Edit"}
                        </button>
                        <button
                          onClick={() => setDeleteTargetId(loc._id)}
                          className="p-1.5 bg-red-500/10 text-red-500 rounded-lg hover:bg-red-500/20 transition-colors"
                          aria-label="Delete branch"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {locations.length === 0 && (
              <div className="col-span-full text-center py-12 border-2 border-dashed border-[hsl(var(--border))] rounded-xl text-[hsl(var(--muted-foreground))]">
                <MapPin className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p>No locations added yet.</p>
                <button onClick={openAdd} className="mt-4 text-[hsl(var(--primary))] font-medium hover:underline">
                  Add your first branch
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Branch Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 z-[9999]">
          <div className="bg-[hsl(var(--background))] border border-[hsl(var(--border))] w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl p-6 relative shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">
                {editingId
                  ? lang === "hy"
                    ? "Խմբագրել մասնաճյուղը"
                    : "Edit Branch"
                  : t.dashboard.locations.addNewBranch}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Optional Map Lookup for linking branch to existing unclaimed ExternalPlace */}
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 space-y-2">
                <label className="block text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {lang === "hy"
                    ? "Կապել քարտեզի չգրանցված մասնաճյուղի հետ (ըստ ցանկության)"
                    : "Link to existing map listing (optional)"}
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[hsl(var(--muted-foreground))] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={extQuery}
                    onChange={(e) => setExtQuery(e.target.value)}
                    placeholder={
                      lang === "hy"
                        ? "Որոնել քարտեզից (օր. մասնաճյուղի անուն կամ հասցե)..."
                        : "Search existing map venue..."
                    }
                    className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] pl-9 pr-8 py-2 text-xs outline-none focus:border-emerald-500"
                  />
                  {searchingExt && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500" />
                  )}
                </div>
                {selectedMapLinkLabel && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    ✓ {lang === "hy" ? "Քարտեզից կապման հայտ՝" : "Requested map link:"} {selectedMapLinkLabel}
                  </p>
                )}
                {extResults.length > 0 && (
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] divide-y divide-[hsl(var(--border))]">
                    {extResults.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        disabled={item.alreadyRegistered}
                        onClick={() => {
                          if (!item.externalPlaceId) return;
                          setFormData((prev) => ({
                            ...prev,
                            name: prev.name || item.name,
                            address: item.address || prev.address,
                            city: item.city || prev.city || "Yerevan",
                            coordinates:
                              typeof item.lat === "number" && typeof item.lng === "number"
                                ? { latitude: item.lat, longitude: item.lng }
                                : prev.coordinates,
                            requestedExternalPlaceId: item.externalPlaceId,
                          }));
                          setSelectedMapLinkLabel(item.name);
                          setExtResults([]);
                          setExtQuery("");
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-emerald-500/10 disabled:opacity-50 flex items-center justify-between"
                      >
                        <span className="truncate font-medium">
                          {item.name} {item.address ? `• ${item.address}` : ""}
                        </span>
                        <span className="text-[10px] font-bold shrink-0 ml-2 text-emerald-600">
                          {item.alreadyRegistered ? "Արդեն ցանցում է" : "Կցել"}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left Column: Details */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">{t.dashboard.locations.branchNameLabel} *</label>
                    <input
                      type="text"
                      className="w-full form-input"
                      placeholder={t.dashboard.locations.branchNamePlaceholder}
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t.dashboard.locations.cityRegion} *</label>
                    <LocationSelect
                      required
                      className="w-full form-input"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder={t.dashboard.locations.selectCity}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t.dashboard.locations.streetAddress} *</label>
                    <input
                      type="text"
                      className="w-full form-input"
                      placeholder={t.dashboard.locations.streetAddressPlaceholder}
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t.dashboard.locations.phone}</label>
                    <InternationalPhoneInput
                      value={formData.phone}
                      onChange={(e164) => setFormData({ ...formData, phone: e164 })}
                      compact
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      {lang === "hy" ? "Մասնաճյուղի նկարագրություն" : "Branch Note / Description"}
                    </label>
                    <textarea
                      rows={2}
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder={lang === "hy" ? "Օր․ Տերասա, VIP սրահ, կայանատեղի..." : "Terrace, VIP hall, parking..."}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-transparent px-3 py-2 text-xs outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="flex flex-wrap gap-4 pt-1">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.isPrimary}
                        onChange={(e) => setFormData({ ...formData, isPrimary: e.target.checked })}
                      />
                      <span>{t.dashboard.locations.setPrimary}</span>
                    </label>
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.active}
                        onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                      />
                      <span>{lang === "hy" ? "Մասնաճյուղը բաց է / ակտիվ է" : "Branch is active"}</span>
                    </label>
                  </div>
                </div>

                {/* Right Column: Map */}
                <div className="flex flex-col">
                  <label className="block text-sm font-medium mb-1">{t.dashboard.locations.pinOnMap} *</label>
                  <div className="h-[320px] rounded-xl overflow-hidden border border-[hsl(var(--border))]">
                    <LocationPicker
                      lat={formData.coordinates.latitude}
                      lng={formData.coordinates.longitude}
                      onLocationChange={(newLat, newLng, addr, extractedCity) => {
                        setFormData((prev) => ({
                          ...prev,
                          coordinates: { latitude: newLat, longitude: newLng },
                          address: addr ? addr.split(",").slice(0, 2).join(",").trim() : prev.address,
                          ...(extractedCity ? { city: extractedCity } : {}),
                        }));
                      }}
                      height="100%"
                    />
                  </div>
                </div>
              </div>

              {/* Branch Photos Gallery Upload */}
              <div className="rounded-xl border border-[hsl(var(--border))] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Camera className="w-4 h-4 text-emerald-500" />
                      {lang === "hy" ? "Մասնաճյուղի լուսանկարներ (առավելագույնը 8)" : "Branch Photos (up to 8)"}
                    </h3>
                    <p className="text-[11px] text-[hsl(var(--muted-foreground))]">
                      {lang === "hy"
                        ? "Սեղմեք աստղի վրա՝ հիմնական նկարը (Cover) ընտրելու համար"
                        : "Click the star on a photo to make it the branch cover photo"}
                    </p>
                  </div>
                  <div>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={formData.images.length >= 8}
                      onClick={() => photoInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-500/20 disabled:opacity-40"
                    >
                      + {lang === "hy" ? "Ավելացնել նկարներ" : "Add Photos"}
                    </button>
                  </div>
                </div>

                {formData.images.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {formData.images.map((imgUrl, idx) => {
                      const isCover = formData.coverImage === imgUrl;
                      return (
                        <div key={idx} className="relative h-24 rounded-xl overflow-hidden border border-[hsl(var(--border))] group">
                          <img src={imgUrl} alt={`Branch ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setFormData((prev) => ({ ...prev, coverImage: imgUrl }))}
                            title="Set as cover"
                            className={`absolute top-1.5 left-1.5 p-1 rounded-full shadow ${
                              isCover ? "bg-amber-400 text-slate-950" : "bg-black/60 text-white hover:bg-amber-400"
                            }`}
                          >
                            <Star className="w-3 h-3 fill-current" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => {
                                const filtered = prev.images.filter((_, i) => i !== idx);
                                return {
                                  ...prev,
                                  images: filtered,
                                  coverImage: prev.coverImage === imgUrl ? filtered[0] || "" : prev.coverImage,
                                };
                              })
                            }
                            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-rose-600 text-white shadow opacity-90 hover:opacity-100"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Branch Operating Hours */}
              <div className="rounded-xl border border-[hsl(var(--border))] p-4 space-y-3">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-500" />
                  {lang === "hy" ? "Մասնաճյուղի աշխատանքային ժամեր" : "Branch Operating Hours"}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {formData.operatingHours.map((entry, idx) => (
                    <div key={entry.day} className="flex items-center justify-between gap-2 rounded-lg border border-[hsl(var(--border))]/70 px-3 py-1.5 text-xs">
                      <span className="font-semibold w-20 shrink-0">{entry.day.slice(0, 3)}</span>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!entry.closed}
                          onChange={(e) => {
                            const updated = [...formData.operatingHours];
                            updated[idx] = { ...entry, closed: !e.target.checked };
                            setFormData({ ...formData, operatingHours: updated });
                          }}
                        />
                        <span>{!entry.closed ? (lang === "hy" ? "Բաց" : "Open") : (lang === "hy" ? "Փակ" : "Closed")}</span>
                      </label>
                      {!entry.closed && (
                        <div className="flex items-center gap-1">
                          <input
                            type="time"
                            value={entry.open}
                            onChange={(e) => {
                              const updated = [...formData.operatingHours];
                              updated[idx] = { ...entry, open: e.target.value };
                              setFormData({ ...formData, operatingHours: updated });
                            }}
                            className="rounded border border-[hsl(var(--border))] bg-transparent px-1 py-0.5 text-[11px]"
                          />
                          <span>-</span>
                          <input
                            type="time"
                            value={entry.close}
                            onChange={(e) => {
                              const updated = [...formData.operatingHours];
                              updated[idx] = { ...entry, close: e.target.value };
                              setFormData({ ...formData, operatingHours: updated });
                            }}
                            className="rounded border border-[hsl(var(--border))] bg-transparent px-1 py-0.5 text-[11px]"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[hsl(var(--border))]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg hover:bg-[hsl(var(--muted))] transition-colors"
                >
                  {t.dashboard.locations.cancel}
                </button>
                <button type="submit" disabled={saving} className="btn-primary px-6 py-2 text-sm font-medium disabled:opacity-50">
                  {saving ? "..." : t.dashboard.locations.saveBranch}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetId && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 z-[9999]">
          <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] w-full max-w-sm rounded-2xl p-6 relative shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[hsl(var(--foreground))] mb-1">Ջնջե՞լ մասնաճյուղը</h3>
              <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
                Արդյո՞ք ցանկանում եք ջնջել այս մասնաճյուղը: Այս գործողությունը հնարավոր չէ հետ շրջել:
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetId(null)}
                className="flex-1 px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] text-xs font-semibold text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] transition-colors cursor-pointer"
              >
                Չեղարկել
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isDeleting}
                className="flex-1 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-all shadow-md disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? "Ջնջվում է..." : "Այո, ջնջել"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
