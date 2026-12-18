import React, { useState, useEffect } from 'react';
import { Bus, History, LogOut, ArrowLeft } from 'lucide-react';



export default function DriverPortal({ user, socket, api, onLogout }) {
    const [searchQuery, setSearchQuery] = useState('');
  const [tab, setTab] = useState('buses');
  const [trips, setTrips] = useState([]);
  const [passengers, setPassengers] = useState([]);
  const [selectedTripId, setSelectedTripId] = useState(null);
  const [loading, setLoading] = useState(true);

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

    const onTrip = (updatedTrip) => {
      setTrips((prev) =>
        prev.map((x) => (x._id === updatedTrip._id ? updatedTrip : x))
      );
    };

    socket?.on('passenger_updated', onPax);
    socket?.on('passenger_deleted', ({ _id }) => {
        setPassengers((prev) => prev.filter((p) => p._id !== _id));
      });
      
      socket?.on('trip_deleted', ({ _id }) => {
        setTrips((prev) => prev.filter((t) => t._id !== _id));
        setSelectedTrip((curr) => (curr?._id === _id ? null : curr));
      });
      
      socket?.on('trip_updated', onTrip);
      

      const selectedTripPassengers = selectedTrip
      ? passengers.filter((p) => (p.tripId?._id || p.tripId) === selectedTrip._id)
      : [];
    
    const filteredPassengers = selectedTripPassengers.filter((p) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        p.seatNumber?.toLowerCase().includes(q) ||
        p.name?.toLowerCase().includes(q) ||
        p.phone?.toLowerCase().includes(q) ||
        p.boardingPoint?.toLowerCase().includes(q)
      );
    });
    
      
      



    return () => {
      socket?.off('passenger_updated', onPax);
      socket?.off('trip_updated', onTrip);
    };
  }, [socket, api, user?.ownerId]);

  useEffect(() => {
    if (selectedTripId) {
      socket?.emit('join_trip_room', selectedTripId);
    }
  }, [selectedTripId, socket]);

  const handleStatusChange = async (passengerId, newStatus) => {
    const updated = await api(`/passengers/${passengerId}/status`, 'PUT', {
      status: newStatus
    });
    if (updated && updated._id) {
      setPassengers((prev) =>
        prev.map((p) => (p._id === updated._id ? updated : p))
      );
    }
  };

  const activeTrips = trips.filter((t) => t.status !== 'Completed');
  const historyTrips = trips.filter((t) => t.status === 'Completed');
  const selectedTrip = trips.find((t) => t._id === selectedTripId);
  const filteredPassengers = selectedTripPassengers.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.seatNumber?.toLowerCase().includes(q) ||
      p.name?.toLowerCase().includes(q) ||
      p.phone?.toLowerCase().includes(q) ||
      p.boardingPoint?.toLowerCase().includes(q)
    );
  });
  

  const isArrived = (st) => st === 'Arrived' || st === 'Boarded';

  const badge = (st) => {
    if (st === 'Arrived' || st === 'Boarded') return 'bg-emerald-100 text-emerald-800';
    if (st === 'Not Arrived' || st === 'Not Boarded') return 'bg-red-100 text-red-800';
    if (st === 'Cancelled') return 'bg-slate-200 text-slate-600';
    return 'bg-amber-100 text-amber-800';
  };


  const navItems = [
    { id: 'buses', label: 'Buses', icon: Bus },
    { id: 'history', label: 'Trip History', icon: History }
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-emerald-950 text-white flex flex-col justify-between shrink-0">
        <div>
          <div className="p-5 border-b border-emerald-900 flex items-center gap-3">
            <div className="bg-emerald-600 p-2 rounded-lg">
              <Bus className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">BusSync Driver</h1>
              <p className="text-xs text-emerald-300 font-semibold">
                {user?.name} {user?.ownerCode ? `• ID: ${user.ownerCode}` : ''}
              </p>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => {
                  setTab(id);
                  if (id !== 'buses') setSelectedTripId(null);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition ${
                  tab === id
                    ? 'bg-emerald-600 text-white'
                    : 'text-emerald-200 hover:bg-emerald-900/60 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-4 border-t border-emerald-900">
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-emerald-200 hover:text-white hover:bg-emerald-900/60 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-8 max-w-6xl mx-auto w-full">
        {loading ? (
          <div className="text-slate-500 text-sm">Loading assigned buses...</div>
        ) : (
          <>
            {tab === 'buses' && !selectedTrip && (
              <div>
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-slate-900">Buses &amp; Active Routes</h2>
                  <p className="text-sm text-slate-500">
                    Click any route card to verify passenger arrivals
                  </p>
                </div>

                {activeTrips.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500 text-sm">
                    No active trips found for Owner ID {user?.ownerCode}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activeTrips.map((trip) => {
                      const tripPax = passengers.filter(
                        (p) => (p.tripId?._id || p.tripId) === trip._id
                      );
                      const arrivedCount = tripPax.filter((p) => isArrived(p.status)).length;

                      return (
                        <div
                          key={trip._id}
                          onClick={() => setSelectedTripId(trip._id)}
                          className="bg-white border border-slate-200 hover:border-emerald-500 rounded-xl p-5 shadow-sm cursor-pointer transition"
                        >
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
                              {trip.status || 'BOARDING'}
                            </span>
                            <span className="text-xs text-slate-400">
                              {trip.departureDate} {trip.departureTime ? `• ${trip.departureTime}` : ''}
                            </span>
                          </div>

                          <h3 className="text-lg font-bold text-slate-900">
                            {trip.source} - {trip.destination}
                          </h3>

                          {(trip.busNumber || trip.busDetails) && (
                            <p className="text-xs font-semibold text-emerald-800 mt-1">
                              {trip.busNumber} {trip.busNumber && trip.busDetails ? '•' : ''} {trip.busDetails}
                            </p>
                          )}
                          {trip.driverName && (
                            <p className="text-xs text-slate-500 mt-0.5">Driver: {trip.driverName}</p>
                          )}

                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                            <span className="text-slate-600 font-medium">
                              Passengers: {tripPax.length}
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
                <button
                  onClick={() => setSelectedTripId(null)}
                  className="flex items-center gap-2 text-sm text-slate-600 hover:text-emerald-700 font-medium mb-4"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to All Buses
                </button>

                <div className="bg-white border border-slate-200 rounded-xl p-5 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">
                      {selectedTrip.source} - {selectedTrip.destination}
                    </h2>
                    <p className="text-sm text-slate-500 mt-0.5">
                      {selectedTrip.departureDate}
                      {selectedTrip.departureTime ? ` at ${selectedTrip.departureTime}` : ''}
                      {selectedTrip.busNumber ? ` • Bus: ${selectedTrip.busNumber}` : ''}
                      {selectedTrip.busDetails ? ` • ${selectedTrip.busDetails}` : ''}
                      {selectedTrip.driverName ? ` • Driver: ${selectedTrip.driverName}` : ''}
                    </p>
                  </div>
                  <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-bold">
                    Arrived: {selectedTripPassengers.filter((p) => isArrived(p.status)).length} /{' '}
                    {selectedTripPassengers.length}
                  </span>
                </div>

                <div className="relative mb-4">
                  <input
                    type="text"
                    placeholder="Search Seat (L12), Name, or Boarding Point..."
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full px-4 py-3 pr-16 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={(e) => {
                        setSearchQuery('');
                        e.target.previousSibling.value = '';
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                        <th className="py-3 px-4">Seat</th>
                        <th className="py-3 px-4">Passenger</th>
                        <th className="py-3 px-4">Phone</th>
                        <th className="py-3 px-4">Boarding Point</th>
                        <th className="py-3 px-4">Arrival Status</th>
                        <th className="py-3 px-4">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredPassengers.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="py-8 text-center text-slate-500">
                            {searchQuery
                              ? `No passengers matching "${searchQuery}"`
                              : 'No passengers assigned to this trip yet.'}
                          </td>
                        </tr>
                      ) : (
                        filteredPassengers.map((p) => (
                          <tr key={p._id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-bold text-slate-800">{p.seatNumber}</td>
                            <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                            <td className="py-3 px-4 text-slate-600">{p.phone || '-'}</td>
                            <td className="py-3 px-4 text-slate-600">{p.boardingPoint || '-'}</td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2 flex-wrap">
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
                                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition ${
                                    p.status === 'Arrived'
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50'
                                  }`}
                                >
                                  Arrive
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(p._id, 'Not Arrived')}
                                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition ${
                                    p.status === 'Not Arrived'
                                      ? 'bg-red-600 text-white border-red-600'
                                      : 'bg-white text-red-700 border-red-300 hover:bg-red-50'
                                  }`}
                                >
                                  Not Arrived
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-500">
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
                <h2 className="text-2xl font-bold text-slate-900 mb-1">Trip History</h2>
                <p className="text-sm text-slate-500 mb-6">Completed bus trips</p>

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
                      const arrivedCount = tripPax.filter(
                        (p) => p.status === 'Arrived' || p.status === 'Boarded'
                      ).length;
                      const notArrivedCount = tripPax.filter(
                        (p) => p.status !== 'Arrived' && p.status !== 'Boarded'
                      ).length;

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

                          <div className="flex items-center gap-2.5 flex-wrap">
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
          </>
        )}
      </main>
    </div>
  );
}
