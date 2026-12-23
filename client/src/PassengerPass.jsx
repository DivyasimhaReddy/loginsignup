import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Bus, ShieldCheck, MapPin, Calendar, Clock, RefreshCw, CheckCircle2, XCircle } from 'lucide-react';

async function signQrClient(passToken, secret, timeStep) {
  const enc = new TextEncoder();
  const key = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await window.crypto.subtle.sign(
    'HMAC',
    key,
    enc.encode(`${passToken}:${timeStep}`)
  );
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 20);
}

export default function PassengerPass({ passToken }) {
  const [passData, setPassData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qrPayload, setQrPayload] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(30);

  // Initial load + automatic 3-second polling so screen flips to "Verified & Boarded" instantly after scan
  useEffect(() => {
    let active = true;

    const fetchPassStatus = (isInitial = false) => {
      fetch('/api/pass/' + passToken)
        .then(async (res) => {
          const contentType = res.headers.get('content-type') || '';
          if (!contentType.includes('application/json')) {
            throw new Error('Invalid server response');
          }
          return res.json();
        })
        .then((data) => {
          if (!active) return;
          if (data?.passToken && data?.qrSecret) {
            setPassData(data);
          } else if (isInitial) {
            setError(data?.message || 'Boarding pass not found or link expired.');
          }
          if (isInitial) setLoading(false);
        })
        .catch(() => {
          if (active && isInitial) {
            setError('Network error loading boarding pass. Please check your connection.');
            setLoading(false);
          }
        });
    };

    fetchPassStatus(true);
    const pollInterval = setInterval(() => fetchPassStatus(false), 3000);

    return () => {
      active = false;
      clearInterval(pollInterval);
    };
  }, [passToken]);

  useEffect(() => {
    if (!passData?.passToken || !passData?.qrSecret) return;
    if (passData.status === 'Arrived' || passData.status === 'Boarded') return;

    let cancelled = false;
    const updateQr = async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const step = Math.floor(nowSec / 30);
      const remaining = 30 - (nowSec % 30);
      setSecondsLeft(remaining);

      const sig = await signQrClient(passData.passToken, passData.qrSecret, step);
      if (!cancelled) {
        setQrPayload(JSON.stringify({ t: passData.passToken, w: step, s: sig }));
      }
    };

    updateQr();
    const timer = setInterval(updateQr, 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [passData]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <p className="text-sm text-slate-300">Loading your live boarding pass...</p>
      </div>
    );
  }

  if (error || !passData) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-sm w-full text-center space-y-3">
          <XCircle className="w-10 h-10 text-red-400 mx-auto" />
          <h1 className="text-lg font-bold">Invalid Boarding Pass</h1>
          <p className="text-xs text-slate-400">{error}</p>
        </div>
      </div>
    );
  }

  const trip = passData.trip || {};
  const isArrived = passData.status === 'Arrived' || passData.status === 'Boarded';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-900 flex flex-col items-center justify-center p-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <div className="bg-white rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl border border-slate-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-950 to-blue-800 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-white/15 p-2 rounded-xl">
              <Bus className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-extrabold text-base tracking-tight block leading-none">
                BusSync Pass
              </span>
              <span className="text-[10px] uppercase tracking-wider text-blue-200 font-semibold">
                {passData.bookingId}
              </span>
            </div>
          </div>

          <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-extrabold text-xs">
            Seat {passData.seatNumber}
          </span>
        </div>

        {/* Route & Passenger Info */}
        <div className="p-5 space-y-4">
          <div className="text-center border-b border-dashed border-slate-200 pb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Route
            </p>
            <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
              {trip.source || 'Origin'} → {trip.destination || 'Destination'}
            </h1>
            {trip.busNumber && (
              <p className="text-xs font-bold text-blue-900 mt-1">
                Bus: {trip.busNumber} {trip.busDetails ? `• ${trip.busDetails}` : ''}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
            <div>
              <span className="text-slate-400 block">Passenger</span>
              <strong className="text-slate-900 text-sm">{passData.name}</strong>
            </div>
            <div>
              <span className="text-slate-400 block">Boarding Point</span>
              <strong className="text-slate-900 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                {passData.boardingPoint || 'Main Stop'}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Date</span>
              <strong className="text-slate-800 flex items-center gap-1 mt-0.5">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                {trip.departureDate || '-'}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Time</span>
              <strong className="text-slate-800 flex items-center gap-1 mt-0.5">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                {trip.departureTime || '-'}
              </strong>
            </div>
          </div>

          {/* Live Rotating QR Code */}
          <div className="flex flex-col items-center justify-center bg-slate-50 border-2 border-slate-200 rounded-2xl p-5">
            {isArrived ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <p className="font-extrabold text-emerald-800 text-base">Verified &amp; Boarded</p>
                <p className="text-xs text-slate-500">Have a safe journey!</p>
              </div>
            ) : (
              <>
                <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200">
                  {qrPayload ? (
                    <QRCodeSVG value={qrPayload} size={200} level="M" />
                  ) : (
                    <div className="w-[200px] h-[200px] flex items-center justify-center text-xs text-slate-400">
                      Generating QR...
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Live QR refreshes in {secondsLeft}s</span>
                </div>
                <p className="text-[11px] text-slate-500 text-center mt-1 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  Screenshots will not work at the bus door
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
