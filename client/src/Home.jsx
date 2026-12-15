
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

function Home() {

    const navigate = useNavigate();
    const [ticketId, setTicketId] = useState('');
    const [status, setStatus] = useState('');

    const handleCheck = () => {
        if (!ticketId.trim()) {
            setStatus('Please enter Ticket ID');
            return;
        }

        if (ticketId === 'TICKET-001') {
            setStatus('Ticket Verified Successfully!');
        } else {
            setStatus('Invalid Ticket ID!');
        }
    };

    const handleLogout = () => {
        navigate('/login');
    };

    return (
        <div className="dashboard">

            <style>{`
                * {
                    box-sizing: border-box;
                }

                .dashboard {
                    min-height: 100vh;
                    background: #f4f6fb;
                    font-family: Arial, sans-serif;
                }

                .navbar {
                    background: #172554;
                    color: white;
                    padding: 18px 40px;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }

                .navbar button {
                    background: #ef4444;
                    color: white;
                    border: none;
                    padding: 10px 20px;
                    border-radius: 6px;
                    cursor: pointer;
                }

                .dashboard-content {
                    padding: 40px;
                }

                .dashboard-content h1 {
                    color: #172554;
                }

                .dashboard-content > p {
                    color: #64748b;
                }

                .stats {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 20px;
                    margin-top: 30px;
                }

                .stat-card {
                    background: white;
                    padding: 25px;
                    border-radius: 12px;
                    box-shadow: 0 3px 12px #0000000d;
                }

                .stat-card h3 {
                    color: #64748b;
                }

                .stat-card h2 {
                    color: #2563eb;
                    font-size: 32px;
                }

                .ticket-box {
                    background: white;
                    max-width: 600px;
                    margin: 40px auto;
                    padding: 30px;
                    border-radius: 12px;
                    box-shadow: 0 3px 12px #0000000d;
                }

                .ticket-box h2 {
                    color: #172554;
                    margin-bottom: 20px;
                }

                .ticket-box input {
                    width: 100%;
                    padding: 13px;
                    border: 1px solid #cbd5e1;
                    border-radius: 6px;
                    margin-bottom: 15px;
                }

                .ticket-box button {
                    width: 100%;
                    padding: 13px;
                    background: #2563eb;
                    color: white;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                }

                .success {
                    color: green;
                    margin-top: 15px;
                }

                .error {
                    color: red;
                    margin-top: 15px;
                }

                @media (max-width: 650px) {
                    .stats {
                        grid-template-columns: 1fr;
                    }

                    .dashboard-content {
                        padding: 20px;
                    }

                    .navbar {
                        padding: 18px;
                    }
                }
            `}</style>

            <nav className="navbar">
                <h2>Ticket Entry System</h2>
                <button onClick={handleLogout}>Logout</button>
            </nav>

            <div className="dashboard-content">

                <h1>Welcome, Divyasimha!</h1>
                <p>Manage and verify your tickets here.</p>

                <div className="stats">

                    <div className="stat-card">
                        <h3>Total Tickets</h3>
                        <h2>125</h2>
                    </div>

                    <div className="stat-card">
                        <h3>Verified Tickets</h3>
                        <h2>98</h2>
                    </div>

                    <div className="stat-card">
                        <h3>Pending Tickets</h3>
                        <h2>27</h2>
                    </div>

                </div>

                <div className="ticket-box">

                    <h2>Check Ticket Entry</h2>

                    <input
                        type="text"
                        placeholder="Enter Ticket ID"
                        value={ticketId}
                        onChange={(e) => setTicketId(e.target.value)}
                    />

                    <button onClick={handleCheck}>
                        Verify Ticket
                    </button>

                    {status && (
                        <p className={
                            status.includes('Successfully')
                                ? 'success'
                                : 'error'
                        }>
                            {status}
                        </p>
                    )}

                </div>

            </div>

        </div>
    );
}

export default Home;
