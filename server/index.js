require('dotenv').config();
const express = require('express');
const rateLimit = require('express-rate-limit');
const http = require('http');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { User, Bus, Trip, Passenger } = require('./models/Schemas');

const app = express();
app.set('trust proxy', 1);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // max 15 login/signup attempts per IP
  message: { message: 'Too many attempts. Please try again after 15 minutes.' },
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] } });

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Strip MongoDB operator keys ($ / .) from incoming payloads to prevent NoSQL injection
const sanitize = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitize);
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!k.startsWith('$') && !k.includes('.')) {
      clean[k] = sanitize(v);
    }
  }
  return clean;
};

app.use((req, _res, next) => {
  if (req.body) req.body = sanitize(req.body);
  if (req.query) req.query = sanitize(req.query);
  next();
});

const JWT_SECRET = process.env.JWT_SECRET || 'bussync_secret_2026';
mongoose.connect(process.env.MONGO_URI).then(() => console.log('MongoDB Connected')).catch(console.error);

io.on('connection', (s) => {
  s.on('join_owner_room', (id) => id && s.join(`owner_${id}`));
  s.on('join_trip_room', (id) => id && s.join(`trip_${id}`));
});

const auth = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Unauthorized' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: 'Invalid token' });
  }
};

const ownerOnly = (req, res, next) => {
  if (req.user?.role !== 'owner') {
    return res.status(403).json({ message: 'Access denied: Owners only' });
  }
  next();
};

const route = (m, p, ...h) => {
  app[m](p, ...h);
  app[m](`/api${p}`, ...h);
};
const sign = (u, ownerId) =>
  jwt.sign({ id: u._id, role: u.role, ownerId, name: u.name }, JWT_SECRET, { expiresIn: '7d' });

route('get', '/health', (_, res) => res.json({ status: 'ok' }));

