const mongoose = require('mongoose');
const { encrypt, decrypt } = require('../utils/crypto');

const encField = (defaultVal = '') => ({
  type: String,
  default: defaultVal,
  set: encrypt,
  get: decrypt
});

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, set: encrypt, get: decrypt },
  email: { type: String, unique: true, sparse: true },
  phone: encField(''),
  password: { type: String, required: true },
  role: { type: String, enum: ['owner', 'driver'], required: true },
  ownerCode: { type: String, sparse: true, uppercase: true, trim: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  licenseNumber: encField(''),
  assignedBus: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus' },
  isDemo: { type: Boolean, default: false }
}, { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } });

const busSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  busNumber: { type: String, required: true, set: encrypt, get: decrypt },
  busName: { type: String, required: true, set: encrypt, get: decrypt },
  busType: { type: String, enum: ['AC Sleeper', 'Non-AC Sleeper', 'AC Seater', 'Multi-Axle Volvo'], default: 'AC Sleeper' },
  totalSeats: { type: Number, required: true, default: 40 },
  status: { type: String, enum: ['Active', 'Maintenance', 'Inactive'], default: 'Active' },
  isDemo: { type: Boolean, default: false }
}, { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } });

const tripSchema = new mongoose.Schema({
  tripCode: {
    type: String,
    unique: true,
    default: () => `TRP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`
  },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  busId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus' },
  driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  source: { type: String, required: true, set: encrypt, get: decrypt },
  destination: { type: String, required: true, set: encrypt, get: decrypt },
  departureDate: { type: String, default: '' },
  departureTime: { type: String, default: '' },
  busNumber: {
    type: String,
    required: true,
    set: (v) => encrypt(v ? String(v).replace(/[^a-zA-Z0-9]/g, '').toUpperCase() : ''),
    get: decrypt
  },
  busDetails: encField(''),
  driverName: encField(''),
  status: { type: String, enum: ['Scheduled', 'Boarding', 'Departed', 'Completed'], default: 'Boarding' },
  isDemo: { type: Boolean, default: false }
}, { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } });

const passengerSchema = new mongoose.Schema({
  tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  bookingId: {
    type: String,
    default: () => `BK-${Math.floor(1000 + Math.random() * 9000)}`
  },
  qrSecret: { type: String, default: () => require('crypto').randomBytes(16).toString('hex') },
  passToken: { type: String, unique: true, sparse: true, default: () => require('crypto').randomBytes(12).toString('hex') },
  name: { type: String, required: true, set: encrypt, get: decrypt },
  phone: encField(''),
  seatNumber: { type: String, required: true },
  boardingPoint: encField(''),
  status: {
    type: String,
    enum: ['Pending', 'Boarded', 'Not Boarded', 'Arrived', 'Not Arrived', 'Cancelled'],
    default: 'Pending'
  },
  boardedAt: { type: Date },
  markedByDriverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  statusHistory: [{
    status: String,
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    changedByName: String,
    timestamp: { type: Date, default: Date.now }
  }],
  isDemo: { type: Boolean, default: false }
}, { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } });

module.exports = {
  User: mongoose.model('User', userSchema),
  Bus: mongoose.model('Bus', busSchema),
  Trip: mongoose.model('Trip', tripSchema),
  Passenger: mongoose.model('Passenger', passengerSchema)
};
