require('dotenv').config();
const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { User, Bus, Trip, Passenger } = require('./models/Schemas');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] } });

app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'bussync_secret_2026';
mongoose.connect(process.env.MONGO_URI).then(() => console.log('MongoDB Connected')).catch(console.error);

io.on('connection', (s) => {
  s.on('join_owner_room', (id) => id && s.join(`owner_${id}`));
  s.on('join_trip_room', (id) => id && s.join(`trip_${id}`));
});

const auth = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Unauthorized' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); } catch { res.status(401).json({ message: 'Invalid token' }); }
};

const route = (m, p, ...h) => { app[m](p, ...h); app[m](`/api${p}`, ...h); };
const sign = (u, ownerId) => jwt.sign({ id: u._id, role: u.role, ownerId, name: u.name }, JWT_SECRET, { expiresIn: '7d' });

route('get', '/health', (_, res) => res.json({ status: 'ok' }));

// AUTH
route('post', '/auth/register', async (req, res) => {
    try {
      const { name, email, phone, password, role = 'owner' } = req.body;
      if (await User.findOne({ email })) return res.status(400).json({ message: 'Email exists' });
  
      if (role === 'driver') {
        // Link driver to the primary owner account so they see the owner's trips & passengers
        const primaryOwner = await User.findOne({ role: 'owner' }).sort({ createdAt: 1 });
        const ownerId = primaryOwner ? primaryOwner._id : undefined;
        const driver = await User.create({
          name,
          email,
          phone,
          password: await bcrypt.hash(password, 10),
          role: 'driver',
          ownerId
        });
        const resolvedOwnerId = ownerId || driver._id;
        return res.json({
          token: sign(driver, resolvedOwnerId),
          user: { id: driver._id, name, email, phone, role: 'driver', ownerId: resolvedOwnerId }
        });
      }
  
      const owner = await User.create({
        name,
        email,
        phone,
        password: await bcrypt.hash(password, 10),
        role: 'owner'
      });
      res.json({
        token: sign(owner, owner._id),
        user: { id: owner._id, name, email, phone, role: 'owner', ownerId: owner._id }
      });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });
  

  route('post', '/auth/login', async (req, res) => {
    try {
      const { email, password, role } = req.body;
      const user = await User.findOne({ email });
      if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(400).json({ message: 'Invalid email or password' });
      }
      if (role && user.role !== role) {
        return res.status(403).json({
          message: `This account is registered as a ${user.role.toUpperCase()}. Please use the ${user.role.toUpperCase()} login tab.`
        });
      }
      const ownerId = user.role === 'owner' ? user._id : user.ownerId;
      res.json({
        token: sign(user, ownerId),
        user: { id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role, ownerId }
      });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });
  
// 1-CLICK DEMO SEEDER
route('post', '/demo/seed', async (req, res) => {
  try {
    const hp = await bcrypt.hash('demo1234', 10);
    let owner = await User.findOne({ email: 'owner@bussync.in' });
    if (!owner) owner = await User.create({ name: 'Srinivas Rao (Deccan Travels)', email: 'owner@bussync.in', phone: '+91 98490 12345', password: hp, role: 'owner', isDemo: true });

    await Promise.all([
      Bus.deleteMany({ ownerId: owner._id, isDemo: true }),
      User.deleteMany({ ownerId: owner._id, role: 'driver', isDemo: true }),
      Trip.deleteMany({ ownerId: owner._id, isDemo: true }),
      Passenger.deleteMany({ ownerId: owner._id, isDemo: true })
    ]);

    const [d1, d2] = await User.create([
      { name: 'Ramesh Naik', email: 'driver@bussync.in', phone: '+91 98480 55443', password: hp, role: 'driver', ownerId: owner._id, licenseNumber: 'TS09 2018004512', isDemo: true },
      { name: 'Venkatesh Goud', email: 'driver2@bussync.in', phone: '+91 97012 88990', password: hp, role: 'driver', ownerId: owner._id, licenseNumber: 'TS08 2016009821', isDemo: true }
    ]);

    const [b1, b2] = await Bus.create([
      { ownerId: owner._id, busNumber: 'TS 09 UB 4521', busName: 'Garuda Volvo 9600 Multi-Axle', busType: 'AC Sleeper', totalSeats: 40, status: 'Active', isDemo: true },
      { ownerId: owner._id, busNumber: 'TS 07 UC 8812', busName: 'Orange BharatBenz Sleeper', busType: 'AC Sleeper', totalSeats: 36, status: 'Active', isDemo: true }
    ]);

    const today = new Date().toISOString().split('T')[0];
    const [t1, t2] = await Trip.create([
      { ownerId: owner._id, busId: b1._id, driverId: d1._id, source: 'Hyderabad', destination: 'Bengaluru', departureDate: today, departureTime: '21:30', status: 'Boarding', isDemo: true },
      { ownerId: owner._id, busId: b2._id, driverId: d2._id, source: 'Hyderabad', destination: 'Vijayawada', departureDate: today, departureTime: '22:15', status: 'Boarding', isDemo: true }
    ]);

    const paxList = [
      { tripId: t1._id, driver: d1, bookingId: 'BK-9011', name: 'Rahul Sharma', phone: '9849123401', seatNumber: 'L1', boardingPoint: 'Miyapur Metro', status: 'Boarded', mins: 28 },
      { tripId: t1._id, driver: d1, bookingId: 'BK-9012', name: 'Ravi Teja', phone: '9849123402', seatNumber: 'L2', boardingPoint: 'KPHB Colony', status: 'Boarded', mins: 22 },
      { tripId: t1._id, driver: d1, bookingId: 'BK-9013', name: 'Priya Nair', phone: '9849123403', seatNumber: 'L3', boardingPoint: 'Gachibowli Circle', status: 'Not Boarded' },
      { tripId: t1._id, driver: d1, bookingId: 'BK-9014', name: 'Kiran Kumar', phone: '9849123404', seatNumber: 'L4', boardingPoint: 'Gachibowli Circle', status: 'Boarded', mins: 15 },
      { tripId: t1._id, driver: d1, bookingId: 'BK-9015', name: 'Ananya Reddy', phone: '9849123405', seatNumber: 'U1', boardingPoint: 'Madhapur', status: 'Boarded', mins: 19 },
      { tripId: t1._id, driver: d1, bookingId: 'BK-9016', name: 'Karthik Varma', phone: '9849123406', seatNumber: 'U2', boardingPoint: 'Madhapur', status: 'Pending' },
      { tripId: t1._id, driver: d1, bookingId: 'BK-9017', name: 'Sneha Kulkarni', phone: '9849123407', seatNumber: 'U3', boardingPoint: 'Lakdikapul', status: 'Pending' },
      { tripId: t1._id, driver: d1, bookingId: 'BK-9018', name: 'Mohammed Imran', phone: '9849123408', seatNumber: 'U4', boardingPoint: 'Shamshabad ORR', status: 'Pending' },
      { tripId: t1._id, driver: d1, bookingId: 'BK-9019', name: 'Deepak Joshi', phone: '9849123409', seatNumber: 'L5', boardingPoint: 'KPHB Colony', status: 'Cancelled' },
      { tripId: t1._id, driver: d1, bookingId: 'BK-9020', name: 'Divya Menon', phone: '9849123410', seatNumber: 'L6', boardingPoint: 'Gachibowli Circle', status: 'Boarded', mins: 8 },
      { tripId: t2._id, driver: d2, bookingId: 'BK-9101', name: 'Suresh Babu', phone: '9989011221', seatNumber: 'L1', boardingPoint: 'LB Nagar', status: 'Boarded', mins: 12 },
      { tripId: t2._id, driver: d2, bookingId: 'BK-9102', name: 'Lakshmi Prasanna', phone: '9989011222', seatNumber: 'L2', boardingPoint: 'Uppal X Roads', status: 'Pending' },
      { tripId: t2._id, driver: d2, bookingId: 'BK-9103', name: 'Harish Chandra', phone: '9989011223', seatNumber: 'U1', boardingPoint: 'LB Nagar', status: 'Boarded', mins: 10 },
      { tripId: t2._id, driver: d2, bookingId: 'BK-9104', name: 'Meghana Rao', phone: '9989011224', seatNumber: 'U2', boardingPoint: 'Hayathnagar', status: 'Pending' }
    ];

    await Passenger.insertMany(paxList.map((p) => {
      const boardedAt = p.status === 'Boarded' ? new Date(Date.now() - p.mins * 60000) : undefined;
      return {
        tripId: p.tripId, ownerId: owner._id, bookingId: p.bookingId, name: p.name, phone: p.phone,
        seatNumber: p.seatNumber, boardingPoint: p.boardingPoint, status: p.status, boardedAt,
        markedByDriverId: p.status === 'Boarded' ? p.driver._id : undefined,
        statusHistory: p.status === 'Boarded' ? [{ status: 'Boarded', changedBy: p.driver._id, changedByName: p.driver.name, timestamp: boardedAt }] : [],
        isDemo: true
      };
    }));

    const target = req.body.role === 'driver' ? d1 : owner;
    res.json({ token: sign(target, owner._id), user: { id: target._id, name: target.name, email: target.email, phone: target.phone, role: target.role, ownerId: owner._id } });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// BUSES & DRIVERS
route('get', '/buses', auth, async (req, res) => res.json(await Bus.find({ ownerId: req.user.ownerId }).sort({ createdAt: -1 })));
route('post', '/buses', auth, async (req, res) => res.json(await Bus.create({ ...req.body, ownerId: req.user.ownerId, isDemo: false })));
route('get', '/drivers', auth, async (req, res) => res.json(await User.find({ ownerId: req.user.ownerId, role: 'driver' }).select('-password').sort({ createdAt: -1 })));
route('post', '/drivers', auth, async (req, res) => {
  try {
    const { name, email, phone, password, licenseNumber } = req.body;
    if (await User.findOne({ email })) return res.status(400).json({ message: 'Driver email exists' });
    const d = await User.create({ name, email, phone, password: await bcrypt.hash(password || 'driver123', 10), licenseNumber, role: 'driver', ownerId: req.user.ownerId, isDemo: false });
    res.json(d);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// TRIPS
const popTrip = (q) => q.populate('busId', 'busNumber busName busType totalSeats').populate('driverId', 'name phone licenseNumber');
route('get', '/trips', auth, async (req, res) => {
    const filter = req.user.ownerId ? { ownerId: req.user.ownerId } : {};
    res.json(await popTrip(Trip.find(filter)).sort({ createdAt: -1 }));
  });
  
route('post', '/trips', auth, async (req, res) => {
    try {
      const t = await Trip.create({ ...req.body, ownerId: req.user.ownerId, isDemo: false });
      res.json(await popTrip(Trip.findById(t._id)));
    } catch (e) {
      res.status(400).json({ message: e.message });
    }
  });
  
route('put', '/trips/:id/status', auth, async (req, res) => {
  const t = await popTrip(Trip.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true }));
  io.to(`owner_${t.ownerId}`).emit('trip_updated', t);
  res.json(t);
});

// PASSENGERS
const popPax = (q) => q.populate('markedByDriverId', 'name').populate('tripId', 'source destination departureDate departureTime');
route('get', '/passengers', auth, async (req, res) => {
    const filter = { ownerId: req.user.ownerId, ...(req.query.tripId ? { tripId: req.query.tripId } : {}) };
    res.json(await popPax(Passenger.find(filter)).sort({ seatNumber: 1 }));
  });
  
  route('post', '/passengers', auth, async (req, res) => {
    try {
      const bookingId = req.body.bookingId || `BK-${Math.floor(1000 + Math.random() * 9000)}`;
      const created = await Passenger.create({ ...req.body, bookingId, ownerId: req.user.ownerId, isDemo: false });
      const p = await popPax(Passenger.findById(created._id));
      io.to(`owner_${req.user.ownerId}`).emit('passenger_updated', p);
      if (p.tripId?._id) io.to(`trip_${p.tripId._id}`).emit('passenger_updated', p);
      res.json(p);
    } catch (e) {
      res.status(400).json({ message: e.message });
    }
  });

  
  route('put', '/passengers/:id', auth, async (req, res) => {
    const p = await popPax(Passenger.findByIdAndUpdate(req.params.id, req.body, { new: true }));
    io.to(`owner_${p.ownerId}`).emit('passenger_updated', p);
    io.to(`trip_${p.tripId._id}`).emit('passenger_updated', p);
    res.json(p);
  });
  
  route('put', '/passengers/:id/status', auth, async (req, res) => {
    const p = await Passenger.findById(req.params.id);
    if (!p) return res.status(404).json({ message: 'Not found' });
    p.status = req.body.status;
    p.boardedAt = (req.body.status === 'Boarded' || req.body.status === 'Arrived') ? new Date() : undefined;
    p.markedByDriverId = (req.body.status === 'Boarded' || req.body.status === 'Arrived') ? req.user.id : undefined;
    p.statusHistory.push({
      status: req.body.status,
      changedBy: req.user.id,
      changedByName: req.user.name,
      timestamp: new Date()
    });
    await p.save();
    const pop = await popPax(Passenger.findById(p._id));
    io.to(`owner_${p.ownerId}`).emit('passenger_updated', pop);
    io.to(`trip_${p.tripId}`).emit('passenger_updated', pop);
    res.json(pop);
  });
  
  
  
  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () => console.log(`BusSync Server running on port ${PORT}`));
  