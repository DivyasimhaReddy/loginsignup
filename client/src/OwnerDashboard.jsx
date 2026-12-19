import React, { useState, useEffect } from 'react';
import {
  Bus,
  Route,
  History,
  LogOut,
  Plus,
  ArrowLeft,
  UserPlus,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import readXlsxFile from 'read-excel-file/browser';

export default function OwnerDashboard({ user, socket, api, onLogout }) {
  const [editingPassengerId, setEditingPassengerId] = useState(null);
  const [statusSearchQuery, setStatusSearchQuery] = useState('');
  const [tab, setTab] = useState('buses');
  const [trips, setTrips] = useState([]);
  const [passengers, setPassengers] = useState([]);
  const [selectedTripId, setSelectedTripId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showBulk, setShowBulk] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);

  useEffect(() => {
    Promise.all([api('/trips'), api('/passengers')])
      .then(([t, p]) => {
        setTrips(Array.isArray(t) ? t : []);
        setPassengers(Array.isArray(p) ? p : []);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error loading data:', err);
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

  const handleCreateTrip = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      source: (fd.get('source') || '').toString().trim(),
      destination: (fd.get('destination') || '').toString().trim(),
      departureDate: (fd.get('departureDate') || '').toString(),
      departureTime: (fd.get('departureTime') || '').toString(),
      busNumber: (fd.get('busNumber') || '').toString().replace(/[^a-zA-Z0-9]/g, '').toUpperCase(),
      busDetails: (fd.get('busDetails') || '').toString().trim(),
      driverName: (fd.get('driverName') || '').toString().trim(),
      status: 'Boarding'
    };

    if (!payload.source || !payload.destination || !payload.departureDate || !payload.busNumber) return;

    const res = await api('/trips', 'POST', payload);
    if (res && res._id) {
      setTrips([res, ...trips]);
      e.target.reset();
      setSelectedTripId(res._id);
      setTab('buses');
    } else {
      alert(res?.message || 'Could not create trip. Check backend fields.');
    }
  };

  const handleAddPassenger = async (e) => {
    e.preventDefault();
    if (!selectedTripId) return;
    const fd = new FormData(e.target);
    const payload = {
      name: (fd.get('name') || '').toString().trim(),
      seatNumber: (fd.get('seatNumber') || '').toString().trim().toUpperCase(),
      phone: (fd.get('phone') || '').toString().trim(),
      boardingPoint: (fd.get('boardingPoint') || '').toString().trim(),
      tripId: selectedTripId
    };

    if (!payload.name || !payload.seatNumber) return;

    const created = await api('/passengers', 'POST', payload);
    if (created && created._id) {
      setPassengers((prev) =>
        prev.some((x) => x._id === created._id) ? prev : [...prev, created]
      );
      e.target.reset();
    }
  };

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

  const handleSavePassengerEdit = async (e, passengerId) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const payload = {
      name: (formData.get('name') || '').toString().trim(),
      seatNumber: (formData.get('seatNumber') || '').toString().trim().toUpperCase(),
      phone: (formData.get('phone') || '').toString().trim(),
      boardingPoint: (formData.get('boardingPoint') || '').toString().trim()
    };

    try {
      const updated = await api(`/passengers/${passengerId}`, 'PUT', payload);
      if (updated && updated._id) {
        setPassengers((prev) =>
          prev.map((p) => (p._id === passengerId ? updated : p))
        );
        setEditingPassengerId(null);
      } else {
        alert(updated?.message || 'Could not save changes.');
      }
    } catch (err) {
      console.error(err);
      alert('Could not save changes.');
    }
  };

  const handleDeletePassenger = async (passengerId) => {
    if (!window.confirm('Remove this passenger?')) return;
    await api(`/passengers/${passengerId}`, 'DELETE');
    setPassengers((prev) => prev.filter((p) => p._id !== passengerId));
  };

  const handleDeleteTrip = async (tripId) => {
    if (!window.confirm('Delete this trip and all its passengers?')) return;
    await api(`/trips/${tripId}`, 'DELETE');
    setTrips((prev) => prev.filter((t) => t._id !== tripId));
    setSelectedTripId((curr) => (curr === tripId ? null : curr));
  };

  const parsePassengerRows = (rows) => {
    if (!Array.isArray(rows) || rows.length === 0) return [];

    const nonEmptyRows = rows
      .map((r) => (Array.isArray(r) ? r : Object.values(r || {})).map((c) => String(c ?? '').trim()))
      .filter((r) => r.some((cell) => cell !== ''));

    if (nonEmptyRows.length === 0) return [];

    const headerKeywords = {
      name: /^(passenger\s*)?(full\s*)?name$|^pax(\s*name)?$|^traveller|^customer|^guest/i,
      seat: /^seat(\s*(no|num|number))?$|^berth(\s*no)?$|^coach|^slot/i,
      phone: /^(phone|mobile|contact|cell|tel|whatsapp)(\s*(no|num|number))?$/i,
      board: /^(boarding|pickup|pick\s*up|stop|point|location|from|source|stage)(\s*(point|stop|location))?$/i
    };

    let headerRowIndex = -1;
    let nameIdx = -1;
    let seatIdx = -1;
    let phoneIdx = -1;
    let boardIdx = -1;

    for (let i = 0; i < Math.min(nonEmptyRows.length, 10); i++) {
      const candidate = nonEmptyRows[i];
      let n = -1, s = -1, p = -1, b = -1;
      candidate.forEach((cell, idx) => {
        const clean = cell.replace(/[_.:#-]/g, ' ').trim();
        if (n === -1 && headerKeywords.name.test(clean)) n = idx;
        else if (s === -1 && headerKeywords.seat.test(clean)) s = idx;
        else if (p === -1 && headerKeywords.phone.test(clean)) p = idx;
        else if (b === -1 && headerKeywords.board.test(clean)) b = idx;
      });
      const matchedCount = [n, s, p, b].filter((x) => x !== -1).length;
      if (matchedCount >= 2) {
        headerRowIndex = i;
        nameIdx = n;
        seatIdx = s;
        phoneIdx = p;
        boardIdx = b;
        break;
      }
    }

    const dataRows = headerRowIndex !== -1 ? nonEmptyRows.slice(headerRowIndex + 1) : nonEmptyRows;

    const isPhone = (val) => {
      const digits = val.replace(/[^\d]/g, '');
      return digits.length >= 8 && digits.length <= 13 && !/^(19|20)\d{2}$/.test(digits);
    };
    const isSeat = (val) =>
      /^[A-Za-z]{0,5}[-/\s]?\d{1,3}[A-Za-z]{0,2}$/.test(val) && val.length <= 8;
    const isSerialNo = (val, index) => /^\d{1,3}$/.test(val) && Number(val) === index + 1;

    return dataRows
      .map((rawCols, rowIndex) => {
        const cleanCols = rawCols.filter(Boolean);
        if (cleanCols.length === 0) return null;

        let name = nameIdx !== -1 ? rawCols[nameIdx] || '' : '';
        let seatNumber = seatIdx !== -1 ? (rawCols[seatIdx] || '').toUpperCase() : '';
        let phone = phoneIdx !== -1 ? rawCols[phoneIdx] || '' : '';
        let boardingPoint = boardIdx !== -1 ? rawCols[boardIdx] || '' : '';

        const usedIndices = new Set([nameIdx, seatIdx, phoneIdx, boardIdx].filter((i) => i !== -1));
        const textFields = [];

        rawCols.forEach((cell, colIndex) => {
          if (!cell || usedIndices.has(colIndex)) return;
          if (colIndex === 0 && isSerialNo(cell, rowIndex) && cleanCols.length > 2) return;

          if (!phone && isPhone(cell)) {
            phone = cell;
          } else if (!seatNumber && isSeat(cell)) {
            seatNumber = cell.toUpperCase();
          } else {
            textFields.push(cell);
          }
        });

        if (!name && textFields.length > 0) name = textFields.shift();
        if (!boardingPoint && textFields.length > 0) boardingPoint = textFields.join(', ');

        if (!name && !seatNumber) return null;

        return {
          name: name || `Passenger ${rowIndex + 1}`,
          seatNumber: seatNumber || `S${rowIndex + 1}`,
          phone: phone || 'N/A',
          boardingPoint: boardingPoint || 'Main Stop'
        };
      })
      .filter(Boolean);
  };

  const submitParsedPassengers = async (parsed, formElement = null) => {
    if (!selectedTripId || parsed.length === 0) {
      alert('Could not detect valid passengers. Ensure Seat Number and Name are present.');
      return;
    }

    setBulkLoading(true);
    const createdList = await api('/passengers/bulk', 'POST', {
      tripId: selectedTripId,
      passengers: parsed
    });
    setBulkLoading(false);

    if (Array.isArray(createdList)) {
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
          { id: 'trips', label: 'Trips', icon: Route },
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
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">{title} — Select a Bus</h2>
                    <p className="text-sm text-slate-500">{subtitle}</p>
                  </div>
                  <button
                    onClick={() => setTab('trips')}
                    className="bg-blue-900 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    New Trip
                  </button>
                </div>
      
                {activeTrips.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                    <p className="text-slate-500 text-sm mb-4">No active trips yet.</p>
                    <button
                      onClick={() => setTab('trips')}
                      className="bg-blue-900 text-white text-sm font-medium px-4 py-2 rounded-lg"
                    >
                      Create Your First Trip
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
                            setStatusSearchQuery('');
                          }}
                          className="bg-white border border-slate-200 hover:border-blue-500 rounded-xl p-5 shadow-sm cursor-pointer transition"
                        >
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
                              {trip.status || 'Active'}
                            </span>
                            <span className="text-xs text-slate-400">
                              {trip.departureDate} {trip.departureTime ? `• ${trip.departureTime}` : ''}
                            </span>
                          </div>
      
                          <h3 className="text-lg font-bold text-slate-900">
                            {trip.source} - {trip.destination}
                          </h3>
      
                          {(trip.busNumber || trip.busDetails) && (
                            <p className="text-xs font-semibold text-blue-900 mt-1">
                              {trip.busNumber} {trip.busNumber && trip.busDetails ? '•' : ''} {trip.busDetails}
                            </p>
                          )}
                          {trip.driverName && (
                            <p className="text-xs text-slate-500 mt-0.5">Driver: {trip.driverName}</p>
                          )}
      
                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                            <span className="text-amber-700 font-semibold">
                              Pending: {pendingCount}
                            </span>
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-semibold ${
                                  mode === 'arrived' ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {title}: {statusCount} / {tripPax.length}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteTrip(trip._id);
                                }}
                                className="px-2.5 py-1 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                              >
                                Delete Trip
                              </button>
                            </div>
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
          const q = statusSearchQuery.trim().toLowerCase();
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
                  setStatusSearchQuery('');
                }}
                className="flex items-center gap-2 text-sm text-slate-600 hover:text-blue-700 font-medium mb-4"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to All Buses
              </button>
      
              <div className="bg-white border border-slate-200 rounded-xl p-5 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">
                    {selectedTrip.source} - {selectedTrip.destination} ({title})
                  </h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    {selectedTrip.departureDate}
                    {selectedTrip.departureTime ? ` at ${selectedTrip.departureTime}` : ''}
                    {selectedTrip.busNumber ? ` • Bus: ${selectedTrip.busNumber}` : ''}
                    {selectedTrip.busDetails ? ` • ${selectedTrip.busDetails}` : ''}
                    {selectedTrip.driverName ? ` • Driver: ${selectedTrip.driverName}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-bold">
                    Pending: {pendingTripPassengers.length}
                  </span>
                  <span
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      mode === 'arrived'
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-red-50 text-red-800'
                    }`}
                  >
                    {title}: {tripStatusList.length} / {selectedTripPassengers.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteTrip(selectedTrip._id)}
                    className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                  >
                    Delete Trip
                  </button>
                </div>
              </div>
      
              <div className="relative mb-4">
                <input
                  type="text"
                  value={statusSearchQuery}
                  placeholder={`Search ${title} Seat, Passenger Name, or Boarding Point...`}
                  onChange={(e) => setStatusSearchQuery(e.target.value)}
                  className="w-full px-4 py-3 pr-16 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {statusSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setStatusSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>
      
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                  const renderStatusTab = (title, subtitle, mode) => {
    const statusPredicate = mode === 'arrived' ? isArrived : isNotArrived;

    if (!selectedTrip) {
      return (
        <div>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{title} — Select a Bus</h2>
              <p className="text-sm text-slate-500">{subtitle}</p>
            </div>
            <button
              onClick={() => setTab('trips')}
              className="bg-blue-900 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              New Trip
            </button>
          </div>

          {activeTrips.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-slate-500 text-sm mb-4">No active trips yet.</p>
              <button
                onClick={() => setTab('trips')}
                className="bg-blue-900 text-white text-sm font-medium px-4 py-2 rounded-lg"
              >
                Create Your First Trip
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
                      setStatusSearchQuery('');
                    }}
                    className="bg-white border border-slate-200 hover:border-blue-500 rounded-xl p-5 shadow-sm cursor-pointer transition"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
                        {trip.status || 'Active'}
                      </span>
                      <span className="text-xs text-slate-400">
                        {trip.departureDate} {trip.departureTime ? `• ${trip.departureTime}` : ''}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900">
                      {trip.source} - {trip.destination}
                    </h3>

                    {(trip.busNumber || trip.busDetails) && (
                      <p className="text-xs font-semibold text-blue-900 mt-1">
                        {trip.busNumber} {trip.busNumber && trip.busDetails ? '•' : ''} {trip.busDetails}
                      </p>
                    )}
                    {trip.driverName && (
                      <p className="text-xs text-slate-500 mt-0.5">Driver: {trip.driverName}</p>
                    )}

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-amber-700 font-semibold">
                        Pending: {pendingCount}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold ${
                            mode === 'arrived' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {title}: {statusCount} / {tripPax.length}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTrip(trip._id);
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                        >
                          Delete Trip
                        </button>
                      </div>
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
    const q = statusSearchQuery.trim().toLowerCase();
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
            setStatusSearchQuery('');
          }}
          className="flex items-center gap-2 text-sm text-slate-600 hover:text-blue-700 font-medium mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All Buses
        </button>

        <div className="bg-white border border-slate-200 rounded-xl p-5 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              {selectedTrip.source} - {selectedTrip.destination} ({title})
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {selectedTrip.departureDate}
              {selectedTrip.departureTime ? ` at ${selectedTrip.departureTime}` : ''}
              {selectedTrip.busNumber ? ` • Bus: ${selectedTrip.busNumber}` : ''}
              {selectedTrip.busDetails ? ` • ${selectedTrip.busDetails}` : ''}
              {selectedTrip.driverName ? ` • Driver: ${selectedTrip.driverName}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-bold">
              Pending: {pendingTripPassengers.length}
            </span>
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                mode === 'arrived'
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-red-50 text-red-800'
              }`}
            >
              {title}: {tripStatusList.length} / {selectedTripPassengers.length}
            </span>
            <button
              type="button"
              onClick={() => handleDeleteTrip(selectedTrip._id)}
              className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
            >
              Delete Trip
            </button>
          </div>
        </div>

        <div className="relative mb-4">
          <input
            type="text"
            value={statusSearchQuery}
            placeholder={`Search ${title} Seat, Passenger Name, or Boarding Point...`}
            onChange={(e) => setStatusSearchQuery(e.target.value)}
            className="w-full px-4 py-3 pr-16 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {statusSearchQuery && (
            <button
              type="button"
              onClick={() => setStatusSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Clear
            </button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-12 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase py-3 px-4">
              <div className="col-span-1">Seat</div>
              <div className="col-span-2">Passenger</div>
              <div className="col-span-2">Phone</div>
              <div className="col-span-2">Boarding Point</div>
              <div className="col-span-4">Status &amp; Switch</div>
              <div className="col-span-1">Time</div>
            </div>
            <div className="divide-y divide-slate-100 text-sm">
              {displayed.length === 0 ? (
                <div className="py-8 text-center text-slate-500">
                  {statusSearchQuery
                    ? `No passengers matching "${statusSearchQuery}"`
                    : `No passengers marked as ${title} for this bus yet.`}
                </div>
              ) : (
                displayed.map((p) => (
                  <div key={p._id} className="grid grid-cols-12 items-center py-3 px-4 hover:bg-slate-50">
                    <div className="col-span-1 font-bold text-slate-800">{p.seatNumber}</div>
                    <div className="col-span-2 font-medium text-slate-900">{p.name}</div>
                    <div className="col-span-2 text-slate-600">{p.phone || '-'}</div>
                    <div className="col-span-2 text-slate-600">{p.boardingPoint || '-'}</div>
                    <div className="col-span-4 flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${badge(
                          p.status
                        )}`}
                      >
                        {p.status}
                      </span>
                      {mode !== 'arrived' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(p._id, 'Arrived')}
                          className="px-2.5 py-1 rounded-md text-xs font-semibold border bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50 transition"
                        >
                          Mark Arrived
                        </button>
                      )}
                      {mode !== 'not-arrived' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(p._id, 'Not Arrived')}
                          className="px-2.5 py-1 rounded-md text-xs font-semibold border bg-white text-red-700 border-red-300 hover:bg-red-50 transition"
                        >
                          Mark Not Arrived
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleStatusChange(p._id, 'Pending')}
                        className="px-2.5 py-1 rounded-md text-xs font-semibold border bg-white text-amber-700 border-amber-300 hover:bg-amber-50 transition"
                      >
                        Move to Pending
                      </button>
                    </div>
                    <div className="col-span-1 text-xs text-slate-500">
                      {p.boardedAt ? new Date(p.boardedAt).toLocaleTimeString() : '-'}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-blue-950 text-white flex flex-col shrink-0">
        <div className="p-5 border-b border-blue-900 flex items-center gap-3">
          <div className="bg-blue-600 p-2 rounded-lg">
            <Bus className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight">BusSync</h1>
            <p className="text-xs text-blue-300 font-semibold">
              {user?.name} {user?.ownerCode ? `• ID: ${user.ownerCode}` : ''}
            </p>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {navItems.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              onClick={() => {
                setTab(id);
                setStatusSearchQuery('');
                setSelectedTripId(null);
              }}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-lg text-sm font-medium transition ${
                tab === id
                  ? 'bg-blue-600 text-white'
                  : 'text-blue-200 hover:bg-blue-900/60 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4" />
                {label}
              </span>
              {typeof count === 'number' && (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                    tab === id
                      ? 'bg-white/20 text-white'
                      : id === 'arrived'
                      ? 'bg-emerald-900/80 text-emerald-200'
                      : 'bg-red-950/80 text-red-200'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          ))}

          <div className="pt-2 mt-2 border-t border-blue-900">
            <button
              onClick={onLogout}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-blue-200 hover:text-white hover:bg-blue-900/60 transition"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </nav>
      </aside>

      <main className="flex-1 p-6 md:p-8 max-w-6xl mx-auto w-full">
        {loading ? (
          <div className="text-slate-500 text-sm">Loading trips...</div>
        ) : (
          <>
            {tab === 'trips' && (
              <div className="max-w-2xl">
                <h2 className="text-2xl font-bold text-slate-900 mb-1">Create New Trip</h2>
                <p className="text-sm text-slate-500 mb-6">
                  Enter route and bus details. Created trips will appear under Buses.
                </p>

                <form
                  onSubmit={handleCreateTrip}
                  className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Source *
                      </label>
                      <input
                        type="text"
                        name="source"
                        required
                        autoComplete="off"
                        placeholder="e.g., Kadapa"
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Destination *
                      </label>
                      <input
                        type="text"
                        name="destination"
                        required
                        autoComplete="off"
                        placeholder="e.g., Hyderabad"
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Departure Date *
                      </label>
                      <input
                        type="date"
                        name="departureDate"
                        required
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Departure Time
                      </label>
                      <input
                        type="time"
                        name="departureTime"
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Bus Number *
                      </label>
                      <input
                        type="text"
                        name="busNumber"
                        required
                        autoComplete="off"
                        placeholder="e.g., AP04AP2690"
                        onInput={(e) => {
                          e.target.value = e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
                        }}
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm uppercase font-semibold tracking-wider focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Coach Details (Optional)
                      </label>
                      <input
                        type="text"
                        name="busDetails"
                        autoComplete="off"
                        placeholder="e.g., AC Sleeper"
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Driver Name (Optional)
                      </label>
                      <input
                        type="text"
                        name="driverName"
                        autoComplete="off"
                        placeholder="e.g., Ramesh"
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-blue-900 hover:bg-blue-800 text-white font-semibold py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition"
                  >
                    <Plus className="w-4 h-4" />
                    Create Trip
                  </button>
                </form>
              </div>
            )}

            {tab === 'buses' && !selectedTrip && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">Buses &amp; Active Routes</h2>
                    <p className="text-sm text-slate-500">
                      Click any route card to view and manage pending passengers
                    </p>
                  </div>
                  <button
                    onClick={() => setTab('trips')}
                    className="bg-blue-900 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    New Trip
                  </button>
                </div>

                {activeTrips.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                    <p className="text-slate-500 text-sm mb-4">No active trips yet.</p>
                    <button
                      onClick={() => setTab('trips')}
                      className="bg-blue-900 text-white text-sm font-medium px-4 py-2 rounded-lg"
                    >
                      Create Your First Trip
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activeTrips.map((trip) => {
                      const tripPax = passengers.filter(
                        (p) => (p.tripId?._id || p.tripId) === trip._id
                      );
                      const arrivedCount = tripPax.filter((p) => isArrived(p.status)).length;
                      const pendingCount = tripPax.filter((p) => isPending(p.status)).length;

                      return (
                        <div
                          key={trip._id}
                          onClick={() => setSelectedTripId(trip._id)}
                          className="bg-white border border-slate-200 hover:border-blue-500 rounded-xl p-5 shadow-sm cursor-pointer transition"
                        >
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
                              {trip.status || 'Active'}
                            </span>
                            <span className="text-xs text-slate-400">
                              {trip.departureDate} {trip.departureTime ? `• ${trip.departureTime}` : ''}
                            </span>
                          </div>

                          <h3 className="text-lg font-bold text-slate-900">
                            {trip.source} - {trip.destination}
                          </h3>

                          {(trip.busNumber || trip.busDetails) && (
                            <p className="text-xs font-semibold text-blue-900 mt-1">
                              {trip.busNumber} {trip.busNumber && trip.busDetails ? '•' : ''} {trip.busDetails}
                            </p>
                          )}
                          {trip.driverName && (
                            <p className="text-xs text-slate-500 mt-0.5">Driver: {trip.driverName}</p>
                          )}

                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                            <span className="text-amber-700 font-semibold">
                              Pending: {pendingCount}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-emerald-700 font-semibold">
                                Arrived: {arrivedCount} / {tripPax.length}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteTrip(trip._id);
                                }}
                                className="px-2.5 py-1 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                              >
                                Delete Trip
                              </button>
                            </div>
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
                  className="flex items-center gap-2 text-sm text-slate-600 hover:text-blue-700 font-medium mb-4"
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
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-bold">
                      Pending: {pendingTripPassengers.length}
                    </span>
                    <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-bold">
                      Arrived: {selectedTripPassengers.filter((p) => isArrived(p.status)).length} /{' '}
                      {selectedTripPassengers.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteTrip(selectedTrip._id)}
                      className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                    >
                      Delete Trip
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={handleAddPassenger}
                  className="bg-white border border-slate-200 rounded-xl p-4 mb-3 grid grid-cols-1 md:grid-cols-5 gap-3"
                >
                  <input
                    type="text"
                    name="name"
                    required
                    autoComplete="off"
                    placeholder="Passenger Name *"
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                  <input
                    type="text"
                    name="seatNumber"
                    required
                    autoComplete="off"
                    placeholder="Seat No (e.g., L1) *"
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase"
                  />
                  <input
                    type="text"
                    name="phone"
                    autoComplete="off"
                    placeholder="Phone Number"
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                  <input
                    type="text"
                    name="boardingPoint"
                    autoComplete="off"
                    placeholder="Boarding Point"
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                  <button
                    type="submit"
                    className="bg-blue-900 hover:bg-blue-800 text-white font-semibold rounded-lg text-sm px-4 py-2 flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add Passenger
                  </button>
                </form>

                <div className="mb-6">
                  <button
                    type="button"
                    onClick={() => setShowBulk(!showBulk)}
                    className="text-xs font-bold text-blue-900 hover:underline mb-2 inline-block"
                  >
                    {showBulk ? '− Hide Bulk Paste / Excel Import' : '+ Bulk Paste Passengers (Excel / CSV)'}
                  </button>

                  {showBulk && (
                    <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-4 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-blue-200">
                        <div>
                          <p className="text-xs font-bold text-slate-800">
                            Option 1: Upload RedBus / Excel / CSV Manifest File
                          </p>
                          <p className="text-xs text-slate-600">
                            Auto-detects Seat, Passenger Name, Phone, and Boarding Point columns
                          </p>
                        </div>
                        <label className="cursor-pointer bg-white hover:bg-blue-100 text-blue-900 border border-blue-300 font-semibold px-4 py-2 rounded-lg text-xs inline-flex items-center justify-center transition">
                        {bulkLoading ? 'Uploading...' : 'Choose Excel / CSV File'}
                          <input
                            type="file"
                            accept=".xlsx,.xls,.csv"
                            onChange={handleFileUpload}
                            disabled={bulkLoading}
                            className="hidden"
                          />
                        </label>
                      </div>

                      <form onSubmit={handleBulkImport} className="space-y-3">
                        <div className="text-xs text-slate-600">
                          <span className="font-bold text-slate-800">Option 2: Paste Rows Directly</span> (any column order, with or without headers):{' '}
                          <span className="font-mono font-semibold text-slate-800">
                            Name, Seat No, Phone, Boarding Point
                          </span>
                        </div>
                        <textarea
                          name="bulkText"
                          rows="5"
                          required
                          placeholder={`Rahul Sharma, L1, 9849123401, Miyapur\nL2, Priya Nair, 9849123402, KPHB`}
                          className="w-full p-3 border border-slate-300 rounded-lg text-sm font-mono bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowBulk(false)}
                            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={bulkLoading}
                            className="bg-blue-900 hover:bg-blue-800 text-white font-semibold rounded-lg text-xs px-5 py-2"
                          >
                            {bulkLoading ? 'Importing...' : 'Import All Passengers'}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="grid grid-cols-12 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase py-3 px-4">
                    <div className="col-span-1">Seat</div>
                    <div className="col-span-2">Passenger</div>
                    <div className="col-span-2">Phone</div>
                    <div className="col-span-2">Boarding Point</div>
                    <div className="col-span-3">Live Status</div>
                    <div className="col-span-1">Time</div>
                    <div className="col-span-1">Actions</div>
                  </div>
                  <div className="divide-y divide-slate-100 text-sm">
                    {pendingTripPassengers.length === 0 ? (
                      <div className="py-8 text-center text-slate-500">
                        {selectedTripPassengers.length > 0
                          ? 'All passengers for this trip have been checked off (see Arrived / Not Arrived tabs).'
                          : 'No passengers added yet. Add passengers above.'}
                      </div>
                    ) : (
                      pendingTripPassengers.map((p) =>
                        editingPassengerId === p._id ? (
                          <div key={p._id} className="bg-blue-50/60 p-3">
                            <form
                              onSubmit={(e) => handleSavePassengerEdit(e, p._id)}
                              className="flex flex-wrap gap-2 items-center"
                            >
                              <input
                                name="seatNumber"
                                defaultValue={p.seatNumber}
                                placeholder="Seat"
                                required
                                className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs uppercase bg-white"
                              />
                              <input
                                name="name"
                                defaultValue={p.name}
                                placeholder="Name"
                                required
                                className="flex-1 min-w-[140px] px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                              />
                              <input
                                name="phone"
                                defaultValue={p.phone}
                                placeholder="Phone"
                                className="w-32 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                              />
                              <input
                                name="boardingPoint"
                                defaultValue={p.boardingPoint}
                                placeholder="Boarding Point"
                                className="w-36 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                              />
                              <button
                                type="submit"
                                className="px-3 py-1.5 bg-blue-900 text-white rounded-lg text-xs font-semibold hover:bg-blue-800"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPassengerId(null)}
                                className="px-2.5 py-1.5 text-slate-600 text-xs font-medium hover:underline"
                              >
                                Cancel
                              </button>
                            </form>
                          </div>
                        ) : (
                          <div key={p._id} className="grid grid-cols-12 items-center py-3 px-4 hover:bg-slate-50">
                            <div className="col-span-1 font-bold text-slate-800">{p.seatNumber}</div>
                            <div className="col-span-2 font-medium text-slate-900">{p.name}</div>
                            <div className="col-span-2 text-slate-600">{p.phone || '-'}</div>
                            <div className="col-span-2 text-slate-600">{p.boardingPoint || '-'}</div>
                            <div className="col-span-3 flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded-full text-xs font-semibold ${badge(
                                  p.status
                                )}`}
                              >
                                {p.status || 'Pending'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleStatusChange(p._id, 'Arrived')}
                                className="px-2 py-1 rounded-md text-xs font-semibold border transition bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                              >
                                Arrive
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStatusChange(p._id, 'Not Arrived')}
                                className="px-2 py-1 rounded-md text-xs font-semibold border transition bg-white text-red-700 border-red-300 hover:bg-red-50"
                              >
                                Not Arrived
                              </button>
                            </div>
                            <div className="col-span-1 text-xs text-slate-500">
                              {p.boardedAt ? new Date(p.boardedAt).toLocaleTimeString() : '-'}
                            </div>
                            <div className="col-span-1 space-x-2 text-xs font-semibold">
                              <button
                                type="button"
                                onClick={() => setEditingPassengerId(p._id)}
                                className="text-blue-700 hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePassenger(p._id)}
                                className="text-red-600 hover:underline"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        )
                      )
                    )}
                  </div>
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
