import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';

function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleSubmit = (e) => {
        e.preventDefault();
        setError('');

        axios.post('/api/login', { email, password })
            .then(result => {
                if (result.data?.status === "Success" && result.data?.token) {
                    localStorage.setItem('user', JSON.stringify({
                        token: result.data.token,
                        name: result.data?.name || email.split('@')[0],
                        email: result.data?.email || email
                    }));
                    navigate('/home');
                } else {
                    setError(typeof result.data === 'string' ? result.data : 'Invalid email or password');
                }
            })
            .catch(err => {
                console.log(err);
                setError('Login failed. Please try again.');
            });
    };

    return (
        <div className="auth-container">
            <style>{`
                * { box-sizing: border-box; }
                .auth-container {
                    min-height: 100vh;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    background: #0f172a;
                    font-family: Arial, sans-serif;
                    padding: 20px;
                }
                .auth-card {
                    background: #1e293b;
                    padding: 35px;
                    border-radius: 12px;
                    width: 100%;
                    max-width: 400px;
                    color: white;
                    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3);
                }
                .auth-card h2 {
                    color: #38bdf8;
                    text-align: center;
                    margin-top: 0;
                    margin-bottom: 24px;
                }
                .form-group {
                    margin-bottom: 16px;
                }
                .form-group label {
                    display: block;
                    margin-bottom: 6px;
                    color: #cbd5e1;
                    font-size: 14px;
                }
                .form-group input {
                    width: 100%;
                    padding: 12px;
                    border-radius: 6px;
                    border: 1px solid #475569;
                    background: #0f172a;
                    color: white;
                    font-size: 15px;
                }
                .auth-btn {
                    width: 100%;
                    padding: 12px;
                    background: #2563eb;
                    color: white;
                    border: none;
                    border-radius: 6px;
                    font-size: 16px;
                    font-weight: bold;
                    cursor: pointer;
                    margin-top: 8px;
                }
                .auth-btn:hover {
                    background: #1d4ed8;
                }
                .error-msg {
                    color: #f87171;
                    font-size: 14px;
                    margin-top: 12px;
                    text-align: center;
                }
                .auth-link {
                    text-align: center;
                    margin-top: 18px;
                    font-size: 14px;
                    color: #94a3b8;
                }
                .auth-link a {
                    color: #38bdf8;
                    text-decoration: none;
                    font-weight: bold;
                }
            `}</style>

            <div className="auth-card">
                <h2>🎮 GameZone Login</h2>
                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Email</label>
                        <input
                            type="email"
                            placeholder="Enter your email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>
                    <div className="form-group">
                        <label>Password</label>
                        <input
                            type="password"
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                    </div>
                    <button type="submit" className="auth-btn">Login</button>
                    {error && <p className="error-msg">{error}</p>}
                </form>
                <p className="auth-link">
                    Don't have an account? <Link to="/register">Sign Up</Link>
                </p>
            </div>
        </div>
    );
}

export default Login;
