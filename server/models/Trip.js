const mongoose = require('mongoose');

const passengerSchema = new mongoose.Schema({
  seatNumber: { type: String, required: true },
  name: { type: String, required: true },
  phone: { type: String },
  boardingPoint: { type: String, required: true },
  droppingPoint: { type: String, required: true },
  status: { 
    type: String, 
    enum: ['pending', 'boarded', 'no-show'], 
    default: 'pending' 
  },
  boardedAt: { type: Date }
});

const tripSchema = new mongoose.Schema({
  busNumber: { type: String, required: true },
  route: { type: String, required: true }, // e.g., "Hyderabad -> Bengaluru"
  driverName: { type: String, required: true },
  departureTime: { type: String, required: true },
  status: { type: String, enum: ['scheduled', 'in-transit', 'completed'], default: 'in-transit' },
  passengers: [passengerSchema]
}, { timestamps: true });

module.exports = mongoose.model('Trip', tripSchema);
