require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const Trip = require('./models/Trip');

const app = express();
const server = http.createServer(app);

// 1. Initialize Socket.IO with CORS for production & local dev
const io = new Server(server, {
  cors: {
    origin: [
      'https://financetracker.world',
      'https://financetracker.world',
      'http://localhost:5173',
      'http://localhost:3000'
    ],
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    credentials: true
  }
});

// 2. Express Middleware
app.use(cors({
  origin: [
    'https://financetracker.world',
    'https://financetracker.world',
    'http://localhost:5173',
    'http://localhost:3000'
  ],
  credentials: true
}));
app.use(express.json());
app.set('io', io);

// 3. MongoDB Connection & Demo Seeder
mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');
    await seedDemoTrips();
  })
  .catch((err) => console.error('MongoDB connection error:', err));

async function seedDemoTrips() {
  try {
    const count = await Trip.countDocuments();
    if (count === 0) {
      await Trip.create([
        {
          busNumber: 'TS 09 UB 4521',
          route: 'Hyderabad → Bengaluru',
          driverName: 'Ramesh Kumar',
          departureTime: '09:30 PM',
          status: 'in-transit',
          passengers: [
            {
              seatNumber: 'L1',
              name: 'Ananya Sharma',
              phone: '9876543210',
              boardingPoint: 'Gachibowli',
              droppingPoint: 'Majestic',
              status: 'boarded',
              boardedAt: new Date()
            },
            {
              seatNumber: 'L2',
              name: 'Vikram Reddy',
              phone: '9876543211',
              boardingPoint: 'Kukatpally',
              droppingPoint: 'Electronic City',
              status: 'pending'
            },
            {
              seatNumber: 'U1',
              name: 'Karthik Rao',
              phone: '9876543212',
              boardingPoint: 'Lakdikapul',
              droppingPoint: 'Hebbal',
              status: 'pending'
            },
            {
              seatNumber: 'U2',
              name: 'Sneha Nair',
              phone: '9876543213',
              boardingPoint: 'Shamshabad',
              droppingPoint: 'Silk Board',
              status: 'pending'
            }
          ]
        },
        {
          busNumber: 'AP 16 TY 8890',
          route: 'Hyderabad → Vijayawada',
          driverName: 'Suresh Babu',
          departureTime: '10:15 PM',
          status: 'in-transit',
          passengers: [
            {
              seatNumber: '1A',
              name: 'Praveen Verma',
              phone: '9876543214',
              boardingPoint: 'LB Nagar',
              droppingPoint: 'Benz Circle',
              status: 'boarded',
              boardedAt: new Date()
            },
            {
              seatNumber: '1B',
              name: 'Divya Menon',
              phone: '9876543215',
              boardingPoint: 'Uppal',
              droppingPoint: 'Gannavaram',
              status: 'pending'
            }
          ]
        }
      ]);
      console.log('Demo BusSync trips seeded');
    }
  } catch (err) {
    console.error('Error seeding demo trips:', err);
  }
}

// 4. Socket.IO Real-Time Connection Handler
io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  // Join specific trip room (used by Driver App & Owner Dashboard)
  socket.on('join_trip', (tripId) => {
    socket.join(tripId);
    console.log(`Socket ${socket.id} joined trip room: ${tripId}`);
  });

  // Join global owner fleet room
  socket.on('join_owner_fleet', () => {
    socket.join('owner_fleet');
    console.log(`Socket ${socket.id} joined owner_fleet`);
  });

  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

// 5. Express API Routes
// Health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'BusSync API is running' });
});

// Get all active trips (for Owner Dashboard & Driver App Demo)
app.get('/api/trips', async (req, res) => {
  try {
    const trips = await Trip.find().sort({ createdAt: -1 });
    res.json(trips);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get a single trip by ID
app.get('/api/trips/:tripId', async (req, res) => {
  try {
    const trip = await Trip.findById(req.params.tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    res.json(trip);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Driver updates passenger boarding status (Two-tap check-in)
app.patch('/api/trips/:tripId/passengers/:passengerId', async (req, res) => {
  try {
    const { tripId, passengerId } = req.params;
    const { status } = req.body; // 'boarded' | 'no-show' | 'pending'

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const passenger = trip.passengers.id(passengerId);
    if (!passenger) return res.status(404).json({ error: 'Passenger not found' });

    passenger.status = status;
    passenger.boardedAt = status === 'boarded' ? new Date() : null;
    await trip.save();

    // Broadcast real-time update to Owner Dashboard and active Trip viewers
    io.to('owner_fleet').to(tripId).emit('passenger_status_updated', {
      tripId,
      passenger,
      updatedTrip: trip
    });

    res.json(trip);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reset demo data (helpful for testing live demos)
app.post('/api/trips/reset-demo', async (req, res) => {
  try {
    await Trip.deleteMany({});
    await seedDemoTrips();
    const trips = await Trip.find().sort({ createdAt: -1 });
    io.to('owner_fleet').emit('fleet_reset', trips);
    res.json({ message: 'Demo trips reset', trips });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Start Server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`BusSync API & Socket.IO server running on port ${PORT}`);
});
