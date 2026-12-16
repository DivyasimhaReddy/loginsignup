const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const app = express();
const EmployeeModel = require('./models/Employee');


app.use(cors());
app.use(express.json());
 
mongoose.connect('mongodb+srv://chinnag927_db_user:ckOPn9LAdFcF8TXr@lsign.5jdlmqt.mongodb.net/losign')
        .then(()=>{
            console.log('MongoDB connected');
        })
        .catch((err)=>{
            console.log("Error connecting to MongoDB: ", err);
        });


app.post('/login', async (req, res) => {
    EmployeeModel.findOne({
        email: req.body.email,
        password: req.body.password
    })
    .then(employees => {
        if (employees) {
            res.json("Success");
        } else {
            res.json("Invalid email or password");
        }
    })
    .catch(err => res.status(500).json(err));
});

app.post('/register', async (req, res) => {
    EmployeeModel.create(req.body)
        .then(employees => res.json(employees))
        .catch(err => res.status(500).json(err));
});


app.listen(5000, () => {
    console.log('Server running on port 5000');
});
