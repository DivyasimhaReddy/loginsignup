
import React, { useState } from 'react';
import './Signup.css';
import { Link } from 'react-router-dom';
import  axios from 'axios';
import {useNavigate} from 'react-router-dom';


function Signup() {
    const navigate = useNavigate();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    
const handleRegister = async (e) => {
    e.preventDefault();

    try {
        const result = await axios.post(
            '/api/register',
            { name, email, password }
        );

        console.log(result.data);
        navigate('/login');
        alert("Registration Successful!");

    } catch (err) {
        console.log(err);
        alert("Registration Failed!");
    }
};

    return (
        <div className="signup-container">

            <form className="signup-form" onSubmit={handleRegister}>

                <h1>Register</h1>

                <label>Name</label>
                <input
                    type="text"
                    placeholder="Enter Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                />

                <label>Email</label>
                <input
                    type="email"
                    placeholder="Enter Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />

                <label>Password</label>
                <input
                    type="password"
                    placeholder="Enter Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                />

                <button type="submit" className="register-btn">
                    Register
                </button>
                
                <p>Already Have an Account</p>

                <Link to="/login" type="button" className="login-btn">
                    Login
                </Link>

                </form>

        </div>
    );
}

export default Signup;
