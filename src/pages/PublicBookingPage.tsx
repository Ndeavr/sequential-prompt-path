import { SuggestedInput } from "@/components/ui/SuggestedInput";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { frCA, enCA } from "date-fns/locale";
import { bookingContact, bookingGreeting } from "@/lib/bookingContact";
import paintingPhoto from "@/assets/trades/painting.jpg";
import { PUBLIC_PHONE } from "@/config/publicContact";
import { prepareReceipt } from "@/lib/directPaintingReceipt";
import { hasConsent } from "@/lib/cookieConsent";
import { measurePaintingCall, isPaintingAdLanding } from "@/lib/paintingCampaign";
import { useProperties, useCreateProperty } from "@/hooks/useProperties";
import { useUpdateProfile } from "@/hooks/useProfile";
import { saveReturnPath } from "@/lib/authReturn";
import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, Camera, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { EmailInput } from "@/components/ui/email-input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { useAuthSession } from "@/stores/authSessionStore";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { readAtticBooking } from "@/services/atticProjectHandoff";
import { requestedContractorDisplay, requestedContractorCopy, validatedGoogleMapsUrl } from "@/lib/brand/canonicalContractor";

import { useHomeownerContractorCompatibility } from "@/hooks/useContractorPublicPage";
import { BookingHeroCard } from "@/components/booking/BookingHeroCard";
import { TrustStrip } from "@/components/booking/TrustStrip";
import { AppointmentTypeCard } from "@/components/booking/AppointmentTypeCard";
import { SmartRecommendationBanner } from "@/components/booking/SmartRecommendationBanner";
import { DateSelector } from "@/components/booking/DateSelector";
import { RankedTimeSlotGrid } from "@/components/booking/RankedTimeSlotGrid";
import { BookingSummaryCard } from "@/components/booking/BookingSummaryCard";
import { BookingConfirmationCard } from "@/components/booking/BookingConfirmationCard";
import { SignatureFooter } from "@/components/booking/SignatureFooter";
import { PaidAppointmentBadge } from "@/components/booking/PaidAppointmentBadge";
import { PaidValueProposition } from "@/components/booking/PaidValueProposition";
import { BookingPhotoUpload } from "@/components/booking/BookingPhotoUpload";
import { AlexBookingBubble } from "@/components/booking/AlexBookingBubble";
import { BookingStickySummary } from "@/components/booking/BookingStickySummary";
import {
  computeSmartSlots, ISR_BOOKING_ID, zonedDayKey, zonedParts, zonedWallTime,
  fetchAppointmentTypes,
  fetchAvailability,
  type AppointmentType,
  type SlotCandidate,
  type AvailabilitySlot,
} from "@/services/bookingSlotEngine";

function overlapsYearEndClosure(slot: SlotCandidate) {
  // Quebec is on EST throughout these four dates. Intervals are half-open.
  return ["2026-12-24","2026-12-25","2026-12-31","2027-01-01"].some(day => {
    const midnight = Date.parse(day + "T00:00:00-05:00");
    return +slot.start < midnight + 86400000 && +slot.end > midnight;
  });
}

type BookingStep = "types" | "date" | "slots" | "info" | "photos" | "summary" | "confirmed";

interface ContractorInfo {
  id: string;
  business_name: string;
  specialty: string | null;
  city: string | null;
  logo_url: string | null;
  rating: number | null;
  review_count: number | null;
  google_business_url: string | null;
  public_status: string | null;
  admin_verified: boolean | null;
  slug: string | null;
  phone: string | null;
}

const stepAnimation = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.3, ease: "easeOut" as const },
};

const STEP_LABELS: Record<BookingStep, string> = {
  types: "Choisir le type",
  date: "Choisir la date",
  slots: "Choisir l'heure",
  info: "Vos informations",
  photos: "Photos",
  summary: "Confirmation",
  confirmed: "Confirmé!",
};

const PROGRESS_STEPS: BookingStep[] = ["types", "date", "slots", "info", "photos", "summary"];

export default function PublicBookingPage() {
  const { session } = useAuthSession();
  return <BookingForAccount key={session?.user.id ?? "guest"} />;
}

async function bookingImage(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [.79, .59, .38]) {
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.startsWith("data:image/jpeg;base64,") && url.length < 540000) return url;
    }
    throw new Error("image_size");
  } finally { bitmap.close(); }
}

