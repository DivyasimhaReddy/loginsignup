import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Bus,
  History,
  LogOut,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  QrCode,
  X,
  Phone,
  MapPin,
  Menu,
  ShieldCheck
} from 'lucide-react';

export default function DriverPortal({ user, socket, api, onLogout }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tab, setTab] = useState('buses');
  const [trips, setTrips] = useState([]);
  const [passengers, setPassengers] = useState([]);
  const [selectedTripId, setSelectedTripId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // QR Scanner states
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scannedPassenger, setScannedPassenger] = useState(null);
  const [verifyingQr, setVerifyingQr] = useState(false);
  const scannerRef = useRef(null);
  const scanLockRef = useRef(false);

  useEffect(() => {
    Promise.all([api('/trips'), api('/passengers')])
      .then(([t, p]) => {
        setTrips(Array.isArray(t) ? t : []);
        setPassengers(Array.isArray(p) ? p : []);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error loading driver data:', err);
        setLoading(false);
      });

    socket?.emit('join_owner_room', user?.ownerId);

    const onPax = (updatedPax) => {
      setPassengers((prev) =>
        prev.some((x) => x._id === updatedPax._id)
          ? prev.map((x) => (x._id === updatedPax._id ? updatedPax : x))
          : [...prev, updatedPax]
      );
    };

    const onPaxDeleted = ({ _id }) => {
      setPassengers((prev) => prev.filter((p) => p._id !== _id));
    };

    const onTripDeleted = ({ _id }) => {
      setTrips((prev) => prev.filter((t) => t._id !== _id));
      setSelectedTripId((curr) => (curr === _id ? null : curr));
    };

    const onTrip = (updatedTrip) => {
      setTrips((prev) =>
        prev.map((x) => (x._id === updatedTrip._id ? updatedTrip : x))
      );
    };

    socket?.on('passenger_updated', onPax);
    socket?.on('passenger_deleted', onPaxDeleted);
    socket?.on('trip_deleted', onTripDeleted);
    socket?.on('trip_updated', onTrip);

    return () => {
      socket?.off('passenger_updated', onPax);
      socket?.off('passenger_deleted', onPaxDeleted);
      socket?.off('trip_deleted', onTripDeleted);
      socket?.off('trip_updated', onTrip);
    };
  }, [socket, api, user?.ownerId]);

  useEffect(() => {
    if (selectedTripId) {
      socket?.emit('join_trip_room', selectedTripId);
    }
  }, [selectedTripId, socket]);

  // Start / stop HTML5 camera QR scanner when scannerOpen changes
  useEffect(() => {
    if (!scannerOpen || !selectedTripId) return;

    let html5Qr = null;
    let isCancelled = false;
    scanLockRef.current = false;

    const startCamera = async () => {
      try {
        html5Qr = new Html5Qrcode('driver-qr-reader');
        scannerRef.current = html5Qr;
        await html5Qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          async (decodedText) => {
            if (scanLockRef.current || isCancelled) return;
            scanLockRef.current = true;
            setVerifyingQr(true);
            setScanError('');

            try {
              const res = await api('/qr/verify', 'POST', {
                qrPayload: decodedText,
                tripId: selectedTripId,
              });
              

              if (res?.verified && res?.passenger) {
                setScannedPassenger(res.passenger);
                setScannerOpen(false);
              } else {
                setScanError(res?.message || 'Invalid or expired QR code.');
                setTimeout(() => {
                  scanLockRef.current = false;
                }, 2000);
              }
            }             } catch (err) {
              setScanError(err?.message || 'Network error verifying QR code.');
              setTimeout(() => {
                scanLockRef.current = false;
              }, 2000);
            }
 finally {
              if (!isCancelled) setVerifyingQr(false);
            }
          },
          () => {}
        );
      } catch (err) {
        console.error('Camera start failed:', err);
        if (!isCancelled) {
          setScanError('Could not access camera. Please allow camera permission in Android Settings.');
        }
      }
    };

    startCamera();

    return () => {
      isCancelled = true;
      if (scannerRef.current) {
        scannerRef.current
          .stop()
          .then(() => scannerRef.current?.clear())
          .catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [scannerOpen, selectedTripId, api]);

  const handleStatusChange = async (passengerId, newStatus) => {
    const updated = await api(`/passengers/${passengerId}/status`, 'PUT', {
      status: newStatus
    });
    if (updated && updated._id) {
      setPassengers((prev) =>
        prev.map((p) => (p._id === updated._id ? updated : p))
      );
      if (scannedPassenger?._id === updated._id) {
        setScannedPassenger(null);
      }
    }
  };

  const activeTrips = trips.filter((t) => t.status !== 'Completed');
  const historyTrips = trips.filter((t) => t.status === 'Completed');
  const activeTripIds = new Set(activeTrips.map((t) => t._id));

  const isArrived = (st) => st === 'Arrived' || st === 'Boarded';
  const isNotArrived = (st) => st === 'Not Arrived' || st === 'Not Boarded';
  const isPending = (st) => !isArrived(st) && !isNotArrived(st) && st !== 'Cancelled';

  const sortBySeat = (list) =>
    [...list].sort((a, b) =>
      String(a.seatNumber || '').localeCompare(String(b.seatNumber || ''), undefined, {
        numeric: true,
        sensitivity: 'base'
      })
    );

  const selectedTrip = trips.find((t) => t._id === selectedTripId);
  const selectedTripPassengers = sortBySeat(
    passengers.filter((p) => (p.tripId?._id || p.tripId) === selectedTripId)
  );
  const pendingTripPassengers = selectedTripPassengers.filter((p) => isPending(p.status));

  const filteredPendingPassengers = pendingTripPassengers.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.seatNumber?.toLowerCase().includes(q) ||
      p.name?.toLowerCase().includes(q) ||
      p.phone?.toLowerCase().includes(q) ||
      p.boardingPoint?.toLowerCase().includes(q)
    );
  });

  const activePassengers = passengers.filter((p) =>
    activeTripIds.has(p.tripId?._id || p.tripId)
  );
  const arrivedPassengers = sortBySeat(activePassengers.filter((p) => isArrived(p.status)));
  const notArrivedPassengers = sortBySeat(activePassengers.filter((p) => isNotArrived(p.status)));

  const badge = (st) => {
    if (isArrived(st)) return 'bg-emerald-100 text-emerald-800';
    if (isNotArrived(st)) return 'bg-red-100 text-red-800';
    if (st === 'Cancelled') return 'bg-slate-200 text-slate-600';
    return 'bg-amber-100 text-amber-800';
  };

  const navItems = [
    { id: 'buses', label: 'Buses', icon: Bus },
    { id: 'history', label: 'Trip History', icon: History },
    { id: 'arrived', label: 'Arrived', icon: CheckCircle2, count: arrivedPassengers.length },
    { id: 'not-arrived', label: 'Not Arrived', icon: XCircle, count: notArrivedPassengers.length }
  ];

  const renderStatusTab = (title, subtitle, mode) => {
    const statusPredicate = mode === 'arrived' ? isArrived : isNotArrived;

    if (!selectedTrip) {
      return (
        <div>
          <div className="mb-5">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{title} — Select a Bus</h2>
            <p className="text-xs sm:text-sm text-slate-500">{subtitle}</p>
          </div>

          {activeTrips.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500 text-sm">
              No active trips found for Owner ID {user?.ownerCode}.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeTrips.map((trip) => {
                const tripPax = passengers.filter(
                  (p) => (p.tripId?._id || p.tripId) === trip._id
                );
                const statusCount = tripPax.filter((p) => statusPredicate(p.status)).length;
                const pendingCount = tripPax.filter((p) => isPending(p.status)).length;

                return (
                  <div
                    key={trip._id}
                    onClick={() => {
                      setSelectedTripId(trip._id);
                      setSearchQuery('');
                    }}
                    className="bg-white border border-slate-200 hover:border-emerald-500 rounded-xl p-4 sm:p-5 shadow-sm cursor-pointer transition"
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                        {trip.status || 'BOARDING'}
                      </span>
                      <span className="text-xs text-slate-400">
                        {trip.departureDate} {trip.departureTime ? `• ${trip.departureTime}` : ''}
                      </span>
                    </div>
                    <h3 className="font-bold text-base sm:text-lg text-slate-900 mb-1">
                      {trip.source} - {trip.destination}
                    </h3>
                    {(trip.busNumber || trip.busDetails) && (
                      <p className="text-xs font-medium text-slate-600 mb-3">
                        {trip.busNumber} {trip.busNumber && trip.busDetails ? '•' : ''} {trip.busDetails}
                      </p>
                    )}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500">Pending: {pendingCount}</span>
                      <span
                        className={`font-semibold ${
                          mode === 'arrived' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {title}: {statusCount} / {tripPax.length}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    const tripStatusList = selectedTripPassengers.filter((p) => statusPredicate(p.status));
    const q = searchQuery.trim().toLowerCase();
    const displayed = !q
      ? tripStatusList
      : tripStatusList.filter(
          (p) =>
            p.seatNumber?.toLowerCase().includes(q) ||
            p.name?.toLowerCase().includes(q) ||
            p.phone?.toLowerCase().includes(q) ||
            p.boardingPoint?.toLowerCase().includes(q)
        );

    return (
      <div>
        <button
          onClick={() => {
            setSelectedTripId(null);
            setSearchQuery('');
          }}
          className="flex items-center gap-2 text-sm text-slate-600 hover:text-emerald-700 font-medium mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All Buses
        </button>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 mb-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {selectedTrip.source} - {selectedTrip.destination} ({title})
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {selectedTrip.departureDate}
              {selectedTrip.departureTime ? ` at ${selectedTrip.departureTime}` : ''}
              {selectedTrip.busNumber ? ` • Bus: ${selectedTrip.busNumber}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 font-bold">
              Pending: {pendingTripPassengers.length}
            </span>
            <span
              className={`px-3 py-1.5 rounded-lg font-bold ${
                mode === 'arrived' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'
              }`}
            >
              {title}: {tripStatusList.length} / {selectedTripPassengers.length}
            </span>
          </div>
        </div>

        <div className="relative mb-4">
          <input
            type="text"
            value={searchQuery}
            placeholder={`Search ${title} Seat, Name, or Boarding Point...`}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-4 py-3 pr-16 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Clear
            </button>
          )}
        </div>

        {/* Mobile & Tablet Cards (< lg) */}
        <div className="lg:hidden space-y-3">
          {displayed.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-400 text-sm">
              {searchQuery
                ? `No passengers matching "${searchQuery}"`
                : `No passengers marked as ${title} for this bus yet.`}
            </div>
          ) : (
            displayed.map((p) => (
              <div
                key={p._id}
                className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-xs">
                      {p.seatNumber}
                    </span>
                    <div>
                      <p className="font-bold text-slate-900 text-sm">{p.name}</p>
                      <p className="text-xs text-slate-500">
                        {p.phone || 'No phone'} • {p.boardingPoint || 'Main Stop'}
                      </p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${badge(p.status)}`}>
                    {p.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                  {mode !== 'arrived' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(p._id, 'Arrived')}
                      className="py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      Mark Arrived
                    </button>
                  )}
                  {mode !== 'not-arrived' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(p._id, 'Not Arrived')}
                      className="py-2 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-700"
                    >
                      Mark Not Arrived
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleStatusChange(p._id, 'Pending')}
                    className="py-2 rounded-lg text-xs font-bold border border-amber-300 bg-amber-50 text-amber-800"
                  >
                    Move to Pending
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (>= lg) */}
        <div className="hidden lg:block bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3.5 px-4">Seat</th>
                <th className="py-3.5 px-4">Passenger</th>
                <th className="py-3.5 px-4">Phone</th>
                <th className="py-3.5 px-4">Boarding Point</th>
                <th className="py-3.5 px-4">Status &amp; Switch</th>
                <th className="py-3.5 px-4">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {displayed.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400">
                    {searchQuery
                      ? `No passengers matching "${searchQuery}"`
                      : `No passengers marked as ${title} for this bus yet.`}
                  </td>
                </tr>
              ) : (
                displayed.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-bold text-slate-900">{p.seatNumber}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800">{p.name}</td>
                    <td className="py-3.5 px-4 text-slate-600">{p.phone || '-'}</td>
                    <td className="py-3.5 px-4 text-slate-600">{p.boardingPoint || '-'}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${badge(p.status)}`}>
                          {p.status}
                        </span>
                        {mode !== 'arrived' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(p._id, 'Arrived')}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            Arrived
                          </button>
                        )}
                        {mode !== 'not-arrived' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(p._id, 'Not Arrived')}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-700"
                          >
                            Not Arrived
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStatusChange(p._id, 'Pending')}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold border border-amber-300 bg-amber-50 text-amber-800"
                        >
                          Pending
                        </button>
                        </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      {p.boardedAt ? new Date(p.boardedAt).toLocaleTimeString() : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Responsive Sidebar / Top Mobile Header */}
      <aside className="w-full md:w-64 bg-emerald-950 text-white flex flex-col shrink-0 sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
        <div className="px-4 py-3.5 md:p-5 border-b border-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 p-2 rounded-lg shrink-0">
              <Bus className="w-5 h-5 md:w-6 md:h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-base md:text-lg leading-tight">BusSync Driver</h1>
              <p className="text-[11px] md:text-xs text-emerald-300 font-semibold">
                {user?.name} {user?.ownerCode ? `• ID: ${user.ownerCode}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-lg bg-emerald-900/80 text-emerald-100 hover:bg-emerald-800"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        <nav className={`${mobileMenuOpen ? 'block' : 'hidden'} md:block p-3 space-y-1`}>
        {navItems.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              onClick={() => {
                setTab(id);
                setSearchQuery('');
                setSelectedTripId(null);
                setScannerOpen(false);
                setScannedPassenger(null);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-lg text-sm font-medium transition ${
                tab === id
                  ? 'bg-emerald-600 text-white'
                  : 'text-emerald-200 hover:bg-emerald-900/60 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                {React.createElement(Icon, { className: 'w-4 h-4' })}
                {label}
              </span>

              {typeof count === 'number' && (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                    tab === id
                      ? 'bg-white/20 text-white'
                      : id === 'arrived'
                      ? 'bg-emerald-900 text-emerald-200'
                      : 'bg-red-950/80 text-red-200'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          ))}

          <div className="pt-2 mt-2 border-t border-emerald-900">
            <button
              onClick={onLogout}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-emerald-200 hover:text-white hover:bg-emerald-900/60 transition"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 md:p-8 max-w-6xl mx-auto w-full pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        {loading ? (
          <div className="text-slate-500 text-sm">Loading assigned buses...</div>
        ) : (
          <>
            {tab === 'buses' && !selectedTrip && (
              <div>
                <div className="mb-5">
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                    Buses &amp; Active Routes
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Tap any route card to scan QR passes and verify passenger arrivals
                  </p>
                </div>

                {activeTrips.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500 text-sm">
                    No active trips found for Owner ID {user?.ownerCode}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activeTrips.map((trip) => {
                      const tripPax = passengers.filter(
                        (p) => (p.tripId?._id || p.tripId) === trip._id
                      );
                      const arrivedCount = tripPax.filter((p) => isArrived(p.status)).length;
                      const pendingCount = tripPax.filter((p) => isPending(p.status)).length;

                      return (
                        <div
                          key={trip._id}
                          onClick={() => {
                            setSelectedTripId(trip._id);
                            setSearchQuery('');
                            setScanError('');
                            setScannedPassenger(null);
                            setScannerOpen(true);
                          }}
                          className="bg-white border border-slate-200 hover:border-emerald-500 rounded-xl p-4 sm:p-5 shadow-sm cursor-pointer transition"
                        >
                          <div className="flex items-center justify-between mb-2.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                              {trip.status || 'BOARDING'}
                            </span>
                            <span className="text-xs text-slate-400">
                              {trip.departureDate}{' '}
                              {trip.departureTime ? `• ${trip.departureTime}` : ''}
                            </span>
                          </div>

                          <h3 className="text-base sm:text-lg font-bold text-slate-900">
                            {trip.source} - {trip.destination}
                          </h3>

                          {(trip.busNumber || trip.busDetails) && (
                            <p className="text-xs font-semibold text-emerald-800 mt-1">
                              {trip.busNumber}{' '}
                              {trip.busNumber && trip.busDetails ? '•' : ''} {trip.busDetails}
                            </p>
                          )}
                          {trip.driverName && (
                            <p className="text-xs text-slate-500 mt-0.5">
                              Driver: {trip.driverName}
                            </p>
                          )}

                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                            <span className="text-amber-700 font-semibold">
                              Pending: {pendingCount}
                            </span>
                            <span className="text-emerald-700 font-semibold">
                              Arrived: {arrivedCount} / {tripPax.length}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'buses' && selectedTrip && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <button
                    onClick={() => {
                      setSelectedTripId(null);
                      setSearchQuery('');
                      setScannerOpen(false);
                      setScannedPassenger(null);
                    }}
                    className="flex items-center gap-2 text-sm text-slate-600 hover:text-emerald-700 font-medium"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to All Buses
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setScanError('');
                      setScannedPassenger(null);
                      setScannerOpen((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition"
                  >
                    {scannerOpen ? (
                      <>
                        <X className="w-4 h-4" /> Close Scanner
                      </>
                    ) : (
                      <>
                        <QrCode className="w-4 h-4" /> Scan Passenger QR
                      </>
                    )}
                  </button>
                </div>

                {/* Live Camera QR Scanner Box */}
                {scannerOpen && (
                  <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 mb-5 shadow-lg border border-slate-800">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-emerald-400" />
                        <div>
                          <h3 className="text-sm font-bold">Scan Live QR Boarding Pass</h3>
                          <p className="text-[11px] text-slate-400">
                            Point camera at passenger&apos;s live rotating QR screen
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setScannerOpen(false)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div
                      id="driver-qr-reader"
                      className="w-full max-w-sm mx-auto rounded-xl overflow-hidden bg-black"
                    />

                    {verifyingQr && (
                      <p className="text-center text-xs font-semibold text-emerald-300 mt-3">
                        Verifying cryptographic QR signature...
                      </p>
                    )}

                    {scanError && (
                      <div className="mt-3 bg-red-950/90 border border-red-700 text-red-200 text-xs font-semibold p-3 rounded-xl text-center">
                        {scanError}
                      </div>
                    )}
                  </div>
                )}

                {/* Verified Scanned Passenger Card (Confirm Arrived / Not Arrived) */}
                {scannedPassenger && (
                  <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 sm:p-5 mb-5 shadow-md">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-bold">
                            Seat {scannedPassenger.seatNumber}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
                            <ShieldCheck className="w-4 h-4" /> Verified Live QR Pass
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-2">
                          {scannedPassenger.name}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setScannedPassenger(null)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-emerald-100"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-700 mt-3 pt-3 border-t border-emerald-200">
                      <p className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          <strong>Phone:</strong> {scannedPassenger.phone || 'N/A'}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          <strong>Boarding:</strong> {scannedPassenger.boardingPoint || 'Main Stop'}
                        </span>
                      </p>
                      <p>
                        <strong>Current Status:</strong>{' '}
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold ${badge(
                            scannedPassenger.status
                          )}`}
                        >
                          {scannedPassenger.status || 'Pending'}
                        </span>
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-4">
                      <button
                        type="button"
                        onClick={() => handleStatusChange(scannedPassenger._id, 'Arrived')}
                        className="py-3 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition"
                      >
                        Confirm Arrived
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(scannedPassenger._id, 'Not Arrived')}
                        className="py-3 rounded-xl text-sm font-bold bg-red-600 hover:bg-red-700 text-white shadow-sm transition"
                      >
                        Mark Not Arrived
                      </button>
                    </div>
                  </div>
                )}

                {/* Trip Header Card */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 mb-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                      {selectedTrip.source} - {selectedTrip.destination}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                      {selectedTrip.departureDate}
                      {selectedTrip.departureTime ? ` at ${selectedTrip.departureTime}` : ''}
                      {selectedTrip.busNumber ? ` • Bus: ${selectedTrip.busNumber}` : ''}
                      {selectedTrip.busDetails ? ` • ${selectedTrip.busDetails}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 font-bold">
                      Pending: {pendingTripPassengers.length}
                    </span>
                    <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 font-bold">
                      Arrived: {selectedTripPassengers.filter((p) => isArrived(p.status)).length} /{' '}
                      {selectedTripPassengers.length}
                    </span>
                  </div>
                </div>

                {/* Search Box */}
                <div className="relative mb-4">
                  <input
                    type="text"
                    value={searchQuery}
                    placeholder="Search Pending Seat (L12), Name, or Boarding Point..."
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full px-4 py-3 pr-16 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Mobile & Tablet Passenger Cards (< lg) — No cut-off buttons */}
                <div className="lg:hidden space-y-3">
                  {filteredPendingPassengers.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-400 text-sm">
                      {searchQuery
                        ? `No pending passengers matching "${searchQuery}"`
                        : selectedTripPassengers.length > 0
                        ? 'All passengers for this trip have been checked off (see Arrived / Not Arrived tabs).'
                        : 'No passengers assigned to this trip yet.'}
                    </div>
                  ) : (
                    filteredPendingPassengers.map((p) => (
                      <div
                        key={p._id}
                        className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-xs">
                              {p.seatNumber}
                            </span>
                            <div>
                              <p className="font-bold text-slate-900 text-sm">{p.name}</p>
                              <p className="text-xs text-slate-500">
                                {p.phone || 'No phone'} • {p.boardingPoint || 'Main Stop'}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${badge(
                              p.status
                            )}`}
                          >
                            {p.status || 'Pending'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleStatusChange(p._id, 'Arrived')}
                            className="py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition"
                          >
                            Arrived
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(p._id, 'Not Arrived')}
                            className="py-2 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-700 transition"
                          >
                            Not Arrived
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table (>= lg) */}
                <div className="hidden lg:block bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                        <th className="py-3.5 px-4">Seat</th>
                        <th className="py-3.5 px-4">Passenger</th>
                        <th className="py-3.5 px-4">Phone</th>
                        <th className="py-3.5 px-4">Boarding Point</th>
                        <th className="py-3.5 px-4">Arrival Status</th>
                        <th className="py-3.5 px-4">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredPendingPassengers.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="py-8 text-center text-slate-400">
                            {searchQuery
                              ? `No pending passengers matching "${searchQuery}"`
                              : selectedTripPassengers.length > 0
                              ? 'All passengers for this trip have been checked off (see Arrived / Not Arrived tabs).'
                              : 'No passengers assigned to this trip yet.'}
                          </td>
                        </tr>
                      ) : (
                        filteredPendingPassengers.map((p) => (
                          <tr key={p._id} className="hover:bg-slate-50/80">
                            <td className="py-3.5 px-4 font-bold text-slate-900">{p.seatNumber}</td>
                            <td className="py-3.5 px-4 font-semibold text-slate-800">{p.name}</td>
                            <td className="py-3.5 px-4 text-slate-600">{p.phone || '-'}</td>
                            <td className="py-3.5 px-4 text-slate-600">{p.boardingPoint || '-'}</td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${badge(
                                    p.status
                                  )}`}
                                >
                                  {p.status || 'Pending'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(p._id, 'Arrived')}
                                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                  Arrived
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(p._id, 'Not Arrived')}
                                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-700"
                                >
                                  Not Arrived
                                </button>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-500">
                              {p.boardedAt ? new Date(p.boardedAt).toLocaleTimeString() : '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'history' && (
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-1">Trip History</h2>
                <p className="text-xs sm:text-sm text-slate-500 mb-6">Completed bus trips</p>

                {historyTrips.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500 text-sm">
                    No completed trips in history yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {historyTrips.map((trip) => {
                      const tripPax = passengers.filter(
                        (p) => (p.tripId?._id || p.tripId) === trip._id
                      );
                      const arrivedCount = tripPax.filter((p) => isArrived(p.status)).length;
                      const notArrivedCount = tripPax.filter((p) => !isArrived(p.status)).length;

                      return (
                        <div
                          key={trip._id}
                          className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div>
                            <h3 className="font-bold text-slate-900">
                              {trip.source} - {trip.destination}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {trip.departureDate}
                              {trip.departureTime ? ` • ${trip.departureTime}` : ''}
                              {trip.busNumber ? ` • Bus: ${trip.busNumber}` : ''}
                              {trip.driverName ? ` • Driver: ${trip.driverName}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-3 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-800">
                              Total: {tripPax.length}
                            </span>
                            <span className="px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700">
                              Arrived: {arrivedCount}
                            </span>
                            <span className="px-3 py-1 rounded-lg text-xs font-semibold bg-red-50 text-red-700">
                              Not Arrived: {notArrivedCount}
                            </span>
                            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                              Completed
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'arrived' &&
              renderStatusTab(
                'Arrived',
                'Click any route card to view arrived passengers for that bus',
                'arrived'
              )}

            {tab === 'not-arrived' &&
              renderStatusTab(
                'Not Arrived',
                'Click any route card to view not-arrived passengers for that bus',
                'not-arrived'
              )}
          </>
        )}
      </main>
    </div>
  );
}
