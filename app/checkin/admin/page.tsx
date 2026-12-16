"use client"
import { normalizeMajor } from "@/lib/majors";
import CsvDownloadButton from "@/components/csv-download-button";

import { useEffect, useState } from "react";
import supabase from "@/lib/auth";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, CheckCircle, XCircle, Camera, QrCode, UserPlus } from "lucide-react";
import { toast } from "sonner";
import QRScanner from "@/components/checkin/QRScanner";
import Link from "next/link";
import { memberEmailLookupPattern } from "@/lib/member-tools";
import { parseMemberQrId } from "@/lib/checkin-qr";

type CheckinEvent = { id: string; title: string; start_time: string };
type CheckinProfile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  total_points: number | null;
  major: string | null;
  year: string | null;
};

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [eventLoadError, setEventLoadError] = useState<string | null>(null);
  const [events, setEvents] = useState<CheckinEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<string>("");
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedUser, setScannedUser] = useState<CheckinProfile | null>(null);
  const [checkInStatus, setCheckInStatus] = useState<{success: boolean; msg: string} | null>(null);
  const [checkInLoading, setCheckInLoading] = useState(false);
  const [checkInCount, setCheckInCount] = useState<number | null>(null);
  const [checkInCountError, setCheckInCountError] = useState<string | null>(null);
  const [manualEmail, setManualEmail] = useState("");
  const [manualMode, setManualMode] = useState(false);

  const router = useRouter();

  useEffect(() => {
    const init = async () => {
      try {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user) {
          router.replace('/checkin/admin/login');
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();
        if (profileError) throw profileError;

        if (profile?.role !== 'admin') {
          router.replace('/checkin/admin/login');
          return;
        }

        const { data: eventsData, error: eventsError } = await supabase
          .from('events')
          .select('id, title, start_time')
          .order('start_time', { ascending: false });
        if (eventsError) {
          console.error("Unable to load check-in events:", eventsError);
          setEventLoadError("Unable to load events. Please refresh and try again.");
          return;
        }

        setEvents(eventsData ?? []);
        if (eventsData?.length) setSelectedEvent(eventsData[0].id);
      } catch (error) {
        console.error("Unable to load the admin check-in page:", error);
        setPageError("Unable to load check-in. Please refresh and try again.");
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [router]);

  // Real-time Check-in Count
  useEffect(() => {
    if (!selectedEvent) {
      setCheckInCount(null);
      setCheckInCountError(null);
      return;
    }
    let active = true;
    setCheckInCount(null);
    setCheckInCountError(null);

    const fetchCount = async () => {
      try {
        const { count, error } = await supabase
          .from('event_attendances')
          .select('id', { count: 'exact', head: true })
          .eq('event_id', selectedEvent);
        if (!active) return;
        if (error) throw error;
        setCheckInCountError(null);
        setCheckInCount(count ?? 0);
      } catch (error) {
        if (!active) return;
        console.error("Unable to load check-in count:", error);
        setCheckInCount(null);
        setCheckInCountError("Attendance count unavailable.");
      }
    };

    const channel = supabase.channel(`realtime_admin_checkins_${selectedEvent}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'event_attendances', filter: `event_id=eq.${selectedEvent}` },
        () => { void fetchCount(); }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void fetchCount();
      });
    void fetchCount();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [selectedEvent]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace('/checkin/admin/login');
  };

  const recordCheckIn = async (userId: string) => {
    if (!selectedEvent) {
      setCheckInStatus({ success: false, msg: "No event selected." });
      return;
    }

    const { error } = await supabase
      .from('event_attendances')
      .insert({ event_id: selectedEvent, user_id: userId });

    if (error?.code === '23505') {
      setCheckInStatus({ success: true, msg: "Member is already checked in to this event." });
      toast.success("Member is already checked in to this event.");
      return;
    }
    if (error) throw error;

    setCheckInStatus({ success: true, msg: "Successfully checked in!" });
    toast.success("Successfully checked in!");
  };

  const handleScan = async (rawUserId: string) => {
    if (checkInLoading) return;
    setScanning(false);
    setScanError(null);
    setCheckInLoading(true);
    setCheckInStatus(null);
    setScannedUser(null);

    try {
      const userId = parseMemberQrId(rawUserId);
      if (!userId) {
        setCheckInStatus({ success: false, msg: "Invalid member QR code. Please scan a SASE member QR." });
        return;
      }

      const { data: userProfile, error: profileError } = await supabase
        .from('profiles')
        .select('id, first_name, last_name, email, total_points, major, year')
        .eq('id', userId)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!userProfile) {
        setCheckInStatus({ success: false, msg: "Member not found. Please check in by email." });
        return;
      }

      setScannedUser(userProfile);
      await recordCheckIn(userId);
    } catch (error) {
      console.error("Member QR check-in failed:", error);
      setCheckInStatus({ success: false, msg: "Unable to complete check-in. Please retry or use manual email check-in." });
      toast.error("Unable to complete check-in. Please try again.");
    } finally {
      setCheckInLoading(false);
    }
  };

  const handleManualCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualEmail.trim() || checkInLoading) return;
    if (!selectedEvent) {
      setCheckInStatus({ success: false, msg: "No event selected." });
      return;
    }

    setCheckInLoading(true);
    setCheckInStatus(null);
    setScannedUser(null);

    try {
      const email = manualEmail.trim().toLowerCase();
      const { data: userProfile, error: profileError } = await supabase
        .from('profiles')
        .select('id, first_name, last_name, email, total_points, major, year')
        .ilike('email', memberEmailLookupPattern(email))
        .maybeSingle();
      if (profileError) throw profileError;
      if (!userProfile) {
        setCheckInStatus({ success: false, msg: "Member with this email was not found." });
        return;
      }

      setScannedUser(userProfile);
      await recordCheckIn(userProfile.id);
      setManualEmail("");
    } catch (error) {
      console.error("Manual member check-in failed:", error);
      setCheckInStatus({ success: false, msg: "Unable to complete check-in. Please verify the email and try again." });
      toast.error("Unable to complete check-in. Please try again.");
    } finally {
      setCheckInLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center space-y-6 pb-8 animate-in fade-in slide-in-from-bottom-4 duration-500 w-full">
      
      {/* Header */}
      <div className="w-full flex items-center justify-between bg-card p-4 rounded-xl border border-border shadow-sm">
        <div>
          <h2 className="font-bold text-lg text-foreground">Admin Portal</h2>
          <p className="text-sm text-muted-foreground font-medium">Manage Event Check-Ins</p>
        </div>
        <button
          onClick={handleLogout}
          className="p-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </div>

      {pageError && <p role="alert" className="w-full rounded-lg bg-red-50 p-3 text-sm text-red-700">{pageError}</p>}

      {/* Event Selector */}
      <div className="w-full space-y-2">
        <div className="flex items-center justify-between ml-1 mb-1">
          <label className="text-sm font-bold text-foreground">Check-in Destination:</label>
          {selectedEvent && (
            <div className="flex items-center gap-2 bg-[#e9eef8] px-3 py-1 rounded-full border border-[#89abe3]">
              <span className="text-xs font-black text-[#171d52]">
                {checkInCountError ? "Count unavailable" : checkInCount === null ? "Loading count…" : `${checkInCount} Checked In`}
              </span>
            </div>
          )}
        </div>
        <select
          value={selectedEvent}
          onChange={(e) => setSelectedEvent(e.target.value)}
          disabled={Boolean(eventLoadError) || events.length === 0}
          className="flex h-12 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground outline-none focus:border-[#89abe3] focus:ring-2 focus:ring-[#dbe5fa]"
        >
          {eventLoadError ? (
            <option value="" disabled>Events unavailable</option>
          ) : events.length === 0 ? (
            <option value="" disabled>No events available</option>
          ) : (
            events.map((evt) => (
              <option key={evt.id} value={evt.id}>
                {evt.title} ({new Date(evt.start_time).toLocaleDateString('en-US', { timeZone: 'America/New_York' })})
              </option>
            ))
          )}
        </select>
        {eventLoadError && <p role="alert" className="text-sm text-red-700">{eventLoadError}</p>}
      </div>

      <CsvDownloadButton filename="sase-event-attendance" endpoint={`/api/admin/attendances?eventId=${encodeURIComponent(selectedEvent)}`} disabled={!selectedEvent} label="Download event check-ins (CSV)" />

      {/* Scanner Toggle and QR Generator */}
      <div className="w-full flex space-x-3">
        {!scanning && !manualMode ? (
          <button
            onClick={() => { setScanError(null); setScanning(true); }}
            className="flex-1 flex flex-col items-center justify-center space-y-2 bg-foreground text-white p-4 rounded-xl font-bold shadow-md hover:bg-[#26355f] transition-all active:scale-[0.98] disabled:opacity-50 h-28"
            disabled={!selectedEvent}
          >
            <Camera className="w-8 h-8" />
            <span className="text-sm tracking-wide">Scan Members</span>
          </button>
        ) : scanning ? (
          <div className="w-full space-y-4 animate-in fade-in zoom-in-95">
            <QRScanner
              onScan={handleScan}
              onError={(error) => {
                console.error("Member QR scanner failed:", error);
                setScanError("Camera access failed. Allow camera access or use manual email check-in.");
                setScanning(false);
              }}
            />
            <button
              onClick={() => setScanning(false)}
              className="w-full p-3 text-center text-sm font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground hover:bg-[#e9eef8] rounded-xl transition-colors border border-border"
            >
              Cancel Scan
            </button>
          </div>
        ) : null}

        {!scanning && !manualMode ? (
          <button
            onClick={() => setManualMode(true)}
            disabled={!selectedEvent}
            className="flex-1 flex flex-col items-center justify-center space-y-2 bg-card text-foreground border-2 border-foreground p-4 rounded-xl font-bold shadow-sm hover:bg-muted transition-all active:scale-[0.98] disabled:opacity-50 h-28"
          >
            <UserPlus className="w-8 h-8" />
            <span className="text-sm tracking-wide text-center">Manual Check-In</span>
          </button>
        ) : manualMode ? (
          <div className="w-full space-y-4 animate-in fade-in zoom-in-95 bg-card p-4 rounded-xl border border-border shadow-sm">
            <h3 className="text-sm font-bold text-foreground">Manual Check-In</h3>
            <form onSubmit={handleManualCheckIn} className="flex gap-2">
              <input
                type="email"
                placeholder="Member's Email"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-[#89abe3] focus:ring-2 focus:ring-[#dbe5fa] outline-none"
                required
              />
              <button
                type="submit"
                disabled={checkInLoading || !selectedEvent}
                className="bg-[#89abe3] text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-foreground transition-colors disabled:opacity-50"
              >
                Check In
              </button>
            </form>
            <button
              onClick={() => { setManualMode(false); setManualEmail(""); }}
              className="w-full p-2 text-center text-sm font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground hover:bg-[#e9eef8] rounded-xl transition-colors"
            >
              Cancel
            </button>
          </div>
        ) : null}

        {!scanning && !manualMode && (
          <button
            onClick={() => {
              if (selectedEvent) {
                window.open(`/checkin/admin/event/${selectedEvent}/qr`, '_blank');
              }
            }}
            disabled={!selectedEvent}
            className="flex-1 flex flex-col items-center justify-center space-y-2 bg-card text-[#89abe3] border-2 border-[#89abe3] p-4 rounded-xl font-bold shadow-sm hover:bg-[#e9eef8] transition-all active:scale-[0.98] disabled:opacity-50 h-28"
          >
            <QrCode className="w-8 h-8" />
            <span className="text-sm tracking-wide text-center">Show Event QR</span>
          </button>
        )}
      </div>

      {scanError && <p role="alert" className="w-full rounded-lg bg-red-50 p-3 text-sm text-red-700">{scanError}</p>}

      {selectedEvent && <Link href={`/checkin/admin/event/${selectedEvent}/appearance`} className="block w-full rounded-xl border border-border bg-card px-4 py-3 text-center text-sm font-bold text-foreground hover:bg-muted">Check-in appearance</Link>}

      {/* Results / Status Card */}
      {checkInLoading && (
        <div className="w-full p-8 bg-card border border-border rounded-xl shadow-sm flex flex-col items-center justify-center space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-[#89abe3]" />
          <p className="text-sm font-bold text-foreground animate-pulse uppercase tracking-wider">Processing check-in...</p>
        </div>
      )}

      {checkInStatus && !checkInLoading && (
        <div className="w-full bg-card border border-border rounded-xl shadow-md overflow-hidden animate-in fade-in slide-in-from-bottom-2">
          <div className={`p-4 flex items-center space-x-3 text-white ${checkInStatus.success ? 'bg-green-600' : 'bg-red-600'}`}>
            {checkInStatus.success ? <CheckCircle className="w-6 h-6" /> : <XCircle className="w-6 h-6" />}
            <span className="font-bold tracking-wide">{checkInStatus.msg}</span>
          </div>
          {scannedUser && <div className="p-5 space-y-4">
            <div className="flex justify-between items-start border-b border-[#e9eef8] pb-4">
              <div>
                <h3 className="text-xl font-bold text-foreground">{scannedUser.first_name} {scannedUser.last_name}</h3>
                <p className="text-sm text-muted-foreground font-medium">{scannedUser.email}</p>
              </div>
              <div className="text-right bg-muted p-2 rounded-lg border border-[#e9eef8]">
                <div className="text-xl font-bold text-[#89abe3] leading-none">{scannedUser.total_points ?? 0}</div>
                <div className="text-[9px] text-muted-foreground uppercase font-bold tracking-widest mt-1">Total Pts</div>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-muted p-3 rounded-lg border border-[#e9eef8]">
                <span className="text-muted-foreground font-semibold block text-[10px] uppercase tracking-wider mb-1">Major</span>
                <span className="font-bold text-foreground">{normalizeMajor(scannedUser.major) || "N/A"}</span>
              </div>
              <div className="bg-muted p-3 rounded-lg border border-[#e9eef8]">
                <span className="text-muted-foreground font-semibold block text-[10px] uppercase tracking-wider mb-1">Year</span>
                <span className="font-bold text-foreground">{scannedUser.year || "N/A"}</span>
              </div>
            </div>
          </div>}
        </div>
      )}

    </div>
  );
}
