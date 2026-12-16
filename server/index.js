require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = express();
const EmployeeModel = require('./models/Employee');
const BookingModel = require('./models/Booking');

app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key';

mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('MongoDB connected'))
    .catch((err) => console.log("Error connecting to MongoDB: ", err));

// Middleware to verify JWT token on protected routes
const verifyToken = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Access denied. No token provided.' });
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded; // Contains { id, email, name }
        next();
    } catch (err) {
        return res.status(403).json({ message: 'Invalid or expired token.' });
    }
};

const handleLogin = async (req, res) => {
    try {
        const { email, password } = req.body;
        const employee = await EmployeeModel.findOne({ email });

        if (!employee) {
            return res.json("Invalid email or password");
        }

        const isMatch = employee.password.startsWith('$2')
            ? await bcrypt.compare(password, employee.password)
            : employee.password === password;

        if (!isMatch) {
            return res.json("Invalid email or password");
        }

        const userName = employee.name || email.split('@')[0];
        const token = jwt.sign(
            { id: employee._id, email: employee.email, name: userName },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            status: "Success",
            token,
            name: userName,
            email: employee.email
        });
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

// Protected: Get bookings strictly for the verified JWT user
app.get('/api/bookings', verifyToken, async (req, res) => {
    try {
        const bookings = await BookingModel.find({ userEmail: req.user.email }).sort({ bookedAt: -1 });
        res.json(bookings);
    } catch (err) {
        res.status(500).json({ error: 'Failed to load bookings' });
    }
});

// Protected: Save a new booking strictly under the verified JWT user
app.post('/api/bookings', verifyToken, async (req, res) => {
    try {
        const { gameId, name, category, fee, prize } = req.body;
        const userEmail = req.user.email;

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
