
import React, { useState } from 'react';
import './Signup.css';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';

function Login() {

    const navigate = useNavigate();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    const handleLogin = async (e) => {
        e.preventDefault();

        try {
            const result = await axios.post(
                '/api/login',
                { email, password }
            );

            console.log(result.data);
            if (result.data==="Success"){
                navigate('/home');
            }

            alert("Login Successful!");
            

        } catch (err) {
            console.log(err);
            alert("Login Failed!");
        }
    };

    return (
        <div className="signup-container">

            <form className="signup-form" onSubmit={handleLogin}>

                <h1>Login</h1>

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
                    Login
                </button>

                <p>Don't Have an Account?</p>

                <Link to="/signup" className="login-btn">
                    Register
                </Link>

            </form>

        </div>
    );
}

export default Login;
