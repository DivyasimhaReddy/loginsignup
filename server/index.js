require('dotenv').config();
const crypto = require('crypto');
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

const allowedOrigins = [
  'https://financetracker.world',
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
];

const corsOptions = {
  origin: (_origin, callback) => callback(null, true),
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};

app.use(cors(corsOptions));
app.options('/{*splat}', cors());

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  message: { message: 'Too many failed attempts. Please try again after 15 minutes.' },
});

// Temporary in-memory OTP store: key -> { code, expiresAt, userId }
const otpStore = new Map();

async function dispatchOtp({ channel, destination, code }) {
  if (channel === 'email' && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await transporter.sendMail({
      from: `"BusSync Security" <${process.env.SMTP_USER}>`,
      to: destination,
      subject: 'BusSync Password Reset OTP',
      text: `Your BusSync password reset OTP is ${code}. It expires in 10 minutes.`,
    });
    return { delivered: true };
  }

  if (channel === 'phone' && process.env.FAST2SMS_API_KEY) {
    const cleanPhone = destination.replace(/\D/g, '').slice(-10);
    await fetch('https://fast2sms.com', {
      method: 'POST',
      headers: {
        authorization: process.env.FAST2SMS_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: code,
        numbers: cleanPhone,
      }),
    });
    return { delivered: true };
  }


  console.log(`[BusSync OTP] ${channel.toUpperCase()} -> ${destination}: ${code}`);
  return { delivered: false };
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

app.use(express.json({ limit: '1mb' }));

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
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB Connected'))
  .catch(console.error);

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

const signQrWindow = (passToken, secret, timeStep) =>
  crypto
    .createHmac('sha256', secret)
    .update(`${passToken}:${timeStep}`)
    .digest('hex')
    .slice(0, 20);

const popPax = (q) =>
  q
    .populate('markedByDriverId', 'name')
    .populate('tripId', 'source destination departureDate departureTime busNumber busDetails');

route('get', '/health', (_, res) => res.json({ status: 'ok' }));

