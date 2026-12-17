const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String, required: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['owner', 'driver'], required: true },
  licenseNumber: { type: String },
  assignedBus: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus' },
  isDemoData: { type: Boolean, default: false }
}, { timestamps: true });

const busSchema = new mongoose.Schema({
  registrationNumber: { type: String, required: true, unique: true },
  busName: { type: String, required: true },
  busType: { type: String, enum: ['AC Sleeper', 'Non-AC Sleeper', 'AC Seater', 'Multi-Axle Volvo'], default: 'AC Sleeper' },
  totalSeats: { type: Number, required: true, default: 40 },
  status: { type: String, enum: ['Active', 'Maintenance', 'Inactive'], default: 'Active' },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  isDemoData: { type: Boolean, default: false }
}, { timestamps: true });

const tripSchema = new mongoose.Schema({
    tripCode: {
      type: String,
      unique: true,
      default: () => `TRP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`
    },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    busId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus' },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    source: { type: String, required: true },
    destination: { type: String, required: true },
    departureDate: { type: String, default: '' },
    departureTime: { type: String, default: '' },
    busDetails: { type: String, default: '' },
    driverName: { type: String, default: '' },
    status: { type: String, enum: ['Scheduled', 'Boarding', 'Departed', 'Completed'], default: 'Boarding' },
    isDemo: { type: Boolean, default: false }
  }, { timestamps: true });
  

const passengerSchema = new mongoose.Schema({
  bookingId: {
    type: String,
    default: () => `BKG-${Math.floor(1000 + Math.random() * 9000)}`
  },
  name: { type: String, required: true },
  phone: { type: String, default: '' },
  seatNumber: { type: String, required: true },
  boardingPoint: { type: String, default: '' },
  trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip' },
  tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip' },
  boardingStatus: {
    type: String,
    enum: ['Pending', 'Boarded', 'Not Boarded', 'Cancelled'],
    default: 'Pending'
  },
  status: {
    type: String,
    enum: ['Pending', 'Boarded', 'Not Boarded', 'Cancelled'],
    default: 'Pending'
  },
  boardedAt: { type: Date },
  markedByDriver: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  statusHistory: [{
    status: String,
    changedAt: { type: Date, default: Date.now },
    changedBy: String
  }],
  isDemoData: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = {
  User: mongoose.model('User', userSchema),
  Bus: mongoose.model('Bus', busSchema),
  Trip: mongoose.model('Trip', tripSchema),
  Passenger: mongoose.model('Passenger', passengerSchema)
};
