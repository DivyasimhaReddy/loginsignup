const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String, required: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['owner', 'driver'], required: true },
  licenseNumber: { type: String }, // For drivers
  assignedBus: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus' },
  isDemoData: { type: Boolean, default: false }
}, { timestamps: true });

const busSchema = new mongoose.Schema({
  registrationNumber: { type: String, required: true, unique: true }, // e.g., TS 09 UB 4521
  busName: { type: String, required: true }, // e.g., Garuda Express Sleeper
  busType: { type: String, enum: ['AC Sleeper', 'Non-AC Sleeper', 'AC Seater', 'Multi-Axle Volvo'], default: 'AC Sleeper' },
  totalSeats: { type: Number, required: true, default: 40 },
  status: { type: String, enum: ['Active', 'Maintenance', 'Inactive'], default: 'Active' },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  isDemoData: { type: Boolean, default: false }
}, { timestamps: true });

const tripSchema = new mongoose.Schema({
  tripCode: { type: String, required: true, unique: true }, // e.g., TRP-HYD-BLR-101
  source: { type: String, required: true },
  destination: { type: String, required: true },
  departureDate: { type: String, required: true },
  departureTime: { type: String, required: true },
  bus: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus', required: true },
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['Scheduled', 'Boarding', 'Departed', 'Completed'], default: 'Boarding' },
  isDemoData: { type: Boolean, default: false }
}, { timestamps: true });

const passengerSchema = new mongoose.Schema({
  bookingId: { type: String, required: true }, // e.g., BKG-8842
  name: { type: String, required: true },
  phone: { type: String, required: true },
  seatNumber: { type: String, required: true }, // e.g., L1, U4
  boardingPoint: { type: String, required: true }, // e.g., Miyapur X Roads, Lakdikapul
  trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
  boardingStatus: {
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
