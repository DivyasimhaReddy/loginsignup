import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.PROD
  ? 'https://financetracker.world'
  : 'http://localhost:5000';

export const socket = io(SOCKET_URL, {
  transports: ['websocket', 'polling'],
  withCredentials: true,
});
