import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

function Home() {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem('user')) || {};

    const [bookings, setBookings] = useState([]);
    const [message, setMessage] = useState({ text: '', type: '' });

    const games = [
        {
            id: 1,
            name: 'BGMI Tournament',
            category: 'Battle Royale',
            fee: 100,
            prize: '₹10,000',
            icon: '🔫',
            banner: 'linear-gradient(135deg, #f59e0b, #b45309)'
        },
        {
            id: 2,
            name: 'Free Fire',
            category: 'Battle Royale',
            fee: 50,
            prize: '₹5,000',
            icon: '🔥',
            banner: 'linear-gradient(135deg, #ef4444, #991b1b)'
        },
        {
            id: 3,
            name: 'Valorant',
            category: 'FPS Gaming',
            fee: 150,
            prize: '₹15,000',
            icon: '🎯',
            banner: 'linear-gradient(135deg, #ec4899, #831843)'
        },
        {
            id: 4,
            name: 'Minecraft',
            category: 'Adventure',
            fee: 80,
            prize: '₹3,000',
            icon: '⛏️',
            banner: 'linear-gradient(135deg, #22c55e, #166534)'
        }
    ];

    useEffect(() => {
        if (!user.token) {
            navigate('/login', { replace: true });
            return;
        }
        axios.get('/api/bookings', {
            headers: { Authorization: `Bearer ${user.token}` }
        })
            .then((res) => setBookings(res.data))
            .catch((err) => {
                if (err.response?.status === 401 || err.response?.status === 403) {
                    localStorage.removeItem('user');
                    navigate('/login', { replace: true });
                } else {
                    console.error('Error loading bookings:', err);
                }
            });
    }, [user.token, navigate]);

    const handleBooking = async (game) => {
        const alreadyBooked = bookings.some((booking) => booking.gameId === game.id);

        if (alreadyBooked) {
            setMessage({ text: 'You have already booked this game!', type: 'warning' });
            return;
        }

        try {
            const res = await axios.post('/api/bookings', {
                gameId: game.id,
                name: game.name,
                category: game.category,
                fee: game.fee,
                prize: game.prize
            }, {
                headers: { Authorization: `Bearer ${user.token}` }
            });

            setBookings([res.data, ...bookings]);
            setMessage({ text: `${game.name} booked successfully!`, type: 'success' });
        } catch (err) {
            setMessage({
                text: err.response?.data?.message || 'Booking failed. Try again.',
                type: 'warning'
            });
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('user');
        navigate('/login', { replace: true });
    };

    if (!user.token) return null;

    return (
        <div className="gaming-dashboard">
            <style>{`
                * { box-sizing: border-box; }
                body { margin: 0; font-family: Arial, sans-serif; }
                .gaming-dashboard { min-height: 100vh; background: #0f172a; color: white; }
                .navbar { background: #111827; padding: 20px 40px; display: flex; justify-content: space-between; align-items: center; }
                .navbar h2 { color: #38bdf8; margin: 0; }
                .navbar button { background: #ef4444; color: white; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; }
                .content { padding: 40px; }
                .welcome h1 { color: #38bdf8; }
                .welcome p { color: #94a3b8; }
                .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin: 30px 0; }
                .stat-card { background: #1e293b; padding: 25px; border-radius: 12px; }
                .stat-card h3 { color: #94a3b8; margin-top: 0; }
                .stat-card h2 { color: #38bdf8; font-size: 30px; margin-bottom: 0; }
                .section-title { margin: 40px 0 20px; }
                .games { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; }
                .game-card { background: #1e293b; border-radius: 12px; overflow: hidden; }
                .game-banner {
                    width: 100%;
                    height: 150px;
                    display: flex;
                    flex-direction: column;
                    justify-content: center;
                    align-items: center;
                    font-size: 48px;
                    font-weight: bold;
                }
                .game-details { padding: 18px; }
                .game-details h3 { color: #38bdf8; margin-top: 0; }
                .game-details p { color: #cbd5e1; margin: 6px 0; }
                .book-btn { width: 100%; padding: 12px; background: #2563eb; color: white; border: none; border-radius: 6px; cursor: pointer; margin-top: 10px; font-weight: bold; }
                .book-btn:hover { background: #1d4ed8; }
                .book-btn.booked { background: #16a34a; cursor: default; }
                .booking-list { background: #1e293b; padding: 25px; border-radius: 12px; margin-top: 30px; }
                .booking-item { padding: 15px; border-bottom: 1px solid #475569; display: flex; justify-content: space-between; }
                .success { color: #4ade80; margin-top: 20px; font-weight: bold; }
                .warning { color: #facc15; margin-top: 20px; font-weight: bold; }
                @media(max-width: 900px) { .games { grid-template-columns: repeat(2, 1fr); } }
                @media(max-width: 600px) {
                    .games, .stats { grid-template-columns: 1fr; }
                    .content { padding: 20px; }
                    .navbar { padding: 15px; }
                }
            `}</style>

            <nav className="navbar">
                <h2>🎮 GameZone</h2>
                <button onClick={handleLogout}>Logout</button>
            </nav>

            <div className="content">
                <div className="welcome">
                    <h1>Welcome, {user.name || 'Player'}!</h1>
                    <p>Book your favourite games and participate in tournaments.</p>
                </div>

                <div className="stats">
                    <div className="stat-card">
                        <h3>Available Games</h3>
                        <h2>{games.length}</h2>
                    </div>
                    <div className="stat-card">
                        <h3>My Bookings</h3>
                        <h2>{bookings.length}</h2>
                    </div>
                    <div className="stat-card">
                        <h3>Total Booking Fees</h3>
                        <h2>₹{bookings.reduce((total, game) => total + game.fee, 0)}</h2>
                    </div>
                </div>

                <h2 className="section-title">🎯 Available Games</h2>

                <div className="games">
                    {games.map((game) => {
                        const isBooked = bookings.some((b) => b.gameId === game.id);
                        return (
                            <div className="game-card" key={game.id}>
                                <div className="game-banner" style={{ background: game.banner }}>
                                    <span>{game.icon}</span>
                                </div>
                                <div className="game-details">
                                    <h3>{game.name}</h3>
                                    <p>{game.category}</p>
                                    <p>Entry Fee: ₹{game.fee}</p>
                                    <p>Prize Pool: {game.prize}</p>
                                    <button
                                        className={`book-btn ${isBooked ? 'booked' : ''}`}
                                        onClick={() => handleBooking(game)}
                                    >
                                        {isBooked ? '✓ Booked' : 'Book Now'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {message.text && (
                    <p className={message.type}>{message.text}</p>
                )}

                <div className="booking-list">
                    <h2>📋 My Bookings</h2>
                    {bookings.length === 0 ? (
                        <p>No bookings yet. Book your first game!</p>
                    ) : (
                        bookings.map((game) => (
                            <div className="booking-item" key={game._id || game.gameId}>
                                <span>{game.name}</span>
                                <span>₹{game.fee}</span>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}

export default Home;
