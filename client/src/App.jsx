import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { Bus, ShieldCheck, Radio, Smartphone, CheckCircle2, ArrowRight, Sparkles } from 'lucide-react';
import OwnerDashboard from './OwnerDashboard';
import DriverPortal from './DriverPortal';

const API_BASE = import.meta.env.DEV ? 'http://localhost:5000/api' : '/api';
const SOCKET_URL = import.meta.env.DEV ? 'http://localhost:5000' : '/';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('bussync_token') || '');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('bussync_user')); } catch { return null; }
  });
  const [socket, setSocket] = useState(null);
  const [authMode, setAuthMode] = useState(null); // 'login' | 'register' | null
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [busCount, setBusCount] = useState(25);
  const [loadingDemo, setLoadingDemo] = useState('');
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

  const handleSession = (data) => {
    if (data.token && data.user) {
      localStorage.setItem('bussync_token', data.token);
      localStorage.setItem('bussync_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      setAuthMode(null);
      setError('');
    } else {
      setError(data.message || 'Authentication failed');
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const endpoint = authMode === 'register' ? '/auth/register' : '/auth/login';
    const data = await api(endpoint, 'POST', form);
    handleSession(data);
  };

  const launchDemo = async (role) => {
    setLoadingDemo(role);
    try {
      const data = await api('/demo/seed', 'POST', { role });
      handleSession(data);
    } finally {
      setLoadingDemo('');
    }
  };

  const logout = () => {
    localStorage.removeItem('bussync_token');
    localStorage.removeItem('bussync_user');
    setToken('');
    setUser(null);
  };

  if (token && user) {
    return user.role === 'driver'
      ? <DriverPortal user={user} socket={socket} api={api} onLogout={logout} />
      : <OwnerDashboard user={user} socket={socket} api={api} onLogout={logout} />;
  }

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Navbar */}
      <nav className="border-b border-slate-100 sticky top-0 bg-white/95 backdrop-blur z-30">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-blue-950 text-white p-2 rounded-xl"><Bus className="w-6 h-6" /></div>
            <span className="font-extrabold text-xl tracking-tight text-blue-950">BusSync</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setAuthMode('login')} className="text-sm font-bold text-slate-700 hover:text-blue-900 px-3 py-2">Sign In</button>
            <button onClick={() => setAuthMode('register')} className="bg-blue-950 hover:bg-blue-900 text-white text-sm font-bold px-4 py-2.5 rounded-xl">Start Free Trial</button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 pt-14 pb-16 text-center">
        <span className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-900 text-xs font-extrabold px-3.5 py-1.5 rounded-full mb-5">
          <Sparkles className="w-3.5 h-3.5" /> Built for Private Bus Operators Across India
        </span>
        <h1 className="text-4xl md:text-6xl font-extrabold text-slate-950 tracking-tight max-w-4xl mx-auto leading-tight">
          Manage Every Passenger. Monitor Every Bus. From One Dashboard.
        </h1>
        <p className="text-base md:text-lg text-slate-600 max-w-2xl mx-auto mt-5">
          Replace messy paper charts with instant digital boarding. Drivers verify passengers in two taps while fleet owners track live boarding progress, timestamps, and driver accountability in real time.
        </p>

        {/* 1-Click Demo Launchers */}
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <button
            disabled={!!loadingDemo}
            onClick={() => launchDemo('owner')}
            className="bg-blue-950 hover:bg-blue-900 text-white font-bold px-6 py-4 rounded-2xl text-sm flex items-center gap-2 shadow-lg transition"
          >
            {loadingDemo === 'owner' ? 'Loading Fleet Demo...' : 'Launch Live Owner Demo'} <ArrowRight className="w-4 h-4" />
          </button>
          <button
            disabled={!!loadingDemo}
            onClick={() => launchDemo('driver')}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-4 rounded-2xl text-sm flex items-center gap-2 shadow-lg transition"
          >
            <Smartphone className="w-4 h-4" />
            {loadingDemo === 'driver' ? 'Loading Driver App...' : 'Launch Live Driver App Demo'}
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-3">No signup needed for demo • Preloaded with Hyderabad → Bengaluru & Vijayawada live trips</p>
      </section>

      {/* Feature Highlights */}
      <section className="bg-slate-50 py-14 border-y border-slate-100">
        <div className="max-w-6xl mx-auto px-4 grid md:grid-cols-3 gap-6">
          {[
            { icon: Radio, title: 'Real-Time Boarding Sync', desc: 'Watch passenger counts update live on your owner dashboard the second a driver taps Mark as Boarded.' },
            { icon: Smartphone, title: '2-Tap Mobile Driver App', desc: 'Zero OTP delays. Drivers search by seat number, name, or booking ID and verify pickups effortlessly.' },
            { icon: ShieldCheck, title: 'Complete Driver Accountability', desc: 'Every boarding action logs the exact timestamp and driver name, with 1-click CSV audit reports.' }
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center mb-4"><Icon className="w-6 h-6" /></div>
                <h3 className="font-extrabold text-lg text-slate-900">{f.title}</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* SaaS Pricing & Interactive Fleet Calculator */}
      <section className="max-w-5xl mx-auto px-4 py-16">
        <div className="text-center mb-10">
          <h2 className="text-3xl font-extrabold text-slate-950">Simple, Transparent Fleet Pricing</h2>
          <p className="text-sm text-slate-500 mt-2">Flat ₹2,000 per bus per month. Unlimited trips, drivers, and live manifests.</p>
        </div>

        <div className="bg-blue-950 text-white rounded-3xl p-6 md:p-10 shadow-xl grid md:grid-cols-2 gap-8 items-center">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-blue-300">Calculate Your Fleet Plan</div>
            <div className="text-3xl font-extrabold mt-2">{busCount} Buses</div>
            <input
              type="range"
              min="1"
              max="100"
              value={busCount}
              onChange={(e) => setBusCount(Number(e.target.value))}
              className="w-full mt-4 accent-emerald-400 cursor-pointer"
            />
            <div className="flex flex-wrap gap-2 mt-4">
              {[10, 25, 50, 100].map((preset) => (
                <button
                  key={preset}
                  onClick={() => setBusCount(preset)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${busCount === preset ? 'bg-emerald-500 text-slate-950' : 'bg-blue-900 text-blue-200'}`}
                >
                  {preset} Buses (₹{(preset * 2000).toLocaleString('en-IN')}/mo)
                </button>
              ))}
            </div>
          </div>

          <div className="bg-blue-900/70 p-6 rounded-2xl border border-blue-800">
            <div className="text-sm text-blue-200">Estimated Monthly Subscription</div>
            <div className="text-4xl font-extrabold text-white mt-1">₹{(busCount * 2000).toLocaleString('en-IN')}<span className="text-sm font-normal text-blue-300"> / month</span></div>
            <ul className="mt-4 space-y-2 text-xs text-blue-100">
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Live Socket.IO Owner Command Dashboard</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Unlimited Driver Logins & Trip Manifests</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Downloadable CSV Boarding & Accountability Reports</li>
            </ul>
            <button onClick={() => setAuthMode('register')} className="w-full mt-6 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold py-3 rounded-xl text-sm transition">
              Register Your Fleet Now
            </button>
          </div>
        </div>
      </section>

      {/* Auth Modal */}
      {authMode && (        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-extrabold text-slate-900">
                {authMode === 'register' ? 'Create Operator Account' : 'Operator & Driver Login'}
              </h3>
              <button onClick={() => setAuthMode(null)} className="text-slate-400 hover:text-slate-700 font-bold text-lg">✕</button>
            </div>

            {error && <div className="bg-red-50 text-red-700 text-xs font-bold p-3 rounded-xl">{error}</div>}

            <div className="space-y-3">
              {authMode === 'register' && (
                <>
                  <input required placeholder="Operator / Travels Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border p-3 rounded-xl text-sm" />
                  <input required placeholder="Phone Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full border p-3 rounded-xl text-sm" />
                </>
              )}
              <input required type="email" placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full border p-3 rounded-xl text-sm" />
              <input required type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full border p-3 rounded-xl text-sm" />

              <button onClick={handleAuthSubmit} className="w-full bg-blue-950 hover:bg-blue-900 text-white font-bold py-3.5 rounded-xl text-sm">
                {authMode === 'register' ? 'Create Account' : 'Sign In'}
              </button>
            </div>

            <div className="text-center text-xs text-slate-500">
              {authMode === 'register' ? 'Already have an account?' : 'New bus operator?'}{' '}
              <button onClick={() => setAuthMode(authMode === 'register' ? 'login' : 'register')} className="text-blue-900 font-bold underline">
                {authMode === 'register' ? 'Sign In' : 'Register Here'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