function BookingForAccount() {
  const { slug, typeSlug } = useParams<{ slug: string; typeSlug?: string }>();
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuthSession();
  const { lang: preferredLang } = useLanguage();
  const adQuery = new URLSearchParams(window.location.search);
  const lang = slug === "la-boite-a-outils" && adQuery.get("lang") === "fr"
    ? "fr" : preferredLang;
  const received = lang === "en" ? "Request received" : "Demande reçue";
  const atticBooking = readAtticBooking(slug, session?.user.id, lang);

  const [step, setStep] = useState<BookingStep>("types");
  const [contractor, setContractor] = useState<ContractorInfo | null>(null);
  const { data: compatibility } = useHomeownerContractorCompatibility(contractor?.slug === slug ? contractor?.id : undefined);
  const [unavailable, setUnavailable] = useState(false);
  const [types, setTypes] = useState<AppointmentType[]>([]);
  const [typesLoaded, setTypesLoaded] = useState(false);
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);
  const [selectedType, setSelectedType] = useState<AppointmentType | null>(null);
  const simpleTimes = slug === "la-boite-a-outils" && selectedType?.slug === "soumission-gratuite";
  const paintingEstimate = slug === "la-boite-a-outils" && selectedType?.slug === "soumission-gratuite" && selectedType.is_free;
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [slots, setSlots] = useState<SlotCandidate[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<SlotCandidate | null>(null);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);

  // Form fields
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [title, setTitle] = useState("");
  const [editEmail, setEditEmail] = useState(false);
  const [savedEmail, setSavedEmail] = useState("");
  const clientName = [first.trim(), last.trim()].filter(Boolean).join(" ");
  const edited = useRef(new Set<string>());
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [address, setAddress] = useState(atticBooking?.address ?? "");
  const [city, setCity] = useState(atticBooking?.city ?? "");
  const [notes, setNotes] = useState(atticBooking?.notes ?? "");
  const atticApplied = useRef(Boolean(atticBooking));
  useEffect(() => {
    if (atticApplied.current) return;
    const resumed = readAtticBooking(slug, session?.user.id, lang);
    if (!resumed) return;
    atticApplied.current = true;
    setAddress(previous => previous || resumed.address);
    setCity(previous => previous || resumed.city);
    setNotes(previous => previous || resumed.notes);
  }, [slug, session?.user.id, lang]);

  useEffect(() => {
    const user = session?.user;
    if (!user || authLoading) return;
    let active = true;
    const fill = (p: Parameters<typeof bookingContact>[0]) => {
      if (!active) return;
      const contact = bookingContact(p, user.email_confirmed_at ? user.email : undefined,
        user.phone_confirmed_at ? user.phone : undefined);
      if (!edited.current.has("first")) setFirst(contact.first);
      if (!edited.current.has("last")) setLast(contact.last);
      if (!edited.current.has("phone")) setClientPhone(contact.phone);
      if (!edited.current.has("email")) {
        setClientEmail(contact.email);
        setSavedEmail(contact.email);
      }
      if (!edited.current.has("title")) setTitle(contact.salutation);
    };
    fill({});
    supabase.from("profiles").select("first_name,last_name,full_name,salutation,email,phone")
      .eq("user_id", user.id).maybeSingle().then(({data}) => { if (data) fill(data); });
    return () => { active = false; };
  }, [session?.user.id, authLoading]);

  // Réno-Bulles hands off an owned property ID, never an address in the URL.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get("source") !== "reno-bulles" || authLoading) return;
    if (!session?.user.id) {
      navigate("/login?returnTo=" + encodeURIComponent(window.location.pathname + window.location.search)); return;
    }
    const propertyId = query.get("property");
    if (!propertyId || !/^[0-9a-f-]{36}$/i.test(propertyId)) { navigate("/reno-bulles#address"); return; }
    let active = true;
    supabase.from("properties").select("address,city").eq("id", propertyId)
      .eq("user_id", session.user.id).eq("is_active", true).maybeSingle()
      .then(({data,error}) => {
        if (!active) return;
        if (error || !data?.address || !data.city) {
          toast.error("Veuillez confirmer l’adresse de votre propriété.");
          navigate("/reno-bulles#address"); return;
        }
        setAddress(data.address); setCity(data.city);
      });
    return () => { active = false; };
  }, [session?.user.id, authLoading, navigate]);

  // Signature tier — fallback to true for premium experience
  const isSignature = true;

  // Load contractor + types
  useEffect(() => {
    if (!slug || authLoading) return;
    let active = true;
    setUnavailable(false);
    setTypesLoaded(false);
    (async () => {
      // Direct links use publication and booking permissions for guests and members alike.
      // Recommendation visibility is a separate decision made by Clara.
      const { data } = await supabase.rpc("get_contractor_public_profile", { _slug: slug });
      if (!active) return;
      const page = data as unknown as {
        public_page?: { is_published?: boolean };
        contractor?: Omit<ContractorInfo, "admin_verified"> & {
          is_published?: boolean;
          booking_page_published?: boolean;
          booking_enabled?: boolean;
          is_accepting_appointments?: boolean;
        };
      } | null;
      const pro = page?.contractor;
      const c = page?.public_page?.is_published === true && pro?.is_published === true &&
        pro.booking_page_published === true && pro.booking_enabled === true &&
        pro.is_accepting_appointments === true && pro.id && pro.business_name &&
        ["verified_active", "published_pending_verification"].includes(pro.public_status || "")
        ? { ...pro, admin_verified: null } : null;
      if (!c) {
        setUnavailable(true);
        toast.error("Entrepreneur introuvable");
        return;
      }
      setContractor(c as unknown as ContractorInfo);

      const t = (await fetchAppointmentTypes(c.id)).map(type => ({
        ...type,
        short_description: requestedContractorCopy(c!.slug, type.short_description),
        long_description: requestedContractorCopy(c.slug, type.long_description),
      }));
      if (!active) return;
      setTypes(t);
      setTypesLoaded(true);

      if (typeSlug) {
        const match = t.find((tp) => tp.slug === typeSlug);
        if (match) {
          if (c.slug === "la-boite-a-outils" && match.slug === "soumission-gratuite" && match.is_free && !adQuery.has("resumeBooking")) { setStep("types"); }
          else {
            setSelectedType(match);
            setStep(c.id === ISR_BOOKING_ID || match.location_mode === "client_address" || (c.slug === "la-boite-a-outils" && match.slug === "soumission-gratuite") ? "info" : "date");
          }
        }
      }

    })().catch(() => { if (active) setUnavailable(true); });
    return () => { active = false; };
  }, [slug, typeSlug, authLoading, session?.user.id]);

  const singleVisit = contractor?.id === ISR_BOOKING_ID;
  const routeCity = singleVisit ? city.trim() : "";
  const [weekday, setWeekday] = useState(() => /^[0-6]$/.test(adQuery.get("weekday") ?? "") ? adQuery.get("weekday")! : "");
  const [timeChoice, setTimeChoice] = useState(() => /^(after17|([01]\d|2[0-3]):[03]0)$/.test(adQuery.get("time") ?? "") ? adQuery.get("time")! : "");
  const restrictions = {
    requestedWeekday: weekday ? Number(weekday) : undefined,
    afterMinute: timeChoice === "after17" ? 1020 : undefined,
    requestedMinute: timeChoice.includes(":") ? Number(timeChoice.slice(0,2))*60 + Number(timeChoice.slice(3)) : undefined,
  };
  const [suggestionPage, setSuggestionPage] = useState(0);
  const [showMonth, setShowMonth] = useState(false);
  const properties = useProperties();
  const createProperty = useCreateProperty();
  const updateProfile = useUpdateProfile();
  const savedHomes = (properties.data ?? []).filter(p => p.user_id === session?.user.id && p.address?.trim() && p.city?.trim());
  const [addressChoice, setAddressChoice] = useState("");
  const [editContact, setEditContact] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const savedFirstHome = useRef(false);
  const visit = singleVisit || simpleTimes || selectedType?.location_mode === "client_address";
  const bookingAccount = visit;
  const [confirmedPlace, setConfirmedPlace] = useState("");
  const place = JSON.stringify([session?.user.id, contractor?.id, selectedType?.id, address.trim(), city.trim()]);
  const placeReady = !!session?.user && !!address.trim() && city.trim().length >= 2 && confirmedPlace === place;
  const editPlace = () => {
    setConfirmedPlace("");
    setSlots([]);
    setSelectedDate(null);
    setSelectedSlot(null);
    setShowMonth(false);
    setStep("info");
  };
  const creating = adQuery.get("bookingProfile") === "new";
  useEffect(() => {
    if (!bookingAccount || step !== "info" || !session?.user || addressChoice || properties.isLoading) return;
    const home = savedHomes.find(p => p.address === address && p.city === city) ??
      (!address.trim() ? savedHomes.find(p => p.is_active) ?? savedHomes[0] : undefined);
    if (home) {
      setAddress(home.address);
      setCity(home.city ?? "");
      setAddressChoice(home.id);
    } else setAddressChoice("other");
  }, [step, bookingAccount, properties.data, properties.isLoading, addressChoice, session?.user.id, address, city]);

  const [routeError,setRouteError] = useState(false);
  const chooseDate = () => {
    setShowMonth(false);
    setRouteError(false);
    setSlots([]);
    setSelectedSlot(null);
    setSuggestionPage(0);
    setSelectedDate(null);
    setStep("date");
  };

  useEffect(() => {
    if (!contractor || !selectedType || step !== "date" || singleVisit || simpleTimes || (bookingAccount && !placeReady)) return;
    let active = true;
    fetchAvailability(contractor.id).then(rows => { if (active) setAvailability(rows); })
      .catch(() => { if (active) setUnavailable(true); });
    return () => { active = false; };
  }, [contractor, selectedType, step, singleVisit, simpleTimes, bookingAccount, placeReady]);

  const [refreshDates, setRefreshDates] = useState(0);
  const routeAddress = (singleVisit || simpleTimes) && session?.user.id && step === "date" ? address.trim() : "";
  const visitCity = simpleTimes ? (routeAddress ? city.trim() : "") : routeCity;
  // Refresh only on the date screen, never on individual address keystrokes.
  useEffect(()=>{
    if (!placeReady || step !== "date" || (!simpleTimes && !singleVisit) || !selectedType || !contractor) return;
    let active=true;
    const now=new Date();
    const {year,month,day}=zonedParts(now);
    setIsLoadingSlots(true);
    setRouteError(false);
    setSlots([]);
    setSuggestionPage(0);
    setSelectedDate(null);
    setSelectedSlot(null);
    computeSmartSlots({
      contractorId:contractor.id,appointmentTypeId:selectedType.id,visitCity, ...restrictions, paintingDay:simpleTimes, dailyChoices:true, paintingAddress:routeAddress,
      dateFrom:now,dateTo:zonedWallTime(year,month,day+(simpleTimes && session?.user.id ? 15 : 30),23,59)
    }).then(result=>{if(active) setSlots((contractor.slug === "la-boite-a-outils" || contractor.id === ISR_BOOKING_ID) ? result.slots.filter(s => !overlapsYearEndClosure(s)) : result.slots);})
      .catch(()=>{if(active) setRouteError(true);})
      .finally(()=>{if(active) setIsLoadingSlots(false);});
    return ()=>{active=false;};
  },[placeReady,weekday,timeChoice,routeCity,singleVisit,selectedType,contractor,simpleTimes,refreshDates,step,routeAddress,visitCity,session?.user.id]);

  // Compute slots when date changes
  useEffect(() => {
    if ((bookingAccount && !placeReady) || singleVisit || simpleTimes || !selectedDate || !selectedType || !contractor) return;

    let active = true;
    setIsLoadingSlots(true);
    setSelectedSlot(null);
    const from = new Date(selectedDate);
    from.setHours(0, 0, 0, 0);
    const to = new Date(selectedDate);
    to.setHours(23, 59, 59, 999);

    computeSmartSlots({
      contractorId: contractor.id,
      appointmentTypeId: selectedType.id,
      dateFrom: from,
      dateTo: to,
    })
      .then((result) => {
        if (!active) return;
        setSlots((contractor.slug === "la-boite-a-outils" || contractor.id === ISR_BOOKING_ID) ? result.slots.filter(s => !overlapsYearEndClosure(s)) : result.slots);
        setStep("slots");
      })
      .catch(() => { if (active) toast.error("Erreur de chargement des plages"); })
      .finally(() => { if (active) setIsLoadingSlots(false); });
    return () => { active = false; };
  }, [selectedDate, selectedType, contractor, singleVisit, simpleTimes, bookingAccount, placeReady]);

  const resumeKey = "booking-time:" + slug;
  const handleSelectType = (type: AppointmentType) => {
    setSelectedType(type);
    if (singleVisit || type.location_mode === "client_address" || (slug === "la-boite-a-outils" && type.slug === "soumission-gratuite")) editPlace();
    else setStep("date");
  };

  const handleSelectSlot = (slot: SlotCandidate) => {
    if (bookingAccount && !placeReady) { editPlace(); return; }
    setSelectedSlot(slot);
    setStep(bookingAccount ? "summary" : "info");
  };

  const beginAccount = (newProfile: boolean) => {
    if (!selectedType || !slug) return;
    const params = new URLSearchParams(adQuery);
    params.set("resumeBooking","1");
    params.set("bookingProfile",newProfile ? "new" : "existing");
    params.set("weekday",weekday);
    params.set("time",timeChoice);
    const back = "/book/" + encodeURIComponent(slug) + "/" + encodeURIComponent(selectedType.slug) + "?" + params;
    try {
      saveReturnPath(back);
    } catch { /* The return URL still works without session storage. */ }
    navigate((newProfile ? "/signup?" : "/login?existing=1&") + "returnTo=" + encodeURIComponent(back));
  };

  const handleInfoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile || (bookingAccount && !session?.user)) return;
    if (bookingAccount && visit && (!address.trim() || city.trim().length < 2)) {
      toast.error("Indiquez l’adresse et la ville de la visite.");
      return;
    }
    if (!first.trim() || !last.trim()) {
      toast.error("Veuillez entrer votre prénom et votre nom");
      return;
    }
    if (!clientPhone.trim() && !clientEmail.trim()) {
      toast.error("Veuillez entrer un téléphone ou courriel");
      return;
    }

    if (bookingAccount && creating && properties.isError) { toast.error("Impossible de vérifier vos propriétés. Réessayez."); return; }
    if (bookingAccount && creating && session?.user) {
      setSavingProfile(true);
      try {
        await updateProfile.mutateAsync({ first_name:first.trim(), last_name:last.trim(), full_name:first.trim()+" "+last.trim(),
          ...(clientPhone.trim() ? {phone:clientPhone.trim()} : {}), ...(title ? {salutation:title} : {}) });
        if (visit && properties.data?.length === 0 && !savedFirstHome.current) {
          await createProperty.mutateAsync({ address:address.trim(), city:city.trim(), province:"QC" });
          savedFirstHome.current = true;
        }
      } catch {
        toast.error("Impossible d’enregistrer votre profil ou votre propriété. Vos informations sont conservées sur cette page.");
        return;
      } finally { setSavingProfile(false); }
    }
    if (bookingAccount) {
      setConfirmedPlace(place);
      chooseDate();
      return;
    }
    if (photos.length) { setStep("summary"); return; }
    if (selectedType?.requires_photos || isSignature) {
      setStep("photos");
    } else {
      setStep("summary");
    }
  };

  const handlePhotosNext = () => {
    setStep("summary");
  };

  const handleConfirm = async () => {
    if (!contractor || !selectedType || !selectedSlot || (bookingAccount && !placeReady)) return;
    if ((contractor.slug === "la-boite-a-outils" || contractor.id === ISR_BOOKING_ID) && overlapsYearEndClosure(selectedSlot)) {
      chooseDate();
      toast.error(lang === "en" ? "Please choose another date." : "Veuillez choisir une autre date.");
      return;
    }
    setIsSubmitting(true);

    try {
      const checkId=crypto.randomUUID();
      if (singleVisit || simpleTimes) {
        const {year, month, day} = zonedParts(selectedSlot.start);
        const fresh = await computeSmartSlots({
          contractorId: contractor.id, appointmentTypeId: selectedType.id,
          ...restrictions, paintingDay:simpleTimes, dailyChoices:true, checkId, paintingStart:+selectedSlot.start,
          paintingAddress:session?.user.id ? address.trim() : undefined,
          visitCity:simpleTimes ? city.trim() : routeCity, dateFrom: zonedWallTime(year,month,day,0,0), dateTo: zonedWallTime(year,month,day,23,59),
        });
        if (!fresh.slots.some(s => +s.start === +selectedSlot.start && +s.end === +selectedSlot.end)) {
          toast.error("Ce créneau n’est plus disponible. Choisissez une autre date.");
          chooseDate();
          if (simpleTimes) setRefreshDates(v => v+1);
          return;
        }
      }
      const isPaid = !selectedType.is_free && selectedType.price_amount > 0;

      // Public INSERT is allowed but returning the row would require private SELECT access.
      const directId = paintingEstimate && !isPaid ? checkId : null;
      const proof = directId ? await prepareReceipt(directId, session?.user.id ?? "guest") : undefined;
      const images: string[] = [];
      try {
        for (const file of photos) images.push(await bookingImage(file));
      } catch {
        setStep("photos");
        toast.error(english ? "Choose smaller JPEG or PNG photos." : "Choisissez des photos JPEG ou PNG plus légères.");
        return;
      }
      const insertion = supabase
        .from("smart_bookings")
        .insert({
          contractor_id: contractor.id,
          appointment_type_id: selectedType.id,
          source: "public_page",
          ...(directId ? { id: directId, ...proof?.fields } : (singleVisit||simpleTimes)?{id:checkId}:{}),
          client_name: clientName.trim(),
          client_email: clientEmail.trim() || null,
          client_phone: clientPhone.trim() || null,
          client_language: lang === "en" ? "en" : "fr",
          address_line1: address.trim() || null,
          city: city.trim() || null,
          requested_notes: notes.trim() || null,
          scheduled_start: selectedSlot.start.toISOString(),
          scheduled_end: selectedSlot.end.toISOString(),
          buffer_before_minutes: selectedType.buffer_before_minutes,
          buffer_after_minutes: selectedType.buffer_after_minutes,
          travel_minutes_before: selectedType.travel_padding_minutes,
          status: isPaid ? "pending_payment" : "pending",
          urgency_level: "normal",
        });
      const { data, error } = directId
        ? { data: { id: directId }, error: (await insertion).error }
        : await insertion.select("id").single();
      if (error) throw error;
      if (!data) throw new Error("booking_missing");
      proof?.saved();
      if (images.length) {
        try {
          // Keep compressed, metadata-free images in the private booking_files rows.
          const result = await supabase.from("booking_files").insert(images.map((file_url, i) => ({
            booking_id: data.id, file_url, file_type: "photo", file_label: "Photo " + (i + 1)
          })));
          if (result.error) throw result.error;
        } catch {
          toast.error(english ? "Request saved without photos. Do not rebook." : "Demande enregistrée sans les photos. Ne réservez pas à nouveau.", { duration: 12000 });
        }
      }

      if (isPaid) {
        const { data: checkoutData, error: checkoutError } = await supabase.functions.invoke(
          "create-booking-checkout",
          {
            body: {
              booking_id: data.id,
              contractor_id: contractor.id,
              appointment_type_title: selectedType.title,
              price_cents: selectedType.price_amount,
              client_email: clientEmail.trim() || null,
              client_name: contractor.business_name,
            },
          }
        );

        if (checkoutError || !checkoutData?.url) {
          throw new Error(checkoutError?.message || "Erreur Stripe");
        }

        window.location.href = checkoutData.url;
        return;
      }

      setBookingId(data.id);
      setStep("confirmed");
      toast.success(paintingEstimate ? received : "Rendez-vous confirmé!");
      if (paintingEstimate && data.id) {
        // Internal notice only: the server picks the recipient and sends at most once per booking.
        void supabase.functions.invoke("painting-appointment-request", { body: { action: "booking_notice", id: data.id } }).catch(() => undefined);
        try {
          if (hasConsent("analytics")) window.__lovableEvents?.track?.("project.painting_step", {
            flow: "quick", step: "booking_pending", paid: isPaintingAdLanding(new URLSearchParams(window.location.search)), lang
          });
        } catch { /* Saving the request is independent of measurement. */ }
      }
    } catch (err) {
      console.error(err);
      const msg = String((err as { message?: string })?.message ?? "");
      if (simpleTimes && msg === "route_check_unavailable") {
        toast.error("Impossible de vérifier ce créneau. Réessayez dans un instant.");
      } else if (msg.includes("evening_cap_reached")) {
        toast.error("Cette soirée n'est plus disponible cette semaine. Choisissez une autre plage.");
        setSelectedSlot(null);
        if(singleVisit || simpleTimes) { chooseDate(); if(simpleTimes) setRefreshDates(v=>v+1); } else setStep("slots");
      } else {
        toast.error("Erreur lors de la réservation");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const goBack = () => {
    if (bookingAccount) {
      if (step === "summary" || step === "slots") { chooseDate(); return; }
      if (step === "date") { editPlace(); return; }
      if (step === "info") { setStep("types"); return; }
    }
    if (step === "date") setStep("types");
    else if (step === "slots") chooseDate();
    else if (step === "info" && simpleTimes) chooseDate();
    else if (step === "info") setStep(singleVisit ? "date" : "slots");
    else if (step === "photos") setStep("info");
    else if (step === "summary") {
      if (!photos.length && (selectedType?.requires_photos || isSignature)) setStep("photos");
      else setStep("info");
    }
  };

  const availableDays = availability.filter((a) => a.is_active).map((a) => a.day_of_week);

  // Sticky summary visibility
  const showSticky = !singleVisit && step === "slots" && !!selectedType;

  // Alex context hint per step
  const alexHints: Partial<Record<BookingStep, string>> = {
    types: "Vous hésitez entre les types? Je peux vous aider à choisir le bon rendez-vous.",
    date: simpleTimes ? "Choisissez une date." : "Les dates les plus proches offrent souvent la meilleure disponibilité.",
    slots: simpleTimes ? "Choisissez une heure." : singleVisit ? "Le créneau tient compte des marges prévues pour le déplacement et la visite." : "Les plages recommandées optimisent le déplacement de l'entrepreneur.",
    info: "Vos informations restent confidentielles et servent uniquement à préparer la visite.",
  };

  if (unavailable) return (
    <main className="mx-auto max-w-lg space-y-4 p-6">
      <p role="alert">Impossible de charger le calendrier pour le moment.</p>
      <Button onClick={() => window.location.reload()}>Réessayer</Button>
    </main>
  );
  if (!contractor) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <motion.div
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.5, repeat: Infinity }}
          className="text-muted-foreground"
        >
          Chargement...
        </motion.div>
      </div>
    );
  }

  const paintingIntro = slug === "la-boite-a-outils" && types.length === 1 && types[0].is_free && types[0].slug === "soumission-gratuite";
  const calendarFirst = simpleTimes && !paintingIntro && types.length === 1;
  const steps: BookingStep[] = bookingAccount || paintingIntro ? ["types","info","date",...(!singleVisit && !simpleTimes && !paintingIntro ? ["slots" as const] : []),"summary","confirmed"] : calendarFirst ? PROGRESS_STEPS.filter(s => s !== "types" && s !== "slots") : PROGRESS_STEPS;
  const currentStepIndex = steps.indexOf(step as (typeof steps)[number]);
  const originalDisplay = requestedContractorDisplay(contractor);
  const display = contractor.slug === "la-boite-a-outils"
    ? { ...originalDisplay, phone: PUBLIC_PHONE.e164, phoneDisplay: PUBLIC_PHONE.display }
    : originalDisplay;
  const hasReviews = Number(contractor.rating) > 0 && Number(contractor.review_count) > 0;
  const googleMapsUrl = validatedGoogleMapsUrl(contractor.google_business_url);
  const english = (singleVisit ? adQuery.get("lang") : lang) === "en";
  const locale = english ? "en-CA" : "fr-CA";
  const timeZone = "America/Toronto";
  const byDay = new Map<string, SlotCandidate[]>();
  for (const slot of slots) {
    const key = zonedDayKey(slot.start);
    const list = byDay.get(key) ?? [];
    if (!list.some(s => +s.start === +slot.start)) list.push(slot);
    byDay.set(key, list);
  }
  // Calendar uses local civil dates, appointments use Quebec instants.
  const civil = (instant: Date) => {
    const {year, month, day} = zonedParts(instant);
    return new Date(year, month - 1, day, 12);
  };
  const dayKey = (d: Date) => format(d, "yyyy-MM-dd");
  const days = [...byDay.keys()].sort();
  const daily = selectedDate ? byDay.get(dayKey(selectedDate)) ?? [] : [];
  const minuteOfDay = (slot: SlotCandidate) => {
    const { hour, minute } = zonedParts(slot.start);
    return hour * 60 + minute;
  };
  const pool = days.flatMap(day => byDay.get(day)!);
  const groups: SlotCandidate[][] = [];
  while (groups.length < 3 && pool.length) {
    const group: SlotCandidate[] = [];
    while (group.length < 3 && pool.length) {
      const differentTime = (s: SlotCandidate) => !group.some(g => minuteOfDay(g) === minuteOfDay(s));
      const differentDay = (s: SlotCandidate) => !group.some(g => zonedDayKey(g.start) === zonedDayKey(s.start));
      const candidates = pool.filter(s => differentDay(s) && differentTime(s));
      const next = (weekday ? pool.find(differentTime) : candidates[0]) ??
        pool.find(differentTime) ?? pool.find(differentDay) ?? pool[0];
      group.push(pool.splice(pool.indexOf(next),1)[0]);
    }
    groups.push(group.sort((a,b) => +a.start - +b.start));
    if (!weekday && !timeChoice) {
      const last = zonedDayKey(group[group.length-1].start);
      while (pool.length && zonedDayKey(pool[0].start) <= last) pool.shift();
    }
  }
  const page = Math.min(suggestionPage, Math.max(0,groups.length-1));
  const canAdvance = !selectedDate && page+1 < groups.length;
  const choices = selectedDate ? [...daily].sort((a,b)=>+a.start- +b.start).slice(0,3) : groups[page] ?? [];
  const visibleDays = [...new Set(choices.map(slot => zonedDayKey(slot.start)))];
  const timeRows = [...new Set(choices.map(minuteOfDay))].sort((a,b) => a-b);
  const preferences = (
    <details className="rounded-xl border bg-card px-3 text-sm">
      <summary className="cursor-pointer py-3 font-medium text-primary">
        {english ? "Day and time preferences" : "Mes disponibilités"}{weekday || timeChoice ? " ✓" : ""}
      </summary>
      <div className="grid grid-cols-2 gap-2 pb-3">
        <select aria-label={english ? "Day" : "Jour"} className="min-h-11 min-w-0 rounded-lg border bg-background" value={weekday}
          onChange={e=>{setWeekday(e.target.value);setShowMonth(false);}}>
          <option value="">{english ? "Any day" : "Tous les jours"}</option>
          {(english ? ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"] : ["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"]).map((label,i)=><option key={i} value={i}>{label}</option>)}
        </select>
        <select aria-label={english ? "Time" : "Heure"} className="min-h-11 min-w-0 rounded-lg border bg-background" value={timeChoice}
          onChange={e=>{setTimeChoice(e.target.value);setShowMonth(false);}}>
          <option value="">{english ? "Any time" : "Toute heure"}</option>
          <option value="after17">{english ? "After 5 pm" : "Après 17 h"}</option>
          {Array.from({length:48},(_,i)=>String(Math.floor(i/2)).padStart(2,"0")+":"+(i%2?"30":"00")).map(t=><option key={t} value={t}>{t}</option>)}
        </select>
      </div>
    </details>
  );
  const dayCards = placeReady && (simpleTimes || singleVisit) && step === "date" && !isLoadingSlots && slots.length > 0 ? (
    <div className="flex flex-col gap-2">
      {showMonth ? (
        <>
          <Calendar mode="single" locale={english ? enCA : frCA}
            className="mx-auto p-0" initialFocus showOutsideDays={false}
            fromMonth={civil(new Date())}
            toMonth={civil(byDay.get(days[days.length-1])![0].start)}
            defaultMonth={selectedDate ?? civil(byDay.get(days[0])![0].start)}
            selected={selectedDate ?? undefined}
            disabled={date => !byDay.has(dayKey(date))}
            onSelect={date => {
              if (!date) return;
              setSelectedDate(date);
              setShowMonth(false);
            }} />
          <Button type="button" variant="ghost" onClick={() => setShowMonth(false)}>
            {english ? "Back to times" : "Retour aux heures"}
          </Button>
        </>
      ) : (
        <>
          <p aria-live="polite" className="text-center font-semibold capitalize">
            {selectedDate ? selectedDate.toLocaleDateString(locale,{dateStyle:"full"})
              : english ? "Available times" : "Disponibilités"}
          </p>
          <div className={canAdvance ? "flex items-center -ml-2 -mr-4" : "flex items-center"}>
          <div aria-live="polite" className="grid min-w-0 flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, visibleDays.length)}, minmax(0, 1fr))` }}>
            {visibleDays.map((day) => (
              <div key={day} className="grid min-w-0 gap-2 rounded-2xl border bg-primary/5 p-1 text-center"
                style={{ gridTemplateRows: selectedDate ? undefined : `auto repeat(${timeRows.length}, 48px)` }}>
                {!selectedDate && (
                  <div className="py-1 text-xs capitalize">
                    <span>{byDay.get(day)![0].start.toLocaleDateString(locale,{timeZone,weekday:"short"})}</span>
                    <strong className="block text-2xl">{civil(byDay.get(day)![0].start).getDate()}</strong>
                    <span>{byDay.get(day)![0].start.toLocaleDateString(locale,{timeZone,month:"short"})}</span>
                  </div>
                )}
                {choices.filter(slot => zonedDayKey(slot.start) === day).map(slot => (
                  <button key={+slot.start} type="button" onClick={() => handleSelectSlot(slot)}
                    aria-label={slot.start.toLocaleString(locale,{timeZone,dateStyle:"full",timeStyle:"short"})}
                    style={{ gridRow: timeRows.indexOf(minuteOfDay(slot)) + (selectedDate ? 1 : 2) }}
                    className="min-h-12 rounded-xl bg-primary text-sm font-bold text-primary-foreground tabular-nums hover:bg-primary/90 active:scale-95 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                    {slot.start.toLocaleTimeString(locale,{timeZone,hour:"numeric",minute:"2-digit"}).replace(/ h 00$/, " h").replace(":00", "")}
                  </button>
                ))}
              </div>
            ))}
          </div>
          {canAdvance && (
            <button type="button" className="flex h-16 w-11 shrink-0 items-center justify-center rounded-xl text-primary hover:bg-primary/10 active:scale-90 focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={english ? "Next available times" : "Disponibilités suivantes"}
              onClick={() => setSuggestionPage(page + 1)}>
              <ChevronRight aria-hidden="true" className="size-8" />
            </button>
          )}
          </div>
          {!canAdvance && <Button type="button" variant="link" className="min-h-11 underline" onClick={() => setShowMonth(true)}>
            {selectedDate ? (english ? "Choose another date" : "Choisir une autre date") : (english ? "Choose a date" : "Choisir une date")}
          </Button>}
          {!selectedDate && page > 0 && <Button type="button" variant="ghost" onClick={() => setSuggestionPage(page - 1)}>
            <ArrowLeft aria-hidden="true" className="mr-1 size-4" />{english ? "Previous times" : "Disponibilités précédentes"}
          </Button>}
          {selectedDate && <Button type="button" variant="ghost" onClick={() => { setSuggestionPage(0); setSelectedDate(null); }}>
            {english ? "First suggestions" : "Premières suggestions"}
          </Button>}
        </>
      )}
    </div>
  ) : null;

  const showGoogleReviews = ["isolation-solution-royal", "la-boite-a-outils"].includes(contractor.slug ?? "")
    && hasReviews && !!googleMapsUrl;

  return (
    <>
      <Helmet>
        <title>Réserver — {contractor.business_name} | UNPRO</title>
        <meta name="description" content={`Prenez rendez-vous avec ${contractor.business_name}. Réservation intelligente et rapide.`} />
      </Helmet>

      <div className="min-h-screen bg-background pb-20 md:pb-0"
        onClickCapture={event => measurePaintingCall(event.target,
          slug === "la-boite-a-outils" && isPaintingAdLanding(new URLSearchParams(window.location.search)) && hasConsent("marketing"))}>
        {/* Header */}
        <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-xl border-b border-border/40">
          <div className="max-w-lg mx-auto px-4 py-3 flex items-center gap-3">
            {step !== "types" && step !== "confirmed" && !(calendarFirst && step === "date") && (
              <Button variant="ghost" size="icon" className="w-8 h-8" onClick={goBack}>
                <ArrowLeft className="w-4 h-4" />
              </Button>
            )}
            <span className="text-meta font-medium text-muted-foreground">
              {bookingAccount && step === "info" ? (session?.user ? (english ? "Visit address" : "Adresse de la visite") : (english ? "Your account" : "Votre compte")) : paintingEstimate && step === "confirmed" ? received : paintingIntro && step === "types" ? (english ? "Free consultation" : "Consultation gratuite") : singleVisit && step === "types" ? (english ? "Attic inspection" : "Inspection de l’entretoit") : STEP_LABELS[step]}
            </span>

            {/* Progress bar */}
            <div className="ml-auto flex gap-1.5">
              {steps.map((s, i) => (
                <motion.div
                  key={s}
                  className="h-1.5 rounded-full transition-all"
                  animate={{
                    width: i === currentStepIndex ? 16 : 8,
                    backgroundColor: i <= currentStepIndex
                      ? "hsl(var(--primary))"
                      : "hsl(var(--border))",
                  }}
                  transition={{ duration: 0.3 }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-5">
          {/* Hero */}
          {step !== "confirmed" && (
            <motion.div
              className={contractor.slug === "la-boite-a-outils" ? "rounded-3xl bg-cover bg-center p-3 text-white [&>div.bg-gradient-to-br]:bg-none [&>div.bg-gradient-to-br]:bg-black/20 [&_h1]:text-white [&_.text-muted-foreground]:text-slate-100 [&_.text-success]:text-emerald-200 [&_.text-foreground]:text-white [&>a.text-primary]:text-sky-200 [&>div.overflow-x-auto]:flex-wrap [&>div.overflow-x-auto]:justify-center [&>div.overflow-x-auto]:gap-2 [&_h1]:whitespace-normal [&_h1]:overflow-visible [&_h1]:text-clip [&_h1]:break-words [&_h1]:text-xl" : "[&_h1]:whitespace-normal [&_h1]:overflow-visible [&_h1]:break-words [&_h1]:text-xl [&>div.overflow-x-auto]:flex-wrap [&>div.overflow-x-auto]:justify-center"}
              style={contractor.slug === "la-boite-a-outils" ? {
                backgroundPosition: "right bottom", backgroundColor: "#04101b", backgroundRepeat: "no-repeat", backgroundSize: "100% 100%, 125% auto", textShadow: "0 1px 4px #02101c",
                backgroundImage: `linear-gradient(rgba(5,18,39,.08) 35%,rgba(5,18,39,.18) 70%,rgba(5,18,39,.64)),url("${paintingPhoto}")`
              } : undefined}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
            >

              {session?.user && (step === "date" || step === "info") && (
                <p className="mb-3 text-center text-lg font-semibold break-words">{bookingGreeting(title,first,last,lang === "en")}</p>
              )}
              <BookingHeroCard
                companyName={display.name ?? contractor.business_name}
                specialty={display.specialty ?? undefined}
                city={contractor.city ?? undefined}
                logoUrl={contractor.logo_url ?? undefined}
                rating={hasReviews && !showGoogleReviews ? contractor.rating : undefined}
                reviewCount={hasReviews && !showGoogleReviews ? contractor.review_count : undefined}
                isVerified={contractor.admin_verified === true || contractor.public_status === "verified_active"}
              />
              {compatibility && Number.isFinite(compatibility.score) && (
                <p className="mt-2 text-center text-sm font-medium">
                  {lang === "en" ? "Compatibility score" : "Score de compatibilité"} <strong className="whitespace-nowrap">{compatibility.score} %</strong>
                </p>
              )}
              {contractor.slug === "la-boite-a-outils" && (
                <a className="flex min-h-11 items-center justify-center font-semibold text-primary underline"
                  href={`tel:${display.phone}`}>{display.phoneDisplay}</a>
              )}
              {showGoogleReviews && (
                <a className="flex min-h-11 items-center justify-center gap-2 font-semibold hover:underline"
                  href={googleMapsUrl} target="_blank" rel="noopener noreferrer">
                  <span aria-hidden="true" className="text-warning">★</span>
                  {Number(contractor.rating).toLocaleString("fr-CA", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}/5 · {Number(contractor.review_count).toLocaleString("fr-CA")} avis Google
                </a>
              )}
              {simpleTimes && step === "date" && dayCards && (
                <Button type="button" className="w-full min-h-12 my-2 rounded-xl" onClick={() => {
                  const target = document.getElementById("booking-times");
                  target?.scrollIntoView({block:"center"});
                  target?.querySelector("button")?.focus({preventScroll:true});
                }}>{lang === "en" ? "Choose my appointment" : "Choisir mon rendez-vous"}</Button>
              )}
              <TrustStrip />
            </motion.div>
          )}

          {selectedType && selectedSlot && (step === "info" || step === "photos" || step === "summary") && (
            <section className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3" aria-label={lang === "en" ? "Selected appointment" : "Rendez-vous choisi"}>
              <p className="font-semibold break-words">
                {simpleTimes && lang === "en" ? "Free estimate" : selectedType.title} · {selectedType.duration_minutes} min
              </p>
              <p className="mt-1">{selectedSlot.start.toLocaleString(lang === "en" ? "en-CA" : "fr-CA", {
                timeZone: "America/Toronto",dateStyle: "full",timeStyle: "short"
              })}</p>
              <button className="min-h-11 font-medium text-primary underline underline-offset-4 disabled:opacity-50"
                type="button" disabled={isSubmitting} onClick={() => {

                  chooseDate();
                  setShowMonth(Boolean(simpleTimes || singleVisit));

                  window.requestAnimationFrame(() => window.scrollTo({top:0,behavior:"auto"}));
                }}>
                {lang === "en" ? "Choose another date" : "Choisir une autre date"}
              </button>
            </section>
          )}

          <AnimatePresence mode="wait">
            {/* Step: Types */}
            {step === "types" && (
              <motion.div key="types" {...stepAnimation} className="space-y-3">
                {paintingIntro ? (
                  <section className="space-y-4 rounded-2xl border bg-card p-5">
                    <h2 className="text-xl font-semibold">{english ? "Free interior painting consultation" : "Consultation gratuite en peinture intérieure"}</h2>
                    <p className="text-sm font-medium text-primary">{types[0].duration_minutes} min · {english ? "At your home" : "À votre domicile"}</p>
                    <p>{english ? "Show Jean-Édouard the rooms you want painted. He’ll assess the surfaces, discuss finishes and prepare an estimate." : "Montrez à Jean-Édouard les pièces à peindre. Il évaluera l’état des surfaces et discutera des finis avec vous pour préparer votre soumission."}</p>
                    <Button className="w-full min-h-12" onClick={() => handleSelectType(types[0])}>{english ? "Continue" : "Continuer"}</Button>
                  </section>
                ) : singleVisit && types.length === 1 && types[0].is_free && types[0].slug === "inspection-gratuite" ? (
                  <section className="space-y-4 rounded-2xl border bg-card p-5">
                    <h2 className="text-xl font-semibold">{english ? "Free attic inspection" : "Inspection gratuite de votre entretoit"}</h2>
                    <p className="text-sm font-medium text-primary">{types[0].duration_minutes} min · {english ? "At your home" : "À votre domicile"}</p>
                    <p>{english ? "Isolation Solution Royal will assess your attic insulation, explain the recommended work and prepare an estimate." : "Isolation Solution Royal évalue l’isolation de votre entretoit, vous explique les travaux recommandés et prépare une soumission."}</p>
                    <Button className="w-full min-h-12" onClick={() => handleSelectType(types[0])}>{english ? "Continue" : "Continuer"}</Button>
                  </section>
                ) : <>
                {slug !== "la-boite-a-outils" && isSignature && typesLoaded && types.length > 0 && (
                  <SmartRecommendationBanner
                    message="Voici les meilleures options pour votre situation"
                    subMessage="Les plages affichées tiennent compte des disponibilités réelles"
                  />
                )}

                {!typesLoaded ? (
                  <p className="text-body text-muted-foreground">Chargement...</p>
                ) : types.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-body text-muted-foreground">
                      {display.phone ? (
                        <a className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-primary-foreground"
                          href={`tel:${display.phone.replace(/[^+0-9]/g, "")}`}>
                          Appeler pour prendre rendez-vous
                        </a>
                      ) : "Réservation en ligne temporairement indisponible."}
                    </p>
                  </div>
                ) : (
                  types.map((type, i) => (
                    <motion.div
                      key={type.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.08, duration: 0.3 }}
                    >
                      <AppointmentTypeCard
                        type={type}
                        isSelected={selectedType?.id === type.id}
                        onSelect={handleSelectType}
                        recommended={i === 0}
                      />
                    </motion.div>
                  ))
                )}
                </>}
              </motion.div>
            )}

            {/* Step: Date */}
            {step === "date" && selectedType && (!bookingAccount || placeReady) && (
              <motion.div key="date" {...stepAnimation} className="space-y-4">
                {!selectedType.is_free && selectedType.price_amount > 0 && (
                  <PaidValueProposition
                    appointmentTitle={selectedType.title}
                    priceCents={selectedType.price_amount}
                    category={selectedType.category}
                  />
                )}

                {bookingAccount && <div className="rounded-xl border bg-card px-4 py-2">
                  <p className="break-words font-medium">{address}, {city}</p>
                  <button className="min-h-11 text-sm text-primary underline" type="button" onClick={editPlace}>
                    {english ? "Change address" : "Modifier l’adresse"}
                  </button>
                </div>}
                {(simpleTimes || singleVisit) && preferences}
                {simpleTimes ? (
                  <section id="booking-times" className="grid gap-3 rounded-2xl border bg-card p-4">
                    {dayCards}
                    {!isLoadingSlots && !slots.length && <p role="status">{routeError
                      ? (lang === "en" ? "Unable to load dates." : "Impossible de vérifier l’agenda.")
                      : (lang === "en" ? "No dates available." : "Aucune date disponible.")}</p>}
                    {routeError && <Button onClick={() => setRefreshDates(v=>v+1)}>{lang === "en" ? "Try again" : "Réessayer"}</Button>}

                  </section>
                ) : singleVisit ? (
                  <section id="isr-times" className="scroll-mt-16 rounded-xl border bg-card p-4 space-y-4">

                      {!isLoadingSlots && (routeError ? <p role="alert">Impossible de vérifier l’agenda. Veuillez réessayer.</p>
                        : !slots.length ? <p>Aucune date compatible dans les 30 prochains jours.</p>
                        : <>

                          {dayCards}
                          <p className="text-sm text-muted-foreground">Heure du Québec · Inspection de 60 minutes</p>

                        </>)}
                      {!isLoadingSlots && (routeError || !slots.length) && display.phone &&
                        <a className="block underline" href={`tel:${display.phone}`}>Appeler pour prendre rendez-vous</a>}
                  </section>
                ) : (
                <div className="rounded-xl border border-border/60 bg-card p-4">
                  <DateSelector
                    selectedDate={selectedDate}
                    onSelect={(d) => setSelectedDate(d)}
                    availableDays={availableDays.length > 0 ? availableDays : [1, 2, 3, 4, 5]}
                    horizonDays={30}
                    minNoticeHours={selectedType.min_notice_hours}
                  />
                </div>

                )}
                {isLoadingSlots && (
                  <motion.div
                    animate={{ opacity: [0.4, 1, 0.4] }}
                    transition={{ duration: 1.5, repeat: Infinity }}
                    className="text-center py-6 text-meta text-muted-foreground"
                  >
                    Calcul des disponibilités...
                  </motion.div>
                )}
              </motion.div>
            )}

            {/* Step: Slots */}
            {step === "slots" && (
              <motion.div key="slots" {...stepAnimation} className="space-y-4">
                {slots.length > 0 && isSignature && (
                  <SmartRecommendationBanner
                    message="Plages classées par pertinence"
                    subMessage="Déplacement, disponibilité et efficacité sont pris en compte"
                  />
                )}

                <div className="rounded-xl border border-border/60 bg-card p-4">
                  <RankedTimeSlotGrid
                    slots={slots}
                    selectedSlot={selectedSlot}
                    onSelect={handleSelectSlot}
                  />
                </div>
              </motion.div>
            )}

            {/* Step: Info */}
            {step === "info" && (
              <motion.div key="info" {...stepAnimation}>
                {bookingAccount && !session?.user ? (
                  <section className="rounded-2xl border bg-card p-5 text-center space-y-3">
                    <h2 className="text-lg font-semibold">{english ? "New to UNPRO?" : "Nouveau client ?"}</h2>
                    <Button className="w-full min-h-12" type="button" onClick={() => beginAccount(true)}>
                      {english ? "Create my profile" : "Créer mon profil"}
                    </Button>
                    <p className="text-sm">{english ? "Already a client?" : "Déjà client ?"}</p>
                    <button type="button" className="min-h-11 text-sm text-primary underline underline-offset-4" onClick={() => beginAccount(false)}>
                      {english ? "Sign in to your account" : "Connectez-vous à votre compte"}
                    </button>
                  </section>
                ) : (
                <form onSubmit={handleInfoSubmit} className="space-y-4">
                  <div className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
                    <h3 className="text-body font-semibold text-foreground">
                      {bookingAccount && visit ? (english ? "Confirm your visit address" : "Confirmez l’adresse de la visite") : (english ? "Your contact details" : "Vos coordonnées")}
                    </h3>
                    {bookingAccount && visit && (properties.isLoading ? <p>Chargement…</p> : (
                      <div className="space-y-2">
                        {savedHomes.map(home => (
                          <label key={home.id} className="flex min-h-12 items-center gap-3 rounded-xl border p-3">
                            <input type="radio" name="visit-home" checked={addressChoice === home.id}
                              onChange={() => { setAddressChoice(home.id); setAddress(home.address); setCity(home.city ?? ""); }} />
                            <span className="min-w-0 break-words">{home.address}, {home.city}</span>
                          </label>
                        ))}
                        {savedHomes.length > 0 && <label className="flex min-h-11 items-center gap-3 text-primary">
                          <input type="radio" name="visit-home" checked={addressChoice === "other"}
                            onChange={() => { setAddressChoice("other"); setAddress(""); setCity(""); }} />
                          {english ? "Use another address" : "Choisir une autre adresse"}
                        </label>}
                      </div>
                    ))}
                    {visit && (!bookingAccount || addressChoice === "other") && (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="address">Adresse</Label>
                          <Input
                            id="address" required={bookingAccount} autoComplete="street-address"
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            placeholder="123 rue Principale"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="city">Ville</Label>
                          <SuggestedInput kind="city"
                            id="city" required={bookingAccount} autoComplete="address-level2"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="Montréal"
                          />
                        </div>
                      </>
                    )}


                    {bookingAccount && !creating && !editContact && !edited.current.size && first.trim() && last.trim() && (clientEmail.trim() || clientPhone.trim()) ? (
                      <div className="break-words text-sm">
                        <p>{first} {last}</p><p>{clientPhone}</p><p>{clientEmail}</p>
                        <button className="min-h-11 text-primary underline" type="button" onClick={() => setEditContact(true)}>
                          {english ? "Edit contact details" : "Modifier mes coordonnées"}
                        </button>
                      </div>
                    ) : <>
                    {!session?.user && selectedSlot && selectedType && (
                      <a className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4"
                        href={"/login?returnTo=" + encodeURIComponent("/book/" + encodeURIComponent(slug ?? "") + "/" + encodeURIComponent(selectedType.slug) + "?" + new URLSearchParams({...Object.fromEntries(adQuery), resumeBooking:"1", weekday, time:timeChoice}).toString())}
                        onClick={() => {
                          try { sessionStorage.setItem(resumeKey, JSON.stringify({ type: selectedType.id, start: +selectedSlot.start, until: Date.now() + 1800000 })); } catch { /* optional */ }
                        }}>
                        {english ? "Already have an account? Sign in" : "Vous avez déjà un compte ? Se connecter"}
                      </a>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="booking-title">Civilité (facultatif)</Label>
                      <select className="w-full min-h-11 rounded-xl border bg-background px-3" id="booking-title" value={title}
                        onChange={e => { edited.current.add("title"); setTitle(e.target.value); }}>
                        <option value="">Sans civilité</option><option value="M.">M.</option><option value="Mme">Mme</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="firstName">Prénom *</Label>
                        <Input
                          id="firstName"
                          value={first}
                          autoComplete="given-name"
                          onChange={e => { edited.current.add("first"); setFirst(e.target.value); }}
                          placeholder="Prénom"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="lastName">Nom *</Label>
                        <Input
                          id="lastName"
                          value={last}
                          autoComplete="family-name"
                          onChange={e => { edited.current.add("last"); setLast(e.target.value); }}
                          placeholder="Nom"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone">Téléphone</Label>
                      <PhoneInput
                        id="phone"
                        value={clientPhone}
                        onChange={value => { edited.current.add("phone"); setClientPhone(value); }}
                        placeholder="(514) 555-1234"
                        showValidation
                      />
                    </div>

                    <div className="space-y-2">
                      {savedEmail && !editEmail ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="min-w-0 break-all">{savedEmail}</span>
                          <button className="text-primary underline min-h-11" type="button" onClick={() => setEditEmail(true)}>Modifier le courriel</button>
                        </div>
                      ) : <>
                      <Label htmlFor="email">Courriel</Label>
                      <EmailInput
                        id="email"
                        value={clientEmail}
                        onChange={value => { edited.current.add("email"); setClientEmail(value); }}
                        placeholder="votre@courriel.com"
                        showValidation
                      />
                      </>}
                    </div>

                    </>}

                    <div className="space-y-2">
                      <Label htmlFor="notes">Décrivez brièvement votre besoin</Label>
                      <Textarea
                        id="notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Décrivez brièvement votre situation..."
                        rows={3}
                      />
                      <label className="relative mt-2 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-primary/40 font-semibold text-primary focus-within:ring-2 focus-within:ring-primary">
                        <Camera aria-hidden className="size-5" />
                        {photos.length === 4 ? (english ? "4 photos selected" : "4 photos sélectionnées") : (english ? "Attach photos" : "Joindre des photos")}
                        <input type="file" accept="image/*" multiple disabled={photos.length >= 4}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                          onChange={event => {
                            const files = Array.from(event.currentTarget.files ?? []).filter(f => f.type.startsWith("image/"));
                            if (photos.length + files.length > 4) toast.info(english ? "Up to 4 photos" : "Maximum de 4 photos");
                            setPhotos(prev => [...prev, ...files].slice(0,4));
                            event.currentTarget.value = "";
                          }} />
                      </label>
                      {photos.map((file,i) => (
                        <button key={i} type="button" className="block min-h-11 w-full truncate text-left text-sm" onClick={() => setPhotos(prev => prev.filter((_,j) => i !== j))}>
                          {english ? "Remove" : "Retirer"} · {file.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <Button type="submit" className="w-full min-h-12 h-auto whitespace-normal" disabled={savingProfile || (bookingAccount && properties.isLoading)}>
                    {bookingAccount ? (english ? "Confirm address and view times" : "Confirmer l’adresse et voir les dates") : "Continuer"}
                  </Button>
                </form>)}
              </motion.div>
            )}

            {/* Step: Photos */}
            {step === "photos" && (
              <motion.div key="photos" {...stepAnimation} className="space-y-4">
                <BookingPhotoUpload
                  photos={photos}
                  onPhotosChange={setPhotos}
                />
                <Button onClick={handlePhotosNext} className="w-full">
                  {photos.length > 0 ? "Continuer avec les photos" : "Passer cette étape"}
                </Button>
              </motion.div>
            )}

            {/* Step: Summary */}
            {step === "summary" && selectedType && selectedSlot && (
              <motion.div key="summary" {...stepAnimation}>
                <BookingSummaryCard
                  appointmentType={selectedType}
                  selectedSlot={selectedSlot}
                  clientName={clientName}
                  clientPhone={clientPhone || undefined}
                  clientEmail={clientEmail || undefined}
                  address={address || undefined}
                  notes={notes || undefined}
                  onConfirm={handleConfirm}
                  onBack={() => bookingAccount ? chooseDate() : setStep("info")}
                  isSubmitting={isSubmitting}
                />
              </motion.div>
            )}

            {/* Step: Confirmed */}
            {step === "confirmed" && selectedType && selectedSlot && bookingId && (
              <motion.div key="confirmed" {...stepAnimation}>
                {paintingEstimate ? <section className="rounded-xl border bg-white p-6 text-slate-900" role="status">
                  <h2 className="text-xl font-bold">{received}</h2>
                  <p className="my-3">{selectedSlot.start.toLocaleString(lang === "en" ? "en-CA" : "fr-CA", {timeZone: "America/Toronto",dateStyle: "long",timeStyle: "short"})}</p>
                  <p>{lang === "en" ? "Your requested time is awaiting confirmation from the painter." : "Le peintre doit encore confirmer la plage demandée."}</p>
                  <Button className="mt-5" onClick={() => navigate("/")}>{lang === "en" ? "Home" : "Accueil"}</Button>
                </section> : <BookingConfirmationCard
                  companyName={display.name ?? contractor.business_name}
                  appointmentTitle={selectedType.title}
                  date={selectedSlot.start.toLocaleDateString("fr-CA", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                  time={`${selectedSlot.start.toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" })} – ${selectedSlot.end.toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" })}`}
                  address={address || undefined}
                  phone={display.phoneDisplay ?? undefined}
                  bookingId={bookingId}
                  onDone={() => navigate("/")}
                />}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Signature Footer */}
        <SignatureFooter english={lang === "en"}
          companyName={display.name ?? contractor.business_name}
          phone={display.phone ?? undefined}
          phoneDisplay={display.phoneDisplay ?? undefined}
          city={contractor.city ?? undefined}
          bookingUrl={window.location.href}
          variant={step === "confirmed" ? "confirmation" : "page"}
        />

        {/* Sticky summary (mobile) */}
        <BookingStickySummary
          visible={showSticky}
          appointmentTitle={selectedType?.title}
          dateLabel={selectedDate?.toLocaleDateString("fr-CA", { day: "numeric", month: "short" })}
          onContinue={() => selectedSlot && handleSelectSlot(selectedSlot)}
        />

        {/* Clara bubble (Signature only) */}
        {isSignature && step !== "confirmed" && !(simpleTimes && step === "date") && (
          <AlexBookingBubble contextHint={alexHints[step]} />
        )}
      </div>
    </>
  );
}
