
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

function Home() {

    const navigate = useNavigate();

    const [bookings, setBookings] = useState([]);
    const [message, setMessage] = useState('');

    const games = [
        {
            id: 1,
            name: 'BGMI Tournament',
            category: 'Battle Royale',
            fee: 100,
            prize: '₹10,000',
            image: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=600'
        },
        {
            id: 2,
            name: 'Free Fire',
            category: 'Battle Royale',
            fee: 50,
            prize: '₹5,000',
            image: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=600'
        },
        {
            id: 3,
            name: 'Valorant',
            category: 'FPS Gaming',
            fee: 150,
            prize: '₹15,000',
            image: 'https://images.unsplash.com/photo-1547394765-185e1e68f34e?w=600'
        },
        {
            id: 4,
            name: 'Minecraft',
            category: 'Adventure',
            fee: 80,
            prize: '₹3,000',
            image: 'https://images.unsplash.com/photo-1607513746994-51f730a44832?w=600'
        }
    ];

    const handleBooking = (game) => {

        const alreadyBooked = bookings.some(
            (booking) => booking.id === game.id
        );

        if (alreadyBooked) {
            setMessage('You have already booked this game!');
            return;
        }

        setBookings([...bookings, game]);
        setMessage(game.name + ' booked successfully!');
    };

    const handleLogout = () => {
        navigate('/login');
    };

    return (
        <div className="gaming-dashboard">

            <style>{`
                * {
                    box-sizing: border-box;
                }

                body {
                    margin: 0;
                    font-family: Arial, sans-serif;
                }

                .gaming-dashboard {
                    min-height: 100vh;
                    background: #0f172a;
                    color: white;
                }

                .navbar {
                    background: #111827;
                    padding: 20px 40px;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }

                .navbar h2 {
                    color: #38bdf8;
                }

                .navbar button {
                    background: #ef4444;
                    color: white;
                    border: none;
                    padding: 10px 20px;
                    border-radius: 6px;
                    cursor: pointer;
                }

                .content {
                    padding: 40px;
                }

                .welcome h1 {
                    color: #38bdf8;
                }

                .welcome p {
                    color: #94a3b8;
                }

                .stats {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 20px;
                    margin: 30px 0;
                }

                .stat-card {
                    background: #1e293b;
                    padding: 25px;
                    border-radius: 12px;
                }

                .stat-card h3 {
                    color: #94a3b8;
                }

                .stat-card h2 {
                    color: #38bdf8;
                    font-size: 30px;
                }

                .section-title {
                    margin: 40px 0 20px;
                }

                .games {
                    display: grid;
                    grid-template-columns: repeat(4, 1fr);
                    gap: 20px;
                }

                .game-card {
                    background: #1e293b;
                    border-radius: 12px;
                    overflow: hidden;
                }

                .game-card img {
                    width: 100%;
                    height: 180px;
                    object-fit: cover;
                }

                .game-details {
                    padding: 18px;
                }

                .game-details h3 {
                    color: #38bdf8;
                }

                .game-details p {
                    color: #cbd5e1;
                }

                .book-btn {
                    width: 100%;
                    padding: 12px;
                    background: #2563eb;
                    color: white;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                    margin-top: 10px;
                }

                .book-btn:hover {
                    background: #1d4ed8;
                }

                .booking-list {
                    background: #1e293b;
                    padding: 25px;
                    border-radius: 12px;
                    margin-top: 30px;
                }

                .booking-item {
                    padding: 15px;
                    border-bottom: 1px solid #475569;
                    display: flex;
                    justify-content: space-between;
                }

                .success {
                    color: #4ade80;
                    margin-top: 20px;
                }

                @media(max-width: 900px) {
                    .games {
                        grid-template-columns: repeat(2, 1fr);
                    }
                }

                @media(max-width: 600px) {
                    .games, .stats {
                        grid-template-columns: 1fr;
                    }

                    .content {
                        padding: 20px;
                    }

                    .navbar {
                        padding: 15px;
                    }
                }
            `}</style>

            <nav className="navbar">
                <h2>🎮 GameZone</h2>
                <button onClick={handleLogout}>Logout</button>
            </nav>

            <div className="content">

                <div className="welcome">
                    <h1>Welcome, Divyasimha!</h1>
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
                        <h2>₹{bookings.reduce(
                            (total, game) => total + game.fee, 0
                        )}</h2>
                    </div>

                </div>

                <h2 className="section-title">
                    🎯 Available Games
                </h2>

                <div className="games">

                    {games.map((game) => (

                        <div className="game-card" key={game.id}>

                            <img src={game.image} alt={game.name} />

                            <div className="game-details">

                                <h3>{game.name}</h3>

                                <p>{game.category}</p>

                                <p>Entry Fee: ₹{game.fee}</p>

                                <p>Prize Pool: {game.prize}</p>

                                <button
                                    className="book-btn"
                                    onClick={() => handleBooking(game)}
                                >
                                    Book Now
                                </button>

                            </div>

                        </div>

                    ))}

                </div>

                {message && (
                    <p className="success">{message}</p>
                )}

                <div className="booking-list">

                    <h2>📋 My Bookings</h2>

                    {bookings.length === 0 ? (

                        <p>No bookings yet. Book your first game!</p>

                    ) : (

                        bookings.map((game) => (

                            <div className="booking-item" key={game.id}>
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
