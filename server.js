const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// Store active rooms
const rooms = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    // Create new room
    socket.on('create-room', (roomId) => {
        socket.join(roomId);
        rooms.set(roomId, { 
            users: [socket.id],
            created: new Date()
        });
        socket.emit('room-created', roomId);
        console.log(`Room created: ${roomId}`);
    });

    // Join existing room
    socket.on('join-room', (roomId) => {
        if (!rooms.has(roomId)) {
            socket.emit('error', 'Room does not exist');
            return;
        }

        socket.join(roomId);
        const room = rooms.get(roomId);
        room.users.push(socket.id);
        
        socket.emit('room-joined', roomId);
        socket.to(roomId).emit('user-joined', socket.id);
        
        console.log(`User ${socket.id} joined room: ${roomId}`);
    });

    // Handle chat messages
    socket.on('send-message', (data) => {
        socket.to(data.roomId).emit('receive-message', {
            user: data.user,
            message: data.message,
            timestamp: data.timestamp
        });
    });

    // WebRTC signaling
    socket.on('webrtc-offer', (data) => {
        socket.to(data.roomId).emit('webrtc-offer', {
            offer: data.offer,
            from: socket.id
        });
    });

    socket.on('webrtc-answer', (data) => {
        socket.to(data.roomId).emit('webrtc-answer', {
            answer: data.answer,
            from: socket.id
        });
    });

    socket.on('webrtc-ice-candidate', (data) => {
        socket.to(data.roomId).emit('webrtc-ice-candidate', {
            candidate: data.candidate,
            from: socket.id
        });
    });

    // Handle user disconnect
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        // Clean up empty rooms
        for (let [roomId, room] of rooms.entries()) {
            room.users = room.users.filter(userId => userId !== socket.id);
            if (room.users.length === 0) {
                rooms.delete(roomId);
                console.log(`Room deleted: ${roomId}`);
            }
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser`);
});