require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const app = express();
const EmployeeModel = require('./models/Employee');
const BookingModel = require('./models/Booking');

app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log('MongoDB connected');
    })
    .catch((err) => {
        console.log("Error connecting to MongoDB: ", err);
    });

const handleLogin = async (req, res) => {
    try {
        const { email, password } = req.body;
        const employee = await EmployeeModel.findOne({ email });

        if (!employee) {
            return res.json("Invalid email or password");
        }

        // Compare hashed password (also supports legacy plain-text test accounts)
        const isMatch = employee.password.startsWith('$2')
            ? await bcrypt.compare(password, employee.password)
            : employee.password === password;

        if (isMatch) {
            res.json({
                status: "Success",
                name: employee.name || email.split('@')[0],
                email: employee.email
            });
        } else {
            res.json("Invalid email or password");
        }
    } catch (err) {
        res.status(500).json(err);
    }
};

const handleRegister = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        const existingUser = await EmployeeModel.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ message: "Email already registered" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const employee = await EmployeeModel.create({
            name,
            email,
            password: hashedPassword
        });

        res.json(employee);
    } catch (err) {
        res.status(500).json(err);
    }
};

app.post('/login', handleLogin);
app.post('/api/login', handleLogin);

app.post('/register', handleRegister);
app.post('/api/register', handleRegister);

// Get saved bookings for logged-in user
app.get('/api/bookings/:email', async (req, res) => {
    try {
        const bookings = await BookingModel.find({ userEmail: req.params.email }).sort({ bookedAt: -1 });
        res.json(bookings);
    } catch (err) {
        res.status(500).json({ error: 'Failed to load bookings' });
    }
});

// Save a new game booking
app.post('/api/bookings', async (req, res) => {
    try {
        const { userEmail, gameId, name, category, fee, prize } = req.body;

        const exists = await BookingModel.findOne({ userEmail, gameId });
        if (exists) {
            return res.status(400).json({ message: 'You have already booked this game!' });
        }

        const newBooking = await BookingModel.create({
            userEmail,
            gameId,
            name,
            category,
            fee,
            prize
        });

        res.status(201).json(newBooking);
    } catch (err) {
        res.status(500).json({ error: 'Failed to save booking' });
    }
});

app.listen(5000, () => {
    console.log('Server running on port 5000');
});