// PUBLIC PASSENGER BOARDING PASS ENDPOINT
route('get', '/pass/:passToken', async (req, res) => {
  try {
    const p = await Passenger.findOne({ passToken: req.params.passToken }).populate(
      'tripId',
      'source destination departureDate departureTime busNumber busDetails driverName'
    );
    if (!p) return res.status(404).json({ message: 'Boarding pass not found or link expired.' });

    if (!p.qrSecret) {
      p.qrSecret = crypto.randomBytes(16).toString('hex');
      await p.save();
    }

    res.json({
      passToken: p.passToken,
      qrSecret: p.qrSecret,
      bookingId: p.bookingId,
      name: p.name,
      seatNumber: p.seatNumber,
      boardingPoint: p.boardingPoint,
      status: p.status,
      trip: p.tripId,
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// DRIVER QR VERIFICATION HANDSHAKE
route('post', '/qr/verify', auth, async (req, res) => {
  try {
    const { qrPayload, tripId } = req.body;
    if (!qrPayload || !tripId) {
      return res.status(400).json({ message: 'Missing QR payload or active trip ID.' });
    }

    let parsed;
    try {
      parsed = typeof qrPayload === 'string' ? JSON.parse(qrPayload) : qrPayload;
    } catch {
      return res.status(400).json({ message: 'Invalid QR code format.' });
    }

    const { t: passToken, w: windowStep, s: signature } = parsed || {};
    if (!passToken || !windowStep || !signature) {
      return res.status(400).json({ message: 'Unrecognized BusSync QR pass.' });
    }

    const passenger = await Passenger.findOne({
      passToken,
      ownerId: req.user.ownerId,
    }).populate('tripId', 'source destination departureDate departureTime busNumber busDetails');

    if (!passenger) {
      return res.status(404).json({ message: 'Passenger not found under your fleet.' });
    }

    const passengerTripId = String(passenger.tripId?._id || passenger.tripId);
    if (passengerTripId !== String(tripId)) {
      return res.status(400).json({
        message: `Wrong Bus! This pass belongs to ${passenger.tripId?.source || ''} - ${
          passenger.tripId?.destination || 'another route'
        } (Seat ${passenger.seatNumber}).`,
      });
    }

    const currentStep = Math.floor(Date.now() / 30000);
    const stepNum = Number(windowStep);
    if (Math.abs(currentStep - stepNum) > 1) {
      return res.status(401).json({
        message: 'Expired QR Code! Screenshots are blocked—ask passenger to show their live screen.',
      });
    }

    const expectedSig = signQrWindow(passToken, passenger.qrSecret, stepNum);
    if (expectedSig !== signature) {
      return res.status(401).json({
        message: 'Invalid QR signature. Verification failed.',
      });
    }

    passenger.status = 'Arrived';
    passenger.boardedAt = new Date();
    passenger.markedByDriverId = req.user.id;
    passenger.statusHistory.push({
      status: 'Arrived',
      changedBy: req.user.id,
      changedByName: req.user.name,
      timestamp: new Date(),
    });
    await passenger.save();

    const populatedPassenger = await popPax(Passenger.findById(passenger._id));
    io.to(`owner_${passenger.ownerId}`).emit('passenger_updated', populatedPassenger);
    io.to(`trip_${passengerTripId}`).emit('passenger_updated', populatedPassenger);

    res.json({
      verified: true,
      passenger: populatedPassenger,
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// AUTH: Separate Owner and Driver
route('post', '/auth/register', authLimiter, async (req, res) => {
  try {
    const { name, email, phone, password, role = 'owner', ownerCode } = req.body;

    if (role === 'driver') {
      const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
      if (!ownerCode || !password || cleanPhone.length < 10) {
        return res.status(400).json({ message: 'Owner ID, 10-digit Mobile Number, and Password are required' });
      }
      const cleanCode = String(ownerCode).trim().toUpperCase();
      const owner = await User.findOne({ ownerCode: cleanCode, role: 'owner' });
      if (!owner) {
        return res.status(404).json({ message: 'Invalid Owner ID. Ask your bus owner for their Owner ID.' });
      }

      const driver = await User.create({
        name: String(name || 'Bus Driver').trim(),
        email: `driver_${cleanCode}_${Date.now()}@bussync.local`,
        phone: cleanPhone,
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

// FORGOT PASSWORD - STEP 1: SEND OTP (Owner: email or phone | Driver: ownerCode + phone)
route('post', '/auth/forgot-password', authLimiter, async (req, res) => {
try {
  const { role = 'owner', channel = 'email', email, phone, ownerCode } = req.body;
  let user = null;
  let destination = '';
  let activeChannel = role === 'driver' ? 'phone' : channel;

  if (role === 'driver') {
    const cleanCode = String(ownerCode || '').trim().toUpperCase();
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    if (!cleanCode || cleanPhone.length < 10) {
      return res.status(400).json({ message: 'Enter Company Owner ID and 10-digit Mobile Number' });
    }
    const drivers = await User.find({ ownerCode: cleanCode, role: 'driver' });
    user = drivers.find((d) => String(d.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone);
    if (!user) {
      return res.status(404).json({ message: 'No driver found with that Owner ID and Mobile Number' });
    }
    destination = cleanPhone;
    activeChannel = 'phone';
  } else {
    if (activeChannel === 'phone') {
      const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
      if (cleanPhone.length < 10) {
        return res.status(400).json({ message: 'Enter a valid 10-digit registered mobile number' });
      }
      const owners = await User.find({ role: 'owner' });
      user = owners.find((o) => String(o.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone);
      if (!user) {
        return res.status(404).json({ message: 'No owner account found with that mobile number' });
      }
      destination = cleanPhone;
    } else {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail) {
        return res.status(400).json({ message: 'Enter your registered Owner Email Address' });
      }
      user = await User.findOne({ email: cleanEmail, role: 'owner' });
      if (!user) {
        return res.status(404).json({ message: 'No owner account found with that email' });
      }
      destination = cleanEmail;
    }
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const storeKey = `${role}:${user._id}`;
  otpStore.set(storeKey, {
    code,
    userId: String(user._id),
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  const result = await dispatchOtp({ channel: activeChannel, destination, code });

  res.json({
    sent: true,
    userId: String(user._id),
    message: result.delivered
      ? `6-digit OTP sent to your ${activeChannel === 'phone' ? 'mobile number' : 'email'}.`
      : `OTP generated (SMS/Email gateway not configured in .env yet): ${code}`,
    ...(result.delivered ? {} : { devOtp: code }),
  });
} catch (e) {
  res.status(500).json({ message: e.message });
}
});

// FORGOT PASSWORD - STEP 2: VERIFY OTP & SET NEW PASSWORD
route('post', '/auth/reset-password', authLimiter, async (req, res) => {
try {
  const { role = 'owner', userId, otp, newPassword } = req.body;
  if (!userId || !otp || !newPassword || String(newPassword).length < 4) {
    return res.status(400).json({ message: 'Enter OTP and a new password (min 4 characters)' });
  }

  const storeKey = `${role}:${userId}`;
  const record = otpStore.get(storeKey);
  if (!record || record.expiresAt < Date.now()) {
    otpStore.delete(storeKey);
    return res.status(400).json({ message: 'OTP expired or invalid. Please request a new OTP.' });
  }

  if (String(record.code) !== String(otp).trim()) {
    return res.status(400).json({ message: 'Incorrect OTP. Please check and try again.' });
  }

  const user = await User.findById(userId);
  if (!user) {
    return res.status(404).json({ message: 'Account not found' });
  }

  user.password = await bcrypt.hash(String(newPassword), 10);
  await user.save();
  otpStore.delete(storeKey);

  res.json({ reset: true, message: 'Password updated successfully! Please sign in.' });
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

// TRIPS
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

// PASSENGERS
route('get', '/passengers', auth, async (req, res) => {
const filter = { ownerId: req.user.ownerId, ...(req.query.tripId ? { tripId: req.query.tripId } : {}) };
const list = await popPax(Passenger.find(filter)).sort({ seatNumber: 1 });

for (const pax of list) {
  if (!pax.passToken || !pax.qrSecret) {
    if (!pax.passToken) pax.passToken = crypto.randomBytes(12).toString('hex');
    if (!pax.qrSecret) pax.qrSecret = crypto.randomBytes(16).toString('hex');
    await pax.save();
  }
}

res.json(list);
});

route('post', '/passengers', auth, ownerOnly, async (req, res) => {
try {
  const trip = await Trip.findOne({ _id: req.body.tripId, ownerId: req.user.ownerId });
  if (!trip) return res.status(404).json({ message: 'Trip not found' });

  const bookingId = req.body.bookingId || `BK-${Math.floor(1000 + Math.random() * 9000)}`;
  const created = await Passenger.create({
    ...req.body,
    bookingId,
    qrSecret: crypto.randomBytes(16).toString('hex'),
    passToken: crypto.randomBytes(12).toString('hex'),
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
      qrSecret: crypto.randomBytes(16).toString('hex'),
      passToken: crypto.randomBytes(12).toString('hex'),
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
