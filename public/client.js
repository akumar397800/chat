// DOM Elements
const elements = {
    roomSetup: document.getElementById('room-setup'),
    roomLinkSection: document.getElementById('room-link-section'),
    chatRoom: document.getElementById('chat-room'),
    createRoomBtn: document.getElementById('create-room-btn'),
    joinRoomBtn: document.getElementById('join-room-btn'),
    roomIdInput: document.getElementById('room-id-input'),
    shareLink: document.getElementById('share-link'),
    copyLinkBtn: document.getElementById('copy-link-btn'),
    currentRoomId: document.getElementById('current-room-id'),
    messages: document.getElementById('messages'),
    messageInput: document.getElementById('message-input'),
    sendMessageBtn: document.getElementById('send-message-btn'),
    startVoiceBtn: document.getElementById('start-voice-btn'),
    stopVoiceBtn: document.getElementById('stop-voice-btn'),
    voiceStatus: document.getElementById('voice-status'),
    connectionStatus: document.getElementById('connection-status'),
    errorMessage: document.getElementById('error-message')
};

// Global variables
let socket;
let currentRoomId;
let localStream;
let peerConnection;
const configuration = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

// Initialize app
function init() {
    connectSocket();
    setupEventListeners();
    checkUrlForRoomId();
}

// Socket.io connection
function connectSocket() {
    socket = io();

    socket.on('connect', () => {
        console.log('Connected to server');
        updateConnectionStatus('connected');
    });

    socket.on('disconnect', () => {
        console.log('Disconnected from server');
        updateConnectionStatus('disconnected');
    });

    socket.on('room-created', (roomId) => {
        currentRoomId = roomId;
        showRoomLink(roomId);
        showChatRoom(roomId);
    });

    socket.on('room-joined', (roomId) => {
        currentRoomId = roomId;
        showChatRoom(roomId);
    });

    socket.on('user-joined', (userId) => {
        addSystemMessage('A friend joined the chat!');
    });

    socket.on('receive-message', (data) => {
        addMessage(data.user, data.message, data.timestamp, false);
    });

    socket.on('webrtc-offer', async (data) => {
        if (!peerConnection) await createPeerConnection();
        
        await peerConnection.setRemoteDescription(data.offer);
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        
        socket.emit('webrtc-answer', {
            answer: answer,
            roomId: currentRoomId
        });
    });

    socket.on('webrtc-answer', async (data) => {
        await peerConnection.setRemoteDescription(data.answer);
    });

    socket.on('webrtc-ice-candidate', async (data) => {
        if (peerConnection) {
            await peerConnection.addIceCandidate(data.candidate);
        }
    });

    socket.on('error', (message) => {
        showError(message);
    });
}

// Event listeners
function setupEventListeners() {
    elements.createRoomBtn.addEventListener('click', createRoom);
    elements.joinRoomBtn.addEventListener('click', joinRoom);
    elements.copyLinkBtn.addEventListener('click', copyShareLink);
    elements.sendMessageBtn.addEventListener('click', sendMessage);
    elements.messageInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });
    elements.startVoiceBtn.addEventListener('click', startVoiceChat);
    elements.stopVoiceBtn.addEventListener('click', stopVoiceChat);
}

// Room management
function createRoom() {
    const roomId = generateRoomId();
    socket.emit('create-room', roomId);
}

function joinRoom() {
    const roomId = elements.roomIdInput.value.trim();
    if (!roomId) {
        showError('Please enter a room ID');
        return;
    }
    socket.emit('join-room', roomId);
}

function generateRoomId() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// UI functions
function showRoomLink(roomId) {
    const shareLink = `${window.location.origin}?room=${roomId}`;
    elements.shareLink.value = shareLink;
    elements.roomLinkSection.classList.remove('hidden');
}

function showChatRoom(roomId) {
    elements.roomSetup.classList.add('hidden');
    elements.roomLinkSection.classList.add('hidden');
    elements.chatRoom.classList.remove('hidden');
    elements.currentRoomId.textContent = roomId;
    elements.messageInput.focus();
}

