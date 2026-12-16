const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  userEmail: { type: String, required: true },
  gameId: { type: Number, required: true },
  name: { type: String, required: true },
  category: { type: String, required: true },
  fee: { type: Number, required: true },
  prize: { type: String, required: true },
  bookedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Booking', bookingSchema);
