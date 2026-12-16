import React, { useState, useEffect } from 'react';
import { Bus, Search, Clock, LogOut, ArrowLeft, UserCheck } from 'lucide-react';

export default function DriverPortal({ user, socket, api, onLogout }) {
  const [trips, setTrips] = useState([]);
  const [selectedTrip, setSelectedTrip] = useState(null);
  const [passengers, setPassengers] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [pointFilter, setPointFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    api('/trips').then((data) => {
      setTrips(data);
      if (data.length === 1) setSelectedTrip(data[0]);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!selectedTrip) return;
    api(`/passengers?tripId=${selectedTrip._id}`).then(setPassengers);
    socket?.emit('join_trip_room', selectedTrip._id);

    const handleUpdate = (updated) => {
      if (updated.tripId?._id === selectedTrip._id || updated.tripId === selectedTrip._id) {
        setPassengers((prev) => prev.map((p) => (p._id === updated._id ? updated : p)));
      }
    };
    socket?.on('passenger_updated', handleUpdate);
    return () => socket?.off('passenger_updated', handleUpdate);
  }, [selectedTrip, socket]);

  const handleStatusChange = async (paxId, newStatus) => {
    setUpdatingId(paxId);
    try {
      const updated = await api(`/passengers/${paxId}/status`, 'PUT', { status: newStatus });
      setPassengers((prev) => prev.map((p) => (p._id === updated._id ? updated : p)));
    } finally {
      setUpdatingId(null);
    }
  };

  const activePax = passengers.filter((p) => p.status !== 'Cancelled');
  const boardedCount = activePax.filter((p) => p.status === 'Boarded').length;
  const pendingCount = activePax.filter((p) => p.status === 'Pending' || p.status === 'Not Boarded').length;
  const boardingPoints = ['ALL', ...new Set(activePax.map((p) => p.boardingPoint))];

  const filteredPax = activePax.filter((p) => {
    const q = search.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      p.bookingId.toLowerCase().includes(q) ||
      p.seatNumber.toLowerCase().includes(q);
    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'PENDING' ? p.status !== 'Boarded' : p.status === 'Boarded');
    const matchesPoint = pointFilter === 'ALL' || p.boardingPoint === pointFilter;
    return matchesSearch && matchesStatus && matchesPoint;
  });

  return (
    <div className="min-h-screen bg-slate-100 pb-20">
      <header className="bg-slate-900 text-white px-4 py-4 sticky top-0 z-20 shadow-md">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-blue-600 p-2 rounded-xl"><Bus className="w-5 h-5" /></div>
            <div>
              <h1 className="font-bold text-base leading-tight">BusSync Driver</h1>
              <p className="text-xs text-slate-300">{user.name}</p>
            </div>
          </div>
          <button onClick={onLogout} className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-xl text-xs font-medium">
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4">
        {loading ? (
          <div className="text-center py-12 text-slate-500">Loading assigned trips...</div>
        ) : !selectedTrip ? (
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Your Assigned Trips</h2>
            {trips.length === 0 ? (
              <div className="bg-white p-6 rounded-2xl text-center text-slate-500 shadow-sm">No trips assigned yet.</div>
            ) : (
              trips.map((t) => (
                <button key={t._id} onClick={() => setSelectedTrip(t)} className="w-full text-left bg-white p-5 rounded-2xl shadow-sm border border-slate-200 hover:border-blue-600 transition">
                  <div className="flex justify-between items-start mb-2">
                    <span className="bg-blue-50 text-blue-800 text-xs font-bold px-2.5 py-1 rounded-full">{t.busId?.busNumber}</span>
                    <span className="bg-emerald-50 text-emerald-700 text-xs font-semibold px-2.5 py-1 rounded-full">{t.status}</span>
                  </div>
                  <div className="text-lg font-bold text-slate-900">{t.source} → {t.destination}</div>
                  <div className="text-sm text-slate-500 mt-1 flex items-center gap-3">
                    <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> {t.departureDate} • {t.departureTime}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-blue-950 text-white p-4 rounded-2xl shadow-sm">
              {trips.length > 1 && (
                <button onClick={() => setSelectedTrip(null)} className="text-xs text-blue-300 flex items-center gap-1 mb-2">
                  <ArrowLeft className="w-3.5 h-3.5" /> Switch Trip
                </button>
              )}
              <div className="flex justify-between items-center">
                <div>
                  <div className="text-xs text-blue-300 font-semibold">{selectedTrip.busId?.busNumber} • {selectedTrip.busId?.busName}</div>
                  <div className="text-xl font-bold mt-0.5">{selectedTrip.source} → {selectedTrip.destination}</div>
                  <div className="text-xs text-blue-200 mt-1">{selectedTrip.departureDate} at {selectedTrip.departureTime}</div>
                </div>
                {selectedTrip.isDemo && <span className="bg-amber-400 text-slate-950 text-[10px] font-extrabold px-2 py-0.5 rounded uppercase">Demo</span>}
              </div>

              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-blue-900 text-center">
                <div className="bg-blue-900/60 p-2 rounded-xl">
                  <div className="text-lg font-extrabold">{activePax.length}</div>
                  <div className="text-[11px] text-blue-200">Total</div>
                </div>
                <div className="bg-emerald-600/30 border border-emerald-500/40 p-2 rounded-xl">
                  <div className="text-lg font-extrabold text-emerald-300">{boardedCount}</div>
                  <div className="text-[11px] text-emerald-200">Boarded</div>
                </div>
                <div className="bg-amber-500/20 border border-amber-400/40 p-2 rounded-xl">
                  <div className="text-lg font-extrabold text-amber-300">{pendingCount}</div>
                  <div className="text-[11px] text-amber-200">Pending</div>
                </div>
              </div>
            </div>

            <div className="bg-white p-3 rounded-2xl shadow-sm space-y-2.5">
              <div className="relative">
                <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="Search seat (L1), name, or BK ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-100 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="flex gap-2">
                {['ALL', 'PENDING', 'BOARDED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${statusFilter === st ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {st === 'ALL' ? `All (${activePax.length})` : st === 'PENDING' ? `Pending (${pendingCount})` : `Boarded (${boardedCount})`}
                  </button>
                ))}
              </div>
              <select
                value={pointFilter}
                onChange={(e) => setPointFilter(e.target.value)}
                className="w-full bg-slate-100 text-slate-700 text-xs font-semibold px-3 py-2.5 rounded-xl focus:outline-none"
              >
                {boardingPoints.map((pt) => (
                  <option key={pt} value={pt}>{pt === 'ALL' ? 'All Boarding Points' : `Pickup: ${pt}`}</option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              {filteredPax.map((p) => {
                const isBoarded = p.status === 'Boarded';
                return (
                  <div key={p._id} className={`bg-white p-4 rounded-2xl shadow-sm border-l-4 ${isBoarded ? 'border-emerald-500' : p.status === 'Not Boarded' ? 'border-red-500' : 'border-amber-400'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-blue-950 text-white flex flex-col items-center justify-center shrink-0">
                          <span className="text-[10px] uppercase text-blue-300 leading-none">Seat</span>
                          <span className="text-base font-extrabold leading-tight">{p.seatNumber}</span>
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 text-base">{p.name}</div>
                          <div className="text-xs text-slate-500 font-medium">{p.bookingId} • {p.phone}</div>
                          <div className="text-xs text-slate-700 font-semibold mt-1">📍 {p.boardingPoint}</div>
                        </div>
                      </div>
                      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${isBoarded ? 'bg-emerald-100 text-emerald-800' : p.status === 'Not Boarded' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                        {p.status}
                      </span>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex gap-2">
                      {!isBoarded ? (
                        <>
                          <button
                            disabled={updatingId === p._id}
                            onClick={() => handleStatusChange(p._id, 'Boarded')}
                            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm transition"
                          >
                            ✓ Mark as Boarded
                          </button>
                          {p.status !== 'Not Boarded' && (
                            <button
                              disabled={updatingId === p._id}
                              onClick={() => handleStatusChange(p._id, 'Not Boarded')}
                              className="px-3.5 bg-red-50 hover:bg-red-100 text-red-700 font-semibold rounded-xl text-xs"
                            >
                              No-Show
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="w-full flex items-center justify-between text-xs bg-emerald-50 text-emerald-800 px-3 py-2.5 rounded-xl">
                          <span className="font-semibold flex items-center gap-1.5">
                            <UserCheck className="w-4 h-4 text-emerald-600" />
                            Boarded {p.boardedAt ? `at ${new Date(p.boardedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                          </span>
                          <button onClick={() => handleStatusChange(p._id, 'Pending')} className="text-slate-500 underline font-medium">Undo</button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