function updateConnectionStatus(status) {
    const statusElement = elements.connectionStatus;
    if (status === 'connected') {
        statusElement.textContent = '● Connected';
        statusElement.className = 'status-connected';
    } else {
        statusElement.textContent = '● Disconnected';
        statusElement.className = 'status-disconnected';
        statusElement.style.color = '#f44336';
    }
}

// Message functions
function sendMessage() {
    const message = elements.messageInput.value.trim();
    if (!message || !currentRoomId) return;

    const timestamp = new Date().toLocaleTimeString();
    
    // Emit to server
    socket.emit('send-message', {
        roomId: currentRoomId,
        user: 'You',
        message: message,
        timestamp: timestamp
    });

    // Add to UI
    addMessage('You', message, timestamp, true);
    
    // Clear input
    elements.messageInput.value = '';
}

function addMessage(user, message, timestamp, isOwn) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwn ? 'own' : 'other'}`;
    
    messageDiv.innerHTML = `
        <div class="message-content">${message}</div>
        <div class="message-info">${user} • ${timestamp}</div>
    `;
    
    elements.messages.appendChild(messageDiv);
    elements.messages.scrollTop = elements.messages.scrollHeight;
}

function addSystemMessage(message) {
    const systemDiv = document.createElement('div');
    systemDiv.className = 'message system';
    systemDiv.style.cssText = `
        align-self: center;
        background: #ffeb3b;
        color: #333;
        font-style: italic;
        text-align: center;
        max-width: fit-content;
    `;
    systemDiv.textContent = message;
    elements.messages.appendChild(systemDiv);
    elements.messages.scrollTop = elements.messages.scrollHeight;
}

// Voice chat functions
async function startVoiceChat() {
    try {
        localStream = await navigator.mediaDevices.getUserMedia({ 
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
            } 
        });
        
        await createPeerConnection();
        
        // Create and send offer
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);
        
        socket.emit('webrtc-offer', {
            offer: offer,
            roomId: currentRoomId
        });
        
        // Update UI
        elements.startVoiceBtn.classList.add('hidden');
        elements.stopVoiceBtn.classList.remove('hidden');
        elements.voiceStatus.classList.remove('hidden');
        
    } catch (error) {
        console.error('Error starting voice chat:', error);
        showError('Could not access microphone. Please check permissions.');
    }
}

async function stopVoiceChat() {
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
    }
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    
    // Update UI
    elements.startVoiceBtn.classList.remove('hidden');
    elements.stopVoiceBtn.classList.add('hidden');
    elements.voiceStatus.classList.add('hidden');
}

async function createPeerConnection() {
    peerConnection = new RTCPeerConnection(configuration);
    
    // Add local stream
    localStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStream);
    });
    
    // Handle incoming stream
    peerConnection.ontrack = (event) => {
        const audio = document.createElement('audio');
        audio.srcObject = event.streams[0];
        audio.autoplay = true;
        audio.controls = false;
        audio.style.display = 'none';
        document.body.appendChild(audio);
    };
    
    // ICE candidate handling
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('webrtc-ice-candidate', {
                candidate: event.candidate,
                roomId: currentRoomId
            });
        }
    };
    
    peerConnection.onconnectionstatechange = () => {
        console.log('Connection state:', peerConnection.connectionState);
    };
}

// Utility functions
function copyShareLink() {
    elements.shareLink.select();
    document.execCommand('copy');
    elements.copyLinkBtn.textContent = 'Copied!';
    setTimeout(() => {
        elements.copyLinkBtn.textContent = 'Copy';
    }, 2000);
}

function checkUrlForRoomId() {
    const urlParams = new URLSearchParams(window.location.search);
    const roomId = urlParams.get('room');
    if (roomId) {
        elements.roomIdInput.value = roomId;
        joinRoom();
    }
}

function showError(message) {
    elements.errorMessage.textContent = message;
    elements.errorMessage.classList.remove('hidden');
    setTimeout(() => {
        elements.errorMessage.classList.add('hidden');
    }, 5000);
}

// Initialize app when page loads
document.addEventListener('DOMContentLoaded', init);