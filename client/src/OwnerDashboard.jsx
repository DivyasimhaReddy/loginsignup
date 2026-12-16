import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Bus, Users, Route, UserCheck, Radio, History, FileBarChart, Settings, LogOut, Search, Download, Edit3, Trash2 } from 'lucide-react';

export default function OwnerDashboard({ user, socket, api, onLogout }) {
  const [tab, setTab] = useState('dashboard');
  const [buses, setBuses] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [trips, setTrips] = useState([]);
  const [passengers, setPassengers] = useState([]);
  const [selectedTripId, setSelectedTripId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const [busForm, setBusForm] = useState({ busNumber: '', busName: '', busType: 'AC Sleeper', totalSeats: 40 });
  const [driverForm, setDriverForm] = useState({ name: '', email: '', phone: '', password: '', licenseNumber: '' });
  const [tripForm, setTripForm] = useState({ source: '', destination: '', departureDate: '', departureTime: '', busId: '', driverId: '' });
  const [paxForm, setPaxForm] = useState({ tripId: '', name: '', phone: '', seatNumber: '', boardingPoint: '' });
  const [editingPax, setEditingPax] = useState(null);

  useEffect(() => {
    Promise.all([api('/buses'), api('/drivers'), api('/trips'), api('/passengers')]).then(([b, d, t, p]) => {
      setBuses(b); setDrivers(d); setTrips(t); setPassengers(p);
      if (t.length > 0) setSelectedTripId((prev) => prev || t[0]._id);
      setLoading(false);
    });
    socket?.emit('join_owner_room', user.ownerId);
    const onPax = (u) => setPassengers((prev) => (prev.some((x) => x._id === u._id) ? prev.map((x) => (x._id === u._id ? u : x)) : [...prev, u]));
    const onTrip = (u) => setTrips((prev) => prev.map((x) => (x._id === u._id ? u : x)));
    socket?.on('passenger_updated', onPax);
    socket?.on('trip_updated', onTrip);
    return () => { socket?.off('passenger_updated', onPax); socket?.off('trip_updated', onTrip); };
  }, [socket]);

  const activeTrips = trips.filter((t) => t.status === 'Boarding' || t.status === 'Scheduled');
  const boardedTotal = passengers.filter((p) => p.status === 'Boarded').length;
  const pendingTotal = passengers.filter((p) => p.status === 'Pending' || p.status === 'Not Boarded').length;
  const cancelledTotal = passengers.filter((p) => p.status === 'Cancelled').length;

  const liveTrip = trips.find((t) => t._id === selectedTripId) || trips[0];
  const livePax = passengers.filter((p) => (p.tripId?._id || p.tripId) === liveTrip?._id && p.status !== 'Cancelled');
  const liveBoarded = livePax.filter((p) => p.status === 'Boarded').length;
  const liveProgress = livePax.length ? Math.round((liveBoarded / livePax.length) * 100) : 0;

  const addBus = async () => {
    if (!busForm.busNumber || !busForm.busName) return;
    setBuses([await api('/buses', 'POST', busForm), ...buses]);
    setBusForm({ busNumber: '', busName: '', busType: 'AC Sleeper', totalSeats: 40 });
  };
  const addDriver = async () => {
    if (!driverForm.name || !driverForm.email) return;
    const res = await api('/drivers', 'POST', driverForm);
    if (res._id) { setDrivers([res, ...drivers]); setDriverForm({ name: '', email: '', phone: '', password: '', licenseNumber: '' }); }
    else alert(res.message);
  };
  const addTrip = async () => {
    if (!tripForm.source || !tripForm.destination || !tripForm.busId || !tripForm.driverId) return;
    const res = await api('/trips', 'POST', tripForm);
    setTrips([res, ...trips]); setSelectedTripId(res._id);
    setTripForm({ source: '', destination: '', departureDate: '', departureTime: '', busId: '', driverId: '' });
  };
  const savePax = async () => {
    if (!paxForm.name || !paxForm.seatNumber) return;
    if (editingPax) {
      const u = await api(`/passengers/${editingPax._id}`, 'PUT', paxForm);
      setPassengers(passengers.map((p) => (p._id === u._id ? u : p)));
      setEditingPax(null);
    } else {
      const c = await api('/passengers', 'POST', { ...paxForm, tripId: paxForm.tripId || selectedTripId || trips[0]?._id });
      setPassengers([...passengers, c]);
    }
    setPaxForm({ tripId: selectedTripId, name: '', phone: '', seatNumber: '', boardingPoint: '' });
  };
  const cancelPax = async (id) => {
    const u = await api(`/passengers/${id}/status`, 'PUT', { status: 'Cancelled' });
    setPassengers(passengers.map((p) => (p._id === u._id ? u : p)));
  };
  const exportCSV = () => {
    const rows = passengers.map((p) => [p.bookingId, p.name, p.phone, p.seatNumber, p.boardingPoint, p.status, p.boardedAt ? new Date(p.boardedAt).toLocaleString() : '-', p.markedByDriverId?.name || '-', p.isDemo ? 'DEMO' : 'LIVE'].join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([['BookingID,Passenger,Phone,Seat,Pickup,Status,Time,Driver,Type', ...rows].join('\n')], { type: 'text/csv' }));
    a.download = 'BusSync_Report.csv'; a.click();
  };

  const badge = (st) => st === 'Boarded' ? 'bg-emerald-100 text-emerald-800' : st === 'Not Boarded' ? 'bg-red-100 text-red-800' : st === 'Cancelled' ? 'bg-slate-200 text-slate-600' : 'bg-amber-100 text-amber-800';
  const nav = [
    ['dashboard', 'Dashboard', LayoutDashboard], ['live', 'Live Boarding', Radio], ['trips', 'Trips', Route],
    ['passengers', 'Passengers', UserCheck], ['buses', 'Buses', Bus], ['drivers', 'Drivers', Users],
    ['history', 'Trip History', History], ['reports', 'Reports', FileBarChart], ['settings', 'Settings', Settings]
  ];
  const filteredPax = passengers.filter((p) => (statusFilter === 'ALL' || p.status === statusFilter) && [p.name, p.bookingId, p.seatNumber].some((v) => v?.toLowerCase().includes(search.toLowerCase())));

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-blue-950 text-white flex flex-col justify-between shrink-0">
        <div>
          <div className="p-5 border-b border-blue-900 flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-xl"><Bus className="w-6 h-6" /></div>
            <div><div className="font-extrabold text-lg">BusSync</div><div className="text-xs text-blue-300 truncate max-w-[150px]">{user.name}</div></div>
          </div>
          <nav className="p-3 flex md:flex-col gap-1 overflow-x-auto">
            {nav.map(([id, label, Icon]) => (
              <button key={id} onClick={() => setTab(id)} className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap ${tab === id ? 'bg-blue-600 text-white' : 'text-blue-200 hover:bg-blue-900/60'}`}>
                <Icon className="w-4 h-4 shrink-0" /> {label}
              </button>
            ))}
          </nav>
        </div>
        <div className="p-4 border-t border-blue-900">
          <button onClick={onLogout} className="w-full flex items-center justify-center gap-2 bg-blue-900 hover:bg-blue-800 py-2.5 rounded-xl text-xs font-bold"><LogOut className="w-4 h-4" /> Sign Out</button>
        </div>
      </aside>

      <main className="flex-1 p-5 md:p-8 max-w-7xl mx-auto w-full">
        {loading ? <div className="py-20 text-center text-slate-500">Loading fleet operations...</div> : (
          <>
            {tab === 'dashboard' && (
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <div><h1 className="text-2xl font-extrabold text-slate-900">Fleet Command Dashboard</h1><p className="text-sm text-slate-500">Real-time passenger boarding overview</p></div>
                  <button onClick={() => setTab('live')} className="bg-blue-900 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2"><Radio className="w-4 h-4 text-emerald-400 animate-pulse" /> Live Monitor</button>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                  {[['Total Buses', buses.length, 'text-blue-900'], ['Active Trips', activeTrips.length, 'text-blue-600'], ['Total Passengers', passengers.length, 'text-slate-900'], ['Boarded', boardedTotal, 'text-emerald-600'], ['Pending', pendingTotal, 'text-amber-600'], ['Cancelled', cancelledTotal, 'text-red-600']].map(([l, v, c]) => (
                    <div key={l} className="bg-white p-4 rounded-2xl border"><div className="text-xs font-semibold text-slate-500">{l}</div><div className={`text-2xl font-extrabold mt-1 ${c}`}>{v}</div></div>
                  ))}
                </div>
                {liveTrip && (
                  <div className="bg-white p-6 rounded-2xl border space-y-3">
                    <div className="flex justify-between items-center">
                      <div>
                        <div className="font-extrabold text-lg text-slate-900">{liveTrip.source} → {liveTrip.destination} {liveTrip.isDemo && <span className="bg-amber-100 text-amber-800 text-[10px] px-2 py-0.5 rounded ml-2">DEMO</span>}</div>
                        <div className="text-xs text-slate-500">Bus: <b>{liveTrip.busId?.busNumber}</b> • Driver: <b>{liveTrip.driverId?.name}</b> • {liveTrip.departureDate} {liveTrip.departureTime}</div>
                      </div>
                      <div className="text-right"><div className="text-2xl font-extrabold text-blue-900">{liveProgress}%</div><div className="text-xs text-slate-500">{liveBoarded}/{livePax.length} Boarded</div></div>
                    </div>
                    <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden"><div className="bg-emerald-500 h-full transition-all" style={{ width: `${liveProgress}%` }} /></div>
                  </div>
                )}
              </div>
            )}

            {tab === 'live' && (
              <div className="space-y-6">
                <div className="flex flex-wrap justify-between items-center gap-3">
                <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">Live Boarding <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full">● LIVE</span></h1>
                  <select value={liveTrip?._id || ''} onChange={(e) => setSelectedTripId(e.target.value)} className="bg-white border rounded-xl px-4 py-2 text-sm font-bold">
                    {trips.map((t) => <option key={t._id} value={t._id}>{t.source} → {t.destination} ({t.busId?.busNumber})</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white p-4 rounded-2xl border"><div className="text-xs text-slate-500">Total Bookings</div><div className="text-2xl font-extrabold">{livePax.length}</div></div>
                  <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200"><div className="text-xs text-emerald-700 font-bold">Boarded</div><div className="text-2xl font-extrabold text-emerald-700">{liveBoarded}</div></div>
                  <div className="bg-red-50 p-4 rounded-2xl border border-red-200"><div className="text-xs text-red-700 font-bold">Not Boarded</div><div className="text-2xl font-extrabold text-red-700">{livePax.length - liveBoarded}</div></div>
                  <div className="bg-blue-950 p-4 rounded-2xl text-white"><div className="text-xs text-blue-200">Progress</div><div className="text-2xl font-extrabold">{liveProgress}%</div></div>
                </div>
                <div className="bg-white rounded-2xl border divide-y">
                  {livePax.map((p) => (
                    <div key={p._id} className="p-4 flex flex-wrap justify-between items-center gap-3 hover:bg-slate-50">
                      <div>
                        <div className="font-bold text-slate-900">{p.name} <span className="text-blue-900 font-extrabold ml-2">Seat {p.seatNumber}</span></div>
                        <div className="text-xs text-slate-500">{p.bookingId} • {p.phone} • Pickup: <b>{p.boardingPoint}</b></div>
                      </div>
                      <div className="text-right">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${badge(p.status)}`}>{p.status}</span>
                        <div className="text-[11px] text-slate-400 mt-1">{p.boardedAt ? `${new Date(p.boardedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${p.markedByDriverId?.name || 'Driver'})` : 'Pending'}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'trips' && (
              <div className="space-y-6">
                <h1 className="text-2xl font-extrabold">Manage Trips</h1>
                <div className="bg-white p-5 rounded-2xl border grid md:grid-cols-3 gap-3">
                  <input placeholder="Source" value={tripForm.source} onChange={(e) => setTripForm({ ...tripForm, source: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input placeholder="Destination" value={tripForm.destination} onChange={(e) => setTripForm({ ...tripForm, destination: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input type="date" value={tripForm.departureDate} onChange={(e) => setTripForm({ ...tripForm, departureDate: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input type="time" value={tripForm.departureTime} onChange={(e) => setTripForm({ ...tripForm, departureTime: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <select value={tripForm.busId} onChange={(e) => setTripForm({ ...tripForm, busId: e.target.value })} className="border p-2.5 rounded-xl text-sm"><option value="">Select Bus</option>{buses.map((b) => <option key={b._id} value={b._id}>{b.busNumber}</option>)}</select>
                  <select value={tripForm.driverId} onChange={(e) => setTripForm({ ...tripForm, driverId: e.target.value })} className="border p-2.5 rounded-xl text-sm"><option value="">Assign Driver</option>{drivers.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select>
                  <button onClick={addTrip} className="md:col-span-3 bg-blue-900 text-white font-bold py-2.5 rounded-xl text-sm">+ Create Trip</button>
                </div>
                <div className="space-y-3">
                  {trips.map((t) => (
                    <div key={t._id} className="bg-white p-4 rounded-2xl border flex justify-between items-center">
                      <div><div className="font-bold">{t.source} → {t.destination} <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded ml-1">{t.isDemo ? 'DEMO' : 'LIVE'}</span></div><div className="text-xs text-slate-500">{t.departureDate} {t.departureTime} • {t.busId?.busNumber} • {t.driverId?.name}</div></div>
                      <button onClick={() => { setSelectedTripId(t._id); setTab('live'); }} className="bg-blue-50 text-blue-900 px-3 py-2 rounded-xl text-xs font-bold">Monitor →</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'passengers' && (
              <div className="space-y-6">
                <h1 className="text-2xl font-extrabold">Passenger Manifest</h1>
                <div className="bg-white p-5 rounded-2xl border grid md:grid-cols-5 gap-3">
                  <select value={paxForm.tripId || selectedTripId} onChange={(e) => setPaxForm({ ...paxForm, tripId: e.target.value })} className="border p-2.5 rounded-xl text-sm"><option value="">Trip</option>{trips.map((t) => <option key={t._id} value={t._id}>{t.source} → {t.destination}</option>)}</select>
                  <input placeholder="Name" value={paxForm.name} onChange={(e) => setPaxForm({ ...paxForm, name: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input placeholder="Phone" value={paxForm.phone} onChange={(e) => setPaxForm({ ...paxForm, phone: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input placeholder="Seat (L1)" value={paxForm.seatNumber} onChange={(e) => setPaxForm({ ...paxForm, seatNumber: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input placeholder="Boarding Point" value={paxForm.boardingPoint} onChange={(e) => setPaxForm({ ...paxForm, boardingPoint: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <button onClick={savePax} className="md:col-span-5 bg-blue-900 text-white font-bold py-2.5 rounded-xl text-sm">{editingPax ? 'Update Passenger' : '+ Add Passenger'}</button>
                </div>
                <div className="flex gap-3">
                  <div className="relative flex-1"><Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" /><input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-9 pr-3 py-2 bg-white border rounded-xl text-sm" /></div>
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-white border rounded-xl px-3 text-sm font-semibold"><option value="ALL">All</option><option value="Pending">Pending</option><option value="Boarded">Boarded</option><option value="Not Boarded">Not Boarded</option><option value="Cancelled">Cancelled</option></select>
                </div>
                <div className="bg-white rounded-2xl border divide-y">
                  {filteredPax.map((p) => (
                    <div key={p._id} className="p-4 flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <div className="font-bold text-slate-900">{p.name} <span className="text-blue-900 font-extrabold ml-1">Seat {p.seatNumber}</span> <span className="font-mono text-xs text-slate-400 ml-1">({p.bookingId})</span></div>
                        <div className="text-xs text-slate-500">{p.phone} • Pickup: {p.boardingPoint}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${badge(p.status)}`}>{p.status}</span>
                        <button onClick={() => { setEditingPax(p); setPaxForm({ tripId: p.tripId?._id || p.tripId, name: p.name, phone: p.phone, seatNumber: p.seatNumber, boardingPoint: p.boardingPoint }); }} className="text-blue-700 text-xs font-bold underline">Edit</button>
                        {p.status !== 'Cancelled' && <button onClick={() => cancelPax(p._id)} className="text-red-600 text-xs font-bold underline">Cancel</button>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'buses' && (
              <div className="space-y-6">
                <h1 className="text-2xl font-extrabold">Bus Fleet</h1>
                <div className="bg-white p-5 rounded-2xl border grid md:grid-cols-4 gap-3">
                  <input placeholder="Bus Number" value={busForm.busNumber} onChange={(e) => setBusForm({ ...busForm, busNumber: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input placeholder="Bus Name" value={busForm.busName} onChange={(e) => setBusForm({ ...busForm, busName: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <select value={busForm.busType} onChange={(e) => setBusForm({ ...busForm, busType: e.target.value })} className="border p-2.5 rounded-xl text-sm"><option>AC Sleeper</option><option>Non-AC Sleeper</option><option>AC Seater</option><option>Non-AC Seater</option></select>

                  <input type="number" placeholder="Seats" value={busForm.totalSeats} onChange={(e) => setBusForm({ ...busForm, totalSeats: Number(e.target.value) })} className="border p-2.5 rounded-xl text-sm" />
                  <button onClick={addBus} className="md:col-span-4 bg-blue-900 text-white font-bold py-2.5 rounded-xl text-sm">+ Add Bus</button>
                </div>
                <div className="grid md:grid-cols-2 gap-4">
                  {buses.map((b) => (
                    <div key={b._id} className="bg-white p-4 rounded-2xl border flex justify-between">
                      <div>
                        <div className="font-bold text-blue-950">{b.busNumber}</div>
                        <div className="text-xs text-slate-500">{b.busName} • {b.busType}</div>
                      </div>
                      <span className="bg-emerald-50 text-emerald-700 text-xs font-bold px-3 py-1 rounded-full h-fit">{b.totalSeats} Seats</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'drivers' && (
              <div className="space-y-6">
                <h1 className="text-2xl font-extrabold">Drivers</h1>
                <div className="bg-white p-5 rounded-2xl border grid md:grid-cols-5 gap-3">
                  <input placeholder="Name" value={driverForm.name} onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input type="email" placeholder="Email" value={driverForm.email} onChange={(e) => setDriverForm({ ...driverForm, email: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input placeholder="Phone" value={driverForm.phone} onChange={(e) => setDriverForm({ ...driverForm, phone: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input placeholder="License No" value={driverForm.licenseNumber} onChange={(e) => setDriverForm({ ...driverForm, licenseNumber: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <input placeholder="Password" value={driverForm.password} onChange={(e) => setDriverForm({ ...driverForm, password: e.target.value })} className="border p-2.5 rounded-xl text-sm" />
                  <button onClick={addDriver} className="md:col-span-5 bg-blue-900 text-white font-bold py-2.5 rounded-xl text-sm">+ Add Driver</button>
                </div>
                <div className="grid md:grid-cols-2 gap-4">
                  {drivers.map((d) => (
                    <div key={d._id} className="bg-white p-4 rounded-2xl border">
                      <div className="font-bold">{d.name}</div>
                      <div className="text-xs text-slate-500">{d.email} • {d.phone}</div>
                      <div className="text-xs text-blue-800 font-semibold mt-1">License: {d.licenseNumber}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'history' && (
              <div className="space-y-4">
                <h1 className="text-2xl font-extrabold">Trip History</h1>
                {trips.map((t) => {
                  const tp = passengers.filter((p) => (p.tripId?._id || p.tripId) === t._id && p.status !== 'Cancelled');
                  return (
                    <div key={t._id} className="bg-white p-4 rounded-2xl border flex justify-between">
                      <div>
                        <div className="font-bold">{t.source} → {t.destination}</div>
                        <div className="text-xs text-slate-500">{t.departureDate} • {t.busId?.busNumber} • {t.driverId?.name}</div>
                      </div>
                      <div className="font-bold text-emerald-700 text-sm">{tp.filter((p) => p.status === 'Boarded').length}/{tp.length} Boarded</div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'reports' && (
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <h1 className="text-2xl font-extrabold">Driver Accountability & Reports</h1>
                  <button onClick={exportCSV} className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2"><Download className="w-4 h-4" /> Export CSV</button>
                </div>
                <div className="bg-white rounded-2xl border divide-y">
                  {drivers.map((d) => {
                    const dt = trips.filter((t) => (t.driverId?._id || t.driverId) === d._id).map((t) => t._id);
                    const dp = passengers.filter((p) => dt.includes(p.tripId?._id || p.tripId) && p.status !== 'Cancelled');
                    const db = dp.filter((p) => p.status === 'Boarded').length;
                    const pct = dp.length ? Math.round((db / dp.length) * 100) : 0;
                    return (
                      <div key={d._id} className="p-4 flex flex-wrap justify-between items-center gap-3">
                        <div>
                          <div className="font-bold text-slate-900">{d.name}</div>
                          <div className="text-xs text-slate-500">Assigned Trips: {dt.length} • Total Pax: {dp.length}</div>
                        </div>
                        <div className="flex items-center gap-4 text-sm">
                          <span className="text-emerald-700 font-bold">Boarded: {db}</span>
                          <span className="text-amber-700 font-bold">Pending: {dp.length - db}</span>
                          <span className="bg-blue-50 text-blue-950 font-extrabold px-3 py-1 rounded-xl">{pct}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'settings' && (
              <div className="bg-white p-6 rounded-2xl border max-w-xl space-y-3">
                <h1 className="text-2xl font-extrabold">Subscription & Settings</h1>
                <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
                  <div className="text-xs font-bold text-blue-800">ACTIVE PLAN</div>
                  <div className="text-lg font-extrabold text-blue-950">₹2,000 / bus / month</div>
                  <div className="text-sm text-slate-600 mt-1">Fleet: {buses.length} buses (₹{(buses.length * 2000).toLocaleString('en-IN')}/mo)</div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
