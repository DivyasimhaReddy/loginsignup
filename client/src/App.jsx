import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import {
  Bus,
  Smartphone,
  Users,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Hash,
  User
} from 'lucide-react';
import OwnerDashboard from './OwnerDashboard';
import DriverPortal from './DriverPortal';
import PassengerPass from './PassengerPass';

const API_BASE = import.meta.env.DEV
  ? 'http://localhost:5000'
  : (import.meta.env.VITE_API_URL || 'https://' + 'financetracker.world');

const SOCKET_URL = import.meta.env.DEV
  ? 'http://localhost:5000'
  : (import.meta.env.VITE_SOCKET_URL || 'https://' + 'financetracker.world');

export default function App() {
  const pathMatch = window.location.pathname.match(/^\/pass\/([a-zA-Z0-9_-]+)/);

  const [token, setToken] = useState(localStorage.getItem('bussync_token') || '');
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('bussync_user'));
    } catch {
      return null;
    }
  });
  const [socket, setSocket] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [authRole, setAuthRole] = useState('owner');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || pathMatch) return;
    const s = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    setSocket(s);
    return () => s.disconnect();
  }, [token, pathMatch]);

  if (pathMatch) {
    return <PassengerPass passToken={pathMatch[1]} apiBase={API_BASE} />;
  }

  const api = async (path, method = 'GET', body = null) => {
    const cleanPath = path.startsWith('/api/') ? path : `/api${path.startsWith('/') ? path : `/${path}`}`;
    const res = await fetch(`${API_BASE}${cleanPath}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(`Server error (${res.status}). Please try again.`);
    }
    return res.json();
  };

  const handleSession = (data) => {
    if (data.token && data.user) {
      localStorage.setItem('bussync_token', data.token);
      localStorage.setItem('bussync_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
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
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Clean Top Brand Bar */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-950 text-white p-2.5 rounded-xl">
              <Bus className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-lg sm:text-xl tracking-tight text-slate-950 block leading-none">
                BusSync
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 tracking-wide">
                FLEET &amp; PASSENGER BOARDING
              </span>
            </div>
          </div>

          <span className="text-xs font-semibold text-slate-500 hidden sm:inline">
            Operator &amp; Driver Portal
          </span>
        </div>
      </header>

      {/* Centered Owner & Driver Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-xl border border-slate-200">
          {/* Role Banner */}
          <div
            className={`px-5 sm:px-6 pt-5 sm:pt-6 pb-5 text-white ${
              authRole === 'driver'
                ? 'bg-gradient-to-r from-emerald-800 to-emerald-600'
                : 'bg-gradient-to-r from-blue-950 to-blue-800'
            }`}
          >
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
            <h1 className="text-xl sm:text-2xl font-extrabold mt-2 tracking-tight">
              {authRole === 'driver'
                ? authMode === 'register'
                  ? 'Driver Registration'
                  : 'Driver Sign In'
                : authMode === 'register'
                ? 'Create Owner Account'
                : 'Owner Sign In'}
            </h1>
            <p className="text-xs text-white/80 mt-1">
              {authRole === 'driver'
                ? 'Sign in with the Owner ID provided by your bus operator'
                : authMode === 'register'
                ? 'Create your travels workspace and unique Owner ID'
                : 'Manage active buses, trips, and passenger arrivals'}
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {/* Owner / Driver Switch Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => {
                  setAuthRole('owner');
                  setShowPassword(false);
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
                  setShowPassword(false);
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
                              className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                              className="w-full pl-10 pr-3.5 py-2.5 border border-blue-300 bg-blue-50/40 rounded-xl text-sm uppercase font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                className={`w-full text-white font-bold py-3 rounded-xl text-sm shadow-md transition ${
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
      </main>
    </div>
  );
}