// AUTH: Separate Owner (Email + Password + Owner ID) and Driver (Owner ID + Password only)
route('post', '/auth/register', authLimiter, async (req, res) => {
  try {
    const { name, email, phone, password, role = 'owner', ownerCode } = req.body;

    if (role === 'driver') {
      if (!ownerCode || !password) {
        return res.status(400).json({ message: 'Please enter Owner ID and Password' });
      }
      const cleanCode = String(ownerCode).trim().toUpperCase();
      const owner = await User.findOne({ ownerCode: cleanCode, role: 'owner' });
      if (!owner) {
        return res.status(404).json({ message: 'Invalid Owner ID. Ask your bus owner for their Owner ID.' });
      }

      const driver = await User.create({
        name: String(name || 'Bus Driver').trim(),
        email: `driver_${cleanCode}_${Date.now()}@bussync.local`,
        phone: String(phone || '').trim(),
        password: await bcrypt.hash(String(password), 10),
        role: 'driver',
        ownerId: owner._id,
        ownerCode: owner.ownerCode,
      });

      return res.json({
        token: sign(driver, owner._id),
        user: {
          id: driver._id,
          name: driver.name,
          phone: driver.phone,
          role: 'driver',
          ownerId: owner._id,
          ownerCode: owner.ownerCode,
        },
      });
    }

    // Owner registration
    if (!email || !password || !name) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (await User.findOne({ email: cleanEmail })) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const cleanName = String(name).trim();
    const cleanCode =
      ownerCode && String(ownerCode).trim()
        ? String(ownerCode).trim().toUpperCase()
        : `${cleanName.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'BUS'}-${Math.floor(
            100 + Math.random() * 900
          )}`;

    if (await User.findOne({ ownerCode: cleanCode, role: 'owner' })) {
      return res.status(400).json({ message: 'That Owner ID is already taken. Choose another.' });
    }

    const owner = await User.create({
      name: cleanName,
      email: cleanEmail,
      phone: String(phone || '').trim(),
      password: await bcrypt.hash(String(password), 10),
      role: 'owner',
      ownerCode: cleanCode,
    });

    res.json({
      token: sign(owner, owner._id),
      user: {
        id: owner._id,
        name: cleanName,
        email: cleanEmail,
        phone: owner.phone,
        role: 'owner',
        ownerId: owner._id,
        ownerCode: cleanCode,
      },
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

route('post', '/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password, role, ownerCode } = req.body;

    // Driver Login: Owner ID + Password only
    if (role === 'driver') {
      if (!ownerCode || !password) {
        return res.status(400).json({ message: 'Please enter Owner ID and Password' });
      }
      const cleanCode = String(ownerCode).trim().toUpperCase();
      const drivers = await User.find({ ownerCode: cleanCode, role: 'driver' });

      let matchedDriver = null;
      for (const d of drivers) {
        if (await bcrypt.compare(String(password), d.password)) {
          matchedDriver = d;
          break;
        }
      }

      if (!matchedDriver) {
        return res.status(400).json({ message: 'Invalid Owner ID or Driver Password' });
      }

      return res.json({
        token: sign(matchedDriver, matchedDriver.ownerId),
        user: {
          id: matchedDriver._id,
          name: matchedDriver.name,
          phone: matchedDriver.phone,
          role: 'driver',
          ownerId: matchedDriver.ownerId,
          ownerCode: matchedDriver.ownerCode,
        },
      });
    }

    // Owner Login: Email + Password
    const cleanEmail = String(email || '').trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });
    if (!user || !(await bcrypt.compare(String(password || ''), user.password))) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }
    if (user.role !== 'owner') {
      return res.status(403).json({ message: 'Please use the Bus Driver tab to sign in as a driver.' });
    }

    res.json({
      token: sign(user, user._id),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: 'owner',
        ownerId: user._id,
        ownerCode: user.ownerCode,
      },
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// BUSES & DRIVERS
route('get', '/buses', auth, async (req, res) =>
  res.json(await Bus.find({ ownerId: req.user.ownerId }).sort({ createdAt: -1 }))
);
route('post', '/buses', auth, ownerOnly, async (req, res) =>
  res.json(await Bus.create({ ...req.body, ownerId: req.user.ownerId, isDemo: false }))
);
route('get', '/drivers', auth, ownerOnly, async (req, res) =>
  res.json(await User.find({ ownerId: req.user.ownerId, role: 'driver' }).select('-password').sort({ createdAt: -1 }))
);

// TRIPS (Filtered strictly by ownerId so drivers see ONLY their linked owner's buses)
const popTrip = (q) =>
  q.populate('busId', 'busNumber busName busType totalSeats').populate('driverId', 'name phone licenseNumber');

route('get', '/trips', auth, async (req, res) => {
  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  await Trip.updateMany(
    {
      ownerId: req.user.ownerId,
      status: { $ne: 'Completed' },
      departureDate: { $ne: '', $lt: todayIST },
    },
    { $set: { status: 'Completed' } }
  );

  const filter = { ownerId: req.user.ownerId };
  res.json(await popTrip(Trip.find(filter)).sort({ createdAt: -1 }));
});

route('post', '/trips', auth, ownerOnly, async (req, res) => {
  try {
    const t = await Trip.create({ ...req.body, ownerId: req.user.ownerId, isDemo: false });
    res.json(await popTrip(Trip.findById(t._id)));
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

route('put', '/trips/:id/status', auth, ownerOnly, async (req, res) => {
  const t = await popTrip(
    Trip.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.user.ownerId },
      { status: req.body.status },
      { new: true }
    )
  );
  if (!t) return res.status(404).json({ message: 'Trip not found' });
  io.to(`owner_${t.ownerId}`).emit('trip_updated', t);
  res.json(t);
});

// PASSENGERS (Filtered strictly by ownerId + real-time Socket.IO updates)
const popPax = (q) =>
  q
    .populate('markedByDriverId', 'name')
    .populate('tripId', 'source destination departureDate departureTime busNumber busDetails');

route('get', '/passengers', auth, async (req, res) => {
  const filter = { ownerId: req.user.ownerId, ...(req.query.tripId ? { tripId: req.query.tripId } : {}) };
  res.json(await popPax(Passenger.find(filter)).sort({ seatNumber: 1 }));
});

route('post', '/passengers', auth, ownerOnly, async (req, res) => {
  try {
    const trip = await Trip.findOne({ _id: req.body.tripId, ownerId: req.user.ownerId });
    if (!trip) return res.status(404).json({ message: 'Trip not found' });

    const bookingId = req.body.bookingId || `BK-${Math.floor(1000 + Math.random() * 9000)}`;
    const created = await Passenger.create({
      ...req.body,
      bookingId,
      ownerId: req.user.ownerId,
      isDemo: false,
    });
    const p = await popPax(Passenger.findById(created._id));
    io.to(`owner_${req.user.ownerId}`).emit('passenger_updated', p);
    if (p.tripId?._id) io.to(`trip_${p.tripId._id}`).emit('passenger_updated', p);
    res.json(p);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

route('post', '/passengers/bulk', auth, ownerOnly, async (req, res) => {
  try {
    const { tripId, passengers: list } = req.body;
    if (!tripId || !Array.isArray(list) || list.length === 0) {
      return res.status(400).json({ message: 'Provide tripId and at least one passenger' });
    }

    const trip = await Trip.findOne({ _id: tripId, ownerId: req.user.ownerId });
    if (!trip) return res.status(404).json({ message: 'Trip not found' });

    const docs = list
      .filter((p) => p.name && p.seatNumber)
      .map((p, idx) => ({
        tripId,
        ownerId: req.user.ownerId,
        bookingId: `BK-${Math.floor(1000 + Math.random() * 9000)}-${idx + 1}`,
        name: String(p.name).trim(),
        seatNumber: String(p.seatNumber).trim().toUpperCase(),
        phone: p.phone ? String(p.phone).trim() : '',
        boardingPoint: p.boardingPoint ? String(p.boardingPoint).trim() : '',
        status: 'Pending',
        isDemo: false,
      }));

    const inserted = await Passenger.insertMany(docs);
    const ids = inserted.map((d) => d._id);
    const populated = await popPax(Passenger.find({ _id: { $in: ids } })).sort({ seatNumber: 1 });

    populated.forEach((p) => {
      io.to(`owner_${req.user.ownerId}`).emit('passenger_updated', p);
      if (p.tripId?._id) io.to(`trip_${p.tripId._id}`).emit('passenger_updated', p);
    });

    res.json(populated);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

route('put', '/passengers/:id', auth, ownerOnly, async (req, res) => {
  const p = await Passenger.findOne({ _id: req.params.id, ownerId: req.user.ownerId });
  if (!p) return res.status(404).json({ message: 'Passenger not found' });

  if (req.body.name !== undefined) p.name = String(req.body.name).trim();
  if (req.body.seatNumber !== undefined) p.seatNumber = String(req.body.seatNumber).trim().toUpperCase();
  if (req.body.phone !== undefined) p.phone = String(req.body.phone).trim();
  if (req.body.boardingPoint !== undefined) p.boardingPoint = String(req.body.boardingPoint).trim();

  await p.save();
  const pop = await popPax(Passenger.findById(p._id));
  io.to(`owner_${p.ownerId}`).emit('passenger_updated', pop);
  if (p.tripId?._id || p.tripId) {
    io.to(`trip_${p.tripId._id || p.tripId}`).emit('passenger_updated', pop);
  }
  res.json(pop);
});

route('put', '/passengers/:id/status', auth, async (req, res) => {
  const allowedStatuses = ['Pending', 'Arrived', 'Not Arrived', 'Boarded', 'Not Boarded', 'Cancelled'];
  if (!allowedStatuses.includes(req.body.status)) {
    return res.status(400).json({ message: 'Invalid status value' });
  }

  const p = await Passenger.findOne({ _id: req.params.id, ownerId: req.user.ownerId });
  if (!p) return res.status(404).json({ message: 'Not found' });

  p.status = req.body.status;
  p.boardedAt = req.body.status === 'Boarded' || req.body.status === 'Arrived' ? new Date() : undefined;
  p.markedByDriverId =
    req.body.status === 'Boarded' || req.body.status === 'Arrived' ? req.user.id : undefined;
  p.statusHistory.push({
    status: req.body.status,
    changedBy: req.user.id,
    changedByName: req.user.name,
    timestamp: new Date(),
  });
  await p.save();

  const pop = await popPax(Passenger.findById(p._id));
  io.to(`owner_${p.ownerId}`).emit('passenger_updated', pop);
  io.to(`trip_${p.tripId}`).emit('passenger_updated', pop);
  res.json(pop);
});

route('delete', '/passengers/:id', auth, ownerOnly, async (req, res) => {
  const p = await Passenger.findOneAndDelete({ _id: req.params.id, ownerId: req.user.ownerId });
  if (!p) return res.status(404).json({ message: 'Passenger not found' });

  io.to(`owner_${p.ownerId}`).emit('passenger_deleted', { _id: p._id, tripId: p.tripId });
  if (p.tripId) {
    io.to(`trip_${p.tripId}`).emit('passenger_deleted', { _id: p._id, tripId: p.tripId });
  }
  res.json({ message: 'Passenger deleted', _id: p._id });
});

// Delete Trip (Owner of same company only)
route('delete', '/trips/:id', auth, ownerOnly, async (req, res) => {
  const trip = await Trip.findOneAndDelete({ _id: req.params.id, ownerId: req.user.ownerId });
  if (!trip) return res.status(404).json({ message: 'Trip not found' });

  await Passenger.deleteMany({ tripId: trip._id, ownerId: req.user.ownerId });
  io.to(`owner_${trip.ownerId}`).emit('trip_deleted', { _id: trip._id });
  io.to(`trip_${trip._id}`).emit('trip_deleted', { _id: trip._id });
  res.json({ message: 'Trip deleted', _id: trip._id });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`BusSync Server running on port ${PORT}`));
