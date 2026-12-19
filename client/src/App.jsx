import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import {
  Bus,
  ShieldCheck,
  Radio,
  Smartphone,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  FileSpreadsheet,
  Users,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Hash,
  User,
  X
} from 'lucide-react';
import OwnerDashboard from './OwnerDashboard';
import DriverPortal from './DriverPortal';

const API_BASE = import.meta.env.DEV ? 'http://localhost:5000/api' : '/api';
const SOCKET_URL = import.meta.env.DEV ? 'http://localhost:5000' : '/';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('bussync_token') || '');
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('bussync_user'));
    } catch {
      return null;
    }
  });
  const [socket, setSocket] = useState(null);
  const [authMode, setAuthMode] = useState(null);
  const [authRole, setAuthRole] = useState('owner');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    const s = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    setSocket(s);
    return () => s.disconnect();
  }, [token]);

  const api = async (path, method = 'GET', body = null) => {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    return res.json();
  };

  const openAuth = (mode, role = 'owner') => {
    setAuthRole(role);
    setAuthMode(mode);
    setShowPassword(false);
    setError('');
  };

  const handleSession = (data) => {
    if (data.token && data.user) {
      localStorage.setItem('bussync_token', data.token);
      localStorage.setItem('bussync_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      setAuthMode(null);
      setError('');
    } else {
      setError(data.message || 'Authentication failed. Please check your details.');
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const fd = new FormData(e.target);
      const payload = {
        name: (fd.get('name') || '').toString().trim(),
        email: (fd.get('email') || '').toString().trim(),
        phone: (fd.get('phone') || '').toString().trim(),
        ownerCode: (fd.get('ownerCode') || '').toString().trim().toUpperCase(),
        password: (fd.get('password') || '').toString(),
        role: authRole
      };
      const endpoint = authMode === 'register' ? '/auth/register' : '/auth/login';
      const data = await api(endpoint, 'POST', payload);
      handleSession(data);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('bussync_token');
    localStorage.removeItem('bussync_user');
    setToken('');
    setUser(null);
  };

  if (token && user) {
    return user.role === 'driver' ? (
      <DriverPortal user={user} socket={socket} api={api} onLogout={logout} />
    ) : (
      <OwnerDashboard user={user} socket={socket} api={api} onLogout={logout} />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navigation */}
      <nav className="border-b border-slate-200/80 sticky top-0 bg-white/90 backdrop-blur-md z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-blue-950 to-blue-800 text-white p-2.5 rounded-xl shadow-sm">
              <Bus className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-xl tracking-tight text-slate-950 block leading-none">
                BusSync
              </span>
              <span className="text-[11px] font-semibold text-slate-500 tracking-wide">
                FLEET BOARDING CLOUD
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => openAuth('login', 'owner')}
              className="text-sm font-semibold text-slate-700 hover:text-blue-950 px-3.5 py-2 rounded-xl hover:bg-slate-100 transition"
            >
              Owner Sign In
            </button>
            <button
              onClick={() => openAuth('login', 'driver')}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl shadow-sm transition flex items-center gap-1.5"
            >
              <Smartphone className="w-4 h-4" />
              <span>Driver Portal</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-white via-slate-50 to-slate-100/70 border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 md:pt-16 md:pb-20 grid lg:grid-cols-12 gap-10 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-7 text-left">
            <span className="inline-flex items-center gap-1.5 bg-blue-50 border border-blue-200/80 text-blue-900 text-xs font-bold px-3.5 py-1.5 rounded-full mb-5">
              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
              Built for Private Bus Operators &amp; Travels
            </span>

            <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-950 tracking-tight leading-[1.12]">
              Digital Passenger Boarding.{' '}
              <span className="text-blue-900">Synced Live</span> From Bus to Office.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 mt-5 leading-relaxed max-w-xl">
              Eliminate paper charts and phone-call chaos. Upload RedBus or Excel manifests in seconds, let drivers verify arrivals in one tap, and monitor every active bus in real time.
            </p>

            {/* Primary Role Action Cards */}
            <div className="mt-8 grid sm:grid-cols-2 gap-3.5 max-w-xl">
              <button
                onClick={() => openAuth('login', 'owner')}
                className="group text-left bg-blue-950 hover:bg-blue-900 text-white p-4 rounded-2xl shadow-md hover:shadow-lg transition flex items-center justify-between"
              >
                <div>
                  <span className="text-[11px] uppercase tracking-wider font-bold text-blue-300 block">
                    Bus Operators
                  </span>
                  <span className="font-bold text-base flex items-center gap-1.5 mt-0.5">
                    Owner Login / Sign Up
                  </span>
                </div>
                <div className="bg-white/10 group-hover:bg-white/20 p-2 rounded-xl transition">
                  <ArrowRight className="w-5 h-5" />
                </div>
              </button>

              <button
                onClick={() => openAuth('login', 'driver')}
                className="group text-left bg-emerald-600 hover:bg-emerald-700 text-white p-4 rounded-2xl shadow-md hover:shadow-lg transition flex items-center justify-between"
              >
                <div>
                  <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-100 block">
                    On-Board Staff
                  </span>
                  <span className="font-bold text-base flex items-center gap-1.5 mt-0.5">
                    Driver Login / Sign Up
                  </span>
                </div>
                <div className="bg-white/15 group-hover:bg-white/25 p-2 rounded-xl transition">
                  <Smartphone className="w-5 h-5" />
                </div>
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-500">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Excel &amp; CSV Manifest Import
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Instant Socket.IO Sync
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Multi-Bus Fleet Isolation
              </span>
            </div>
          </div>

          {/* Right Live Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-white border border-slate-200/90 rounded-3xl shadow-xl p-5 sm:p-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                    ● Live Boarding Sync
                  </span>
                  <h3 className="font-bold text-slate-900 text-lg mt-2">
                    Hyderabad → Bangalore
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    AP04AP2690 • AC Sleeper • 22:30 Departure
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-extrabold text-blue-950">38/40</span>
                  <span className="block text-[11px] font-semibold text-slate-400">Arrived</span>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                {[
                  { seat: 'L1', name: 'Arjun Reddy', stop: 'Miyapur', status: 'Arrived', tone: 'bg-emerald-100 text-emerald-800' },
                  { seat: 'L2', name: 'Sneha Kumar', stop: 'KPHB', status: 'Arrived', tone: 'bg-emerald-100 text-emerald-800' },
                  { seat: 'U5', name: 'Vikram Rao', stop: 'Gachibowli', status: 'Pending', tone: 'bg-amber-100 text-amber-800' }
                ].map((row) => (
                  <div
                    key={row.seat}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50/80 border border-slate-100"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-lg bg-blue-950 text-white text-xs font-extrabold flex items-center justify-center">
                        {row.seat}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{row.name}</p>
                        <p className="text-xs text-slate-500">Pickup: {row.stop}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${row.tone}`}>
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Synced via Driver App</span>
                <span className="font-semibold text-blue-900">Owner ID: GNR-101</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="py-14 max-w-6xl mx-auto px-4 sm:px-6 w-full">
        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              icon: Radio,
              title: 'Real-Time Arrival Sync',
              desc: 'Watch passenger counts update live on your owner dashboard the second a driver taps Arrive on the bus.'
            },
            {
              icon: FileSpreadsheet,
              title: '1-Click Excel & CSV Import',
              desc: 'Upload RedBus or booking agent spreadsheets in any column order—seats, phones, and stops auto-detect.'
            },
            {
              icon: ShieldCheck,
              title: 'Simple & Secure Driver Access',
              desc: 'Drivers sign in using only your shared Owner ID and password—no email needed, with strict company isolation.'
            }
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition"
              >
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-950 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-lg text-slate-900">{f.title}</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-semibold text-slate-700">BusSync Fleet Operations Platform</span>
          <span>Encrypted HTTPS • Real-Time Dispatch &amp; Boarding</span>
        </div>
      </footer>

      {/* Professional Owner / Driver Auth Modal */}
      {authMode && (
        <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
            {/* Top Role Accent Header */}
            <div
              className={`px-6 pt-6 pb-5 text-white ${
                authRole === 'driver'
                  ? 'bg-gradient-to-r from-emerald-800 to-emerald-600'
                  : 'bg-gradient-to-r from-blue-950 to-blue-800'
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/15 text-white">
                    {authRole === 'driver' ? (
                      <>
                        <Smartphone className="w-3 h-3" /> Driver Portal
                      </>
                    ) : (
                      <>
                        <Users className="w-3 h-3" /> Operator Portal
                      </>
                    )}
                  </span>
                  <h3 className="text-2xl font-extrabold mt-2 tracking-tight">
                    {authRole === 'driver'
                      ? authMode === 'register'
                        ? 'Driver Registration'
                        : 'Driver Sign In'
                      : authMode === 'register'
                      ? 'Create Operator Account'
                      : 'Owner Sign In'}
                  </h3>
                  <p className="text-xs text-white/80 mt-1">
                    {authRole === 'driver'
                      ? 'Use the Owner ID provided by your bus operator'
                      : authMode === 'register'
                      ? 'Set up your travels workspace and unique Owner ID'
                      : 'Sign in to manage active buses, trips, and manifests'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthMode(null)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4">
              {/* Role Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => {
                    setAuthRole('owner');
                    setError('');
                  }}
                  className={`py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                    authRole === 'owner'
                      ? 'bg-blue-950 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <Bus className="w-3.5 h-3.5" />
                  Bus Owner
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthRole('driver');
                    setError('');
                  }}
                  className={`py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                    authRole === 'driver'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Bus Driver
                </button>
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl">
                  {error}
                </div>
              )}

              <form
                key={`${authRole}-${authMode}`}
                onSubmit={handleAuthSubmit}
                className="space-y-3.5"
              >
                {authRole === 'driver' ? (
                  <>
                    {authMode === 'register' && (
                      <>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Driver Full Name *
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              required
                              name="name"
                              placeholder="e.g., Ramesh Kumar"
                              autoComplete="off"
                              className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Mobile Number (Optional)
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              name="phone"
                              placeholder="e.g., 9849012345"
                              autoComplete="off"
                              className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Company Owner ID *
                      </label>
                      <div className="relative">
                        <Hash className="w-4 h-4 text-emerald-700 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          required
                          name="ownerCode"
                          type="text"
                          placeholder="e.g., GNR-101"
                          autoComplete="off"
                          className="w-full pl-10 pr-3.5 py-2.5 border border-emerald-300 bg-emerald-50/40 rounded-xl text-sm uppercase font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Driver Password *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          required
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder="Enter password"
                          className="w-full pl-10 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                          aria-label="Toggle password visibility"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {authMode === 'register' && (
                      <>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Travels / Operator Name *
                          </label>
                          <div className="relative">
                            <Bus className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              required
                              name="name"
                              placeholder="e.g., GNR Travels"
                              autoComplete="off"
                              className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Phone Number *
                            </label>
                            <div className="relative">
                              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                required
                                name="phone"
                                placeholder="9849012345"
                                autoComplete="off"
                                className="w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Create Owner ID *
                            </label>
                            <div className="relative">
                              <Hash className="w-4 h-4 text-blue-800 absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                required
                                name="ownerCode"
                                type="text"
                                placeholder="GNR-101"
                                autoComplete="off"
                                className="w-full pl-10 pr-3 py-2.5 border border-blue-300 bg-blue-50/40 rounded-xl text-sm uppercase font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Owner Email Address *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          required
                          name="email"
                          type="email"
                          placeholder="owner@travels.com"
                          autoComplete="off"
                          className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Password *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          required
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder="Enter password"
                          className="w-full pl-10 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                          aria-label="Toggle password visibility"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full text-white font-bold py-3 rounded-xl text-sm shadow-md transition flex items-center justify-center gap-2 ${
                    authRole === 'driver'
                      ? 'bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400'
                      : 'bg-blue-950 hover:bg-blue-900 disabled:bg-blue-400'
                  }`}
                >
                  {submitting
                    ? 'Please wait...'
                    : authMode === 'register'
                    ? authRole === 'driver'
                      ? 'Create Driver Account'
                      : 'Create Operator Account'
                    : authRole === 'driver'
                    ? 'Sign In to Driver Portal'
                    : 'Sign In to Owner Dashboard'}
                </button>
              </form>

              <div className="pt-2 border-t border-slate-100 text-center text-xs text-slate-500">
                {authMode === 'register'
                  ? 'Already have an account?'
                  : authRole === 'driver'
                  ? 'First time driving with this Owner ID?'
                  : 'New bus operator?'}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === 'register' ? 'login' : 'register');
                    setError('');
                  }}
                  className={`font-bold underline ${
                    authRole === 'driver' ? 'text-emerald-700' : 'text-blue-900'
                  }`}
                >
                  {authMode === 'register' ? 'Sign In' : 'Create Account'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
