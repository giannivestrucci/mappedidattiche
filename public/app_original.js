// ============= STATE MANAGEMENT =============
let currentUser = null;
let authToken = null;
let currentMap = null;
let nodes = [];
let connections = [];
let selectedNode = null;
let connectMode = false;
let connectStart = null;
let draggedNode = null;
let dragOffset = { x: 0, y: 0 };
let ws = null;
let collaborators = new Map();
let currentTheme = 'dark';
let currentImageFile = null;

const API_BASE = window.location.origin;
const WS_BASE = API_BASE.replace('http', 'ws');

// ============= INITIALIZATION =============
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    setupLoginListeners();
    initTheme();
});

function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    setTheme(savedTheme);
}

function setTheme(theme) {
    currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
}

// ============= AUTHENTICATION =============
function checkAuth() {
    const token = localStorage.getItem('authToken');
    const user = localStorage.getItem('currentUser');
    
    if (token && user) {
        authToken = token;
        currentUser = JSON.parse(user);
        showMainApp();
    } else {
        showLoginScreen();
    }
}

function showLoginScreen() {
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('mainApp').classList.add('hidden');
}

function showMainApp() {
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('mainApp').classList.remove('hidden');
    
    document.getElementById('userFullName').textContent = currentUser.fullName;
    document.getElementById('userRole').textContent = currentUser.role === 'teacher' ? '👨‍🏫 Docente' : '👨‍🎓 Studente';
    
    if (currentUser.theme) {
        setTheme(currentUser.theme);
    }
    
    if (currentUser.role === 'teacher') {
        document.getElementById('teacherOptions').style.display = 'block';
    }
    
    setupMainAppListeners();
    loadMaps();
}

function setupLoginListeners() {
    document.querySelectorAll('.login-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.login-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            
            if (tab.dataset.tab === 'login') {
                document.getElementById('loginForm').classList.remove('hidden');
                document.getElementById('registerForm').classList.add('hidden');
            } else {
                document.getElementById('loginForm').classList.add('hidden');
                document.getElementById('registerForm').classList.remove('hidden');
            }
        });
    });

    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('loginUsername').value;
        const password = document.getElementById('loginPassword').value;
        
        try {
            const response = await fetch(`${API_BASE}/api/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                authToken = data.token;
                currentUser = data.user;
                localStorage.setItem('authToken', authToken);
                localStorage.setItem('currentUser', JSON.stringify(currentUser));
                showMainApp();
                showToast('Benvenuto!', 'success');
            } else {
                showToast(data.error, 'danger');
            }
        } catch (err) {
            showToast('Errore di connessione', 'danger');
        }
    });

    document.getElementById('registerForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = {
            fullName: document.getElementById('registerFullName').value,
            username: document.getElementById('registerUsername').value,
            email: document.getElementById('registerEmail').value,
            password: document.getElementById('registerPassword').value,
            role: document.getElementById('registerRole').value
        };
        
        try {
            const response = await fetch(`${API_BASE}/api/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });
            
            const data = await response.json();
            
            if (response.ok) {
                showToast('Registrazione completata!', 'success');
                document.querySelector('[data-tab="login"]').click();
                document.getElementById('loginUsername').value = formData.username;
            } else {
                showToast(data.error, 'danger');
            }
        } catch (err) {
            showToast('Errore di connessione', 'danger');
        }
    });
}

function setupMainAppListeners() {
    // Theme Toggle
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);
    
    // Logout
    document.getElementById('logoutBtn').addEventListener('click', () => {
        localStorage.clear();
        if (ws) ws.close();
        window.location.reload();
    });

    // Map Actions
    document.getElementById('newMapBtn').addEventListener('click', () => {
        document.getElementById('newMapModal').classList.add('active');
    });
    
    document.getElementById('templatesBtn').addEventListener('click', loadTemplates);
    
    // Edit Tools
    document.getElementById('addNodeBtn').addEventListener('click', addNode);
    document.getElementById('connectBtn').addEventListener('click', toggleConnectMode);
    document.getElementById('speakBtn').addEventListener('click', speakNode);
    
    // Map Actions
    document.getElementById('saveBtn').addEventListener('click', saveMap);
    document.getElementById('shareBtn').addEventListener('click', openShareModal);
    document.getElementById('exportBtn').addEventListener('click', exportPNG);
    
    // Modals
    document.getElementById('closeNodeModal').addEventListener('click', closeNodeModal);
    document.getElementById('closeNewMapModal').addEventListener('click', () => {
        document.getElementById('newMapModal').classList.remove('active');
    });
    document.getElementById('closeTemplatesModal').addEventListener('click', () => {
        document.getElementById('templatesModal').classList.remove('active');
    });
    document.getElementById('closeShareModal').addEventListener('click', () => {
        document.getElementById('shareModal').classList.remove('active');
    });
    
    // Forms
    document.getElementById('nodeForm').addEventListener('submit', saveNode);
    document.getElementById('newMapForm').addEventListener('submit', createMap);
    
    // Color Picker
    document.querySelectorAll('.color-option').forEach(option => {
        option.addEventListener('click', () => {
            document.querySelectorAll('.color-option').forEach(o => o.classList.remove('selected'));
            option.classList.add('selected');
        });
    });

    // Image Upload
    setupImageUpload();
}

async function toggleTheme() {
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    
    // Save to server
    try {
        await fetch(`${API_BASE}/api/user/theme`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ theme: newTheme })
        });
    } catch (err) {
        console.error('Error saving theme:', err);
    }
}

// ============= IMAGE UPLOAD =============
function setupImageUpload() {
    const uploadArea = document.getElementById('uploadArea');
    const imageInput = document.getElementById('imageInput');
    const imagePreview = document.getElementById('imagePreview');

    uploadArea.addEventListener('click', () => imageInput.click());
    
    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
    });
    
    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('dragover');
    });
    
    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
            handleImageSelect(file);
        }
    });
    
    imageInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            handleImageSelect(file);
        }
    });
}

function handleImageSelect(file) {
    currentImageFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
        const imagePreview = document.getElementById('imagePreview');
        imagePreview.innerHTML = `<img src="${e.target.result}" alt="Preview">`;
    };
    reader.readAsDataURL(file);
}

async function uploadImage() {
    if (!currentImageFile) return null;
    
    const formData = new FormData();
    formData.append('image', currentImageFile);
    
    try {
        const response = await fetch(`${API_BASE}/api/upload`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`
            },
            body: formData
        });
        
        const data = await response.json();
        if (response.ok) {
            return data.imageUrl;
        } else {
            throw new Error(data.error);
        }
    } catch (err) {
        showToast('Errore caricamento immagine', 'danger');
        return null;
    }
}

// ============= MAPS MANAGEMENT =============
async function loadMaps() {
    try {
        const response = await fetch(`${API_BASE}/api/maps`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        const maps = await response.json();
        const mapsList = document.getElementById('mapsList');
        
        if (maps.length === 0) {
            mapsList.innerHTML = '<li style="text-align: center; padding: 2rem; color: var(--text-tertiary);">Nessuna mappa</li>';
        } else {
            mapsList.innerHTML = maps.map(map => `
                <li class="map-item" data-map-id="${map.id}">
                    <div class="map-item-title">${map.title}</div>
                    <div class="map-item-meta">${new Date(map.created_at).toLocaleDateString('it-IT')}</div>
                </li>
            `).join('');
            
            document.querySelectorAll('.map-item').forEach(item => {
                item.addEventListener('click', () => loadMap(item.dataset.mapId));
            });
        }
    } catch (err) {
        showToast('Errore caricamento mappe', 'danger');
    }
}

async function loadTemplates() {
    try {
        const response = await fetch(`${API_BASE}/api/templates`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        const templates = await response.json();
        const templatesList = document.getElementById('templatesList');
        
        if (templates.length === 0) {
            templatesList.innerHTML = '<p style="text-align: center; padding: 2rem; color: var(--text-tertiary);">Nessun template</p>';
        } else {
            templatesList.innerHTML = templates.map(tpl => `
                <div style="padding: 1rem; background: var(--bg-tertiary); border-radius: 8px; margin-bottom: 0.75rem; display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <div style="font-weight: 600;">${tpl.title}</div>
                        <div style="font-size: 0.8rem; color: var(--text-tertiary);">${tpl.owner_name || 'Anonimo'}</div>
                    </div>
                    <button class="btn btn-primary" onclick="cloneTemplate(${tpl.id})">Clona</button>
                </div>
            `).join('');
        }
        
        document.getElementById('templatesModal').classList.add('active');
    } catch (err) {
        showToast('Errore caricamento template', 'danger');
    }
}

window.cloneTemplate = async function(templateId) {
    try {
        const response = await fetch(`${API_BASE}/api/maps/${templateId}/clone`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        const data = await response.json();
        if (response.ok) {
            document.getElementById('templatesModal').classList.remove('active');
            showToast('Template clonato!', 'success');
            loadMaps();
            loadMap(data.id);
        }
    } catch (err) {
        showToast('Errore clonazione', 'danger');
    }
};

async function createMap(e) {
    e.preventDefault();
    
    const mapData = {
        title: document.getElementById('newMapTitle').value,
        description: document.getElementById('newMapDesc').value,
        isPublic: document.getElementById('newMapPublic')?.checked || false,
        isTemplate: document.getElementById('newMapTemplate')?.checked || false
    };
    
    try {
        const response = await fetch(`${API_BASE}/api/maps`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(mapData)
        });
        
        const data = await response.json();
        if (response.ok) {
            document.getElementById('newMapModal').classList.remove('active');
            document.getElementById('newMapForm').reset();
            showToast('Mappa creata!', 'success');
            loadMaps();
            loadMap(data.id);
        }
    } catch (err) {
        showToast('Errore creazione mappa', 'danger');
    }
}

async function loadMap(mapId) {
    try {
        const response = await fetch(`${API_BASE}/api/maps/${mapId}`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        const map = await response.json();
        currentMap = map;
        nodes = map.data.nodes || [];
        connections = map.data.connections || [];
        
        document.querySelectorAll('.map-item').forEach(item => {
            item.classList.toggle('active', item.dataset.mapId == mapId);
        });
        
        document.getElementById('editTools').style.display = 'flex';
        document.getElementById('editDivider').style.display = 'block';
        document.getElementById('mapActions').style.display = 'flex';
        
        document.getElementById('canvas').innerHTML = '';
        nodes.forEach(node => renderNode(node));
        renderConnections();
        updateNodeCount();
        
        connectWebSocket();
        showToast('Mappa caricata', 'success');
    } catch (err) {
        showToast('Errore caricamento mappa', 'danger');
    }
}

async function saveMap() {
    if (!currentMap) return;
    
    try {
        await fetch(`${API_BASE}/api/maps/${currentMap.id}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                title: currentMap.title,
                description: currentMap.description,
                isPublic: currentMap.is_public,
                isTemplate: currentMap.is_template
            })
        });
        
        broadcastMapUpdate('update_all', { nodes, connections });
        showToast('Mappa salvata!', 'success');
    } catch (err) {
        showToast('Errore salvataggio', 'danger');
    }
}

// ============= NODE MANAGEMENT =============
function addNode() {
    const canvas = document.getElementById('canvas');
    const nodeId = 'node_' + Date.now();
    
    const node = {
        id: nodeId,
        title: 'Nuovo Concetto',
        content: '',
        color: '#6366f1',
        x: Math.random() * (canvas.offsetWidth - 200) + 50,
        y: Math.random() * (canvas.offsetHeight - 200) + 50,
        image: null,
        media: null
    };

    nodes.push(node);
    renderNode(node);
    updateNodeCount();
    broadcastMapUpdate('add_node', { node });
}

function renderNode(node) {
    const canvas = document.getElementById('canvas');
    const nodeEl = document.createElement('div');
    nodeEl.className = 'node';
    nodeEl.id = node.id;
    nodeEl.style.left = node.x + 'px';
    nodeEl.style.top = node.y + 'px';
    nodeEl.style.borderColor = node.color;

    let mediaHTML = '';
    if (node.image) {
        mediaHTML += `<div class="node-media"><img src="${node.image}" alt="Media"></div>`;
    }
    if (node.media) {
        mediaHTML += `<div class="node-media"><a href="${node.media}" target="_blank" class="node-media-link">🎬 Media</a></div>`;
    }

    nodeEl.innerHTML = `
        <div class="node-header">
            <div class="node-title">${node.title}</div>
            <div class="node-actions">
                <button class="node-btn" onclick="editNode('${node.id}')">✏️</button>
                <button class="node-btn" onclick="deleteNode('${node.id}')">🗑️</button>
            </div>
        </div>
        ${node.content ? `<div class="node-content">${node.content}</div>` : ''}
        ${mediaHTML}
    `;

    nodeEl.addEventListener('mousedown', (e) => {
        if (e.target.closest('.node-btn')) return;
        if (connectMode) {
            handleConnection(node.id);
        } else {
            startDrag(e, node.id);
        }
    });

    nodeEl.addEventListener('click', (e) => {
        if (!e.target.closest('.node-btn')) {
            selectNode(node.id);
        }
    });

    canvas.appendChild(nodeEl);
}

function startDrag(e, nodeId) {
    draggedNode = nodeId;
    const nodeEl = document.getElementById(nodeId);
    const rect = nodeEl.getBoundingClientRect();
    const canvasRect = document.getElementById('canvas').getBoundingClientRect();
    
    dragOffset.x = e.clientX - rect.left;
    dragOffset.y = e.clientY - rect.top;

    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', stopDrag);
}

function onDrag(e) {
    if (!draggedNode) return;
    
    const canvas = document.getElementById('canvas');
    const nodeEl = document.getElementById(draggedNode);
    const canvasRect = canvas.getBoundingClientRect();
    
    let x = e.clientX - canvasRect.left - dragOffset.x;
    let y = e.clientY - canvasRect.top - dragOffset.y;

    x = Math.max(0, Math.min(x, canvas.offsetWidth - nodeEl.offsetWidth));
    y = Math.max(0, Math.min(y, canvas.offsetHeight - nodeEl.offsetHeight));

    nodeEl.style.left = x + 'px';
    nodeEl.style.top = y + 'px';

    const node = nodes.find(n => n.id === draggedNode);
    if (node) {
        node.x = x;
        node.y = y;
    }

    renderConnections();
}

function stopDrag() {
    if (draggedNode) {
        const node = nodes.find(n => n.id === draggedNode);
        if (node) {
            broadcastMapUpdate('update_node', { node });
        }
    }
    
    draggedNode = null;
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', stopDrag);
}

function selectNode(nodeId) {
    document.querySelectorAll('.node').forEach(n => n.classList.remove('selected'));
    const nodeEl = document.getElementById(nodeId);
    if (nodeEl) {
        nodeEl.classList.add('selected');
        selectedNode = nodeId;
    }
}

window.editNode = function(nodeId) {
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;

    document.getElementById('nodeTitle').value = node.title;
    document.getElementById('nodeContent').value = node.content || '';
    document.getElementById('nodeMedia').value = node.media || '';
    
    // Clear image preview
    document.getElementById('imagePreview').innerHTML = '';
    currentImageFile = null;
    
    // Show existing image if any
    if (node.image) {
        document.getElementById('imagePreview').innerHTML = `<img src="${node.image}" alt="Current">`;
    }

    document.querySelectorAll('.color-option').forEach(option => {
        option.classList.toggle('selected', option.dataset.color === node.color);
    });

    selectedNode = nodeId;
    document.getElementById('nodeModal').classList.add('active');
};

async function saveNode(e) {
    e.preventDefault();
    
    const node = nodes.find(n => n.id === selectedNode);
    if (!node) return;

    node.title = document.getElementById('nodeTitle').value;
    node.content = document.getElementById('nodeContent').value;
    node.media = document.getElementById('nodeMedia').value || null;
    
    const selectedColor = document.querySelector('.color-option.selected');
    if (selectedColor) {
        node.color = selectedColor.dataset.color;
    }
    
    // Upload image if new one selected
    if (currentImageFile) {
        const imageUrl = await uploadImage();
        if (imageUrl) {
            node.image = imageUrl;
        }
    }

    const nodeEl = document.getElementById(selectedNode);
    if (nodeEl) nodeEl.remove();
    renderNode(node);

    broadcastMapUpdate('update_node', { node });
    closeNodeModal();
    showToast('Nodo aggiornato!', 'success');
}

function closeNodeModal() {
    document.getElementById('nodeModal').classList.remove('active');
    document.getElementById('imagePreview').innerHTML = '';
    currentImageFile = null;
}

window.deleteNode = function(nodeId) {
    if (!confirm('Eliminare questo nodo?')) return;

    nodes = nodes.filter(n => n.id !== nodeId);
    connections = connections.filter(c => c.from !== nodeId && c.to !== nodeId);

    const nodeEl = document.getElementById(nodeId);
    if (nodeEl) nodeEl.remove();

    renderConnections();
    updateNodeCount();
    broadcastMapUpdate('delete_node', { nodeId });
};

// ============= CONNECTIONS =============
function toggleConnectMode() {
    connectMode = !connectMode;
    connectStart = null;
    const btn = document.getElementById('connectBtn');
    
    if (connectMode) {
        btn.style.background = 'var(--success)';
        btn.style.color = 'white';
        showToast('Modalità collegamento attiva');
    } else {
        btn.style.background = 'var(--bg-tertiary)';
        btn.style.color = 'var(--text-primary)';
    }
}

function handleConnection(nodeId) {
    if (!connectStart) {
        connectStart = nodeId;
        selectNode(nodeId);
    } else {
        if (connectStart !== nodeId) {
            const exists = connections.find(
                c => (c.from === connectStart && c.to === nodeId) ||
                     (c.from === nodeId && c.to === connectStart)
            );

            if (!exists) {
                const connection = { from: connectStart, to: nodeId };
                connections.push(connection);
                renderConnections();
                updateNodeCount();
                broadcastMapUpdate('add_connection', { connection });
                showToast('Collegamento creato!', 'success');
            }
        }
        
        connectStart = null;
        connectMode = false;
        document.getElementById('connectBtn').style.background = 'var(--bg-tertiary)';
        document.getElementById('connectBtn').style.color = 'var(--text-primary)';
        document.querySelectorAll('.node').forEach(n => n.classList.remove('selected'));
    }
}

function renderConnections() {
    const svg = document.getElementById('svg');
    svg.innerHTML = '';

    connections.forEach(conn => {
        const fromNode = document.getElementById(conn.from);
        const toNode = document.getElementById(conn.to);

        if (!fromNode || !toNode) return;

        const fromRect = fromNode.getBoundingClientRect();
        const toRect = toNode.getBoundingClientRect();
        const canvasRect = document.getElementById('canvas').getBoundingClientRect();

        const x1 = fromRect.left - canvasRect.left + fromRect.width / 2;
        const y1 = fromRect.top - canvasRect.top + fromRect.height / 2;
        const x2 = toRect.left - canvasRect.left + toRect.width / 2;
        const y2 = toRect.top - canvasRect.top + toRect.height / 2;

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const d = `M ${x1} ${y1} Q ${(x1 + x2) / 2} ${(y1 + y2) / 2} ${x2} ${y2}`;
        path.setAttribute('d', d);
        path.setAttribute('class', 'connection-line');
        svg.appendChild(path);

        const angle = Math.atan2(y2 - y1, x2 - x1);
        const arrowSize = 8;
        const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        const points = [
            [x2, y2],
            [x2 - arrowSize * Math.cos(angle - Math.PI / 6), y2 - arrowSize * Math.sin(angle - Math.PI / 6)],
            [x2 - arrowSize * Math.cos(angle + Math.PI / 6), y2 - arrowSize * Math.sin(angle + Math.PI / 6)]
        ];
        arrow.setAttribute('points', points.map(p => p.join(',')).join(' '));
        arrow.setAttribute('class', 'connection-arrow');
        svg.appendChild(arrow);
    });
}

// ============= TEXT TO SPEECH =============
function speakNode() {
    if (!selectedNode) {
        showToast('Seleziona un nodo', 'warning');
        return;
    }

    const node = nodes.find(n => n.id === selectedNode);
    if (!node) return;

    if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance();
        utterance.text = `${node.title}. ${node.content || ''}`;
        utterance.lang = 'it-IT';
        utterance.rate = 0.9;
        
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
        
        showToast('🔊 Lettura in corso...', 'success');
    } else {
        showToast('Sintesi vocale non supportata', 'warning');
    }
}

// ============= WEBSOCKET =============
function connectWebSocket() {
    if (ws) ws.close();
    
    ws = new WebSocket(WS_BASE);
    
    ws.onopen = () => {
        document.getElementById('statusText').textContent = 'Connesso';
        document.getElementById('statusDot').classList.remove('disconnected');
        
        ws.send(JSON.stringify({
            type: 'join_map',
            userId: currentUser.id,
            mapId: currentMap.id
        }));
    };
    
    ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        handleWebSocketMessage(message);
    };
    
    ws.onclose = () => {
        document.getElementById('statusText').textContent = 'Disconnesso';
        document.getElementById('statusDot').classList.add('disconnected');
        
        setTimeout(() => {
            if (currentMap) connectWebSocket();
        }, 3000);
    };
}

function handleWebSocketMessage(message) {
    switch (message.type) {
        case 'user_joined':
            collaborators.set(message.userId, message);
            updateCollaboratorsPanel();
            break;
            
        case 'user_left':
            collaborators.delete(message.userId);
            updateCollaboratorsPanel();
            break;
            
        case 'map_update':
            handleRemoteMapUpdate(message);
            break;
    }
}

function updateCollaboratorsPanel() {
    if (collaborators.size === 0) {
        document.getElementById('collaboratorsPanel').classList.add('hidden');
        return;
    }
    
    document.getElementById('collaboratorsPanel').classList.remove('hidden');
    const list = document.getElementById('collaboratorsList');
    
    list.innerHTML = Array.from(collaborators.values()).map(c => `
        <div class="collaborator-item">
            <div class="collaborator-status"></div>
            <div>${c.fullName}</div>
        </div>
    `).join('');
}

function handleRemoteMapUpdate(message) {
    const { payload } = message;
    
    if (payload.action === 'add_node') {
        nodes.push(payload.node);
        renderNode(payload.node);
    } else if (payload.action === 'update_node') {
        const index = nodes.findIndex(n => n.id === payload.node.id);
        if (index !== -1) {
            nodes[index] = payload.node;
            const nodeEl = document.getElementById(payload.node.id);
            if (nodeEl) nodeEl.remove();
            renderNode(payload.node);
        }
    } else if (payload.action === 'delete_node') {
        nodes = nodes.filter(n => n.id !== payload.nodeId);
        const nodeEl = document.getElementById(payload.nodeId);
        if (nodeEl) nodeEl.remove();
        connections = connections.filter(c => c.from !== payload.nodeId && c.to !== payload.nodeId);
    } else if (payload.action === 'update_all') {
        nodes = payload.nodes;
        connections = payload.connections;
        document.getElementById('canvas').innerHTML = '';
        nodes.forEach(node => renderNode(node));
    }
    
    renderConnections();
    updateNodeCount();
}

function broadcastMapUpdate(action, data) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
            type: 'map_update',
            userId: currentUser.id,
            mapId: currentMap.id,
            payload: { action, ...data }
        }));
    }
}

// ============= SHARE =============
async function openShareModal() {
    if (!currentMap) return;
    
    try {
        const response = await fetch(`${API_BASE}/api/users`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        const users = await response.json();
        const usersList = document.getElementById('usersList');
        
        usersList.innerHTML = users.map(user => `
            <div style="padding: 1rem; background: var(--bg-tertiary); border-radius: 8px; margin-bottom: 0.75rem; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <div style="font-weight: 600;">${user.full_name}</div>
                    <div style="font-size: 0.8rem; color: var(--text-tertiary);">@${user.username}</div>
                </div>
                <button class="btn btn-primary" onclick="shareWith('${user.username}')">Condividi</button>
            </div>
        `).join('');
        
        document.getElementById('shareModal').classList.add('active');
    } catch (err) {
        showToast('Errore caricamento utenti', 'danger');
    }
}

window.shareWith = async function(username) {
    try {
        const response = await fetch(`${API_BASE}/api/maps/${currentMap.id}/share`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, permission: 'edit' })
        });
        
        if (response.ok) {
            document.getElementById('shareModal').classList.remove('active');
            showToast('Mappa condivisa!', 'success');
        }
    } catch (err) {
        showToast('Errore condivisione', 'danger');
    }
};

// ============= EXPORT =============
async function exportPNG() {
    showToast('Esportazione in corso...', 'warning');
    
    if (!window.html2canvas) {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
        document.head.appendChild(script);
        script.onload = () => performExport();
    } else {
        performExport();
    }
}

async function performExport() {
    try {
        const canvas = document.getElementById('canvas');
        const canvasImage = await html2canvas(canvas, {
            backgroundColor: currentTheme === 'dark' ? '#0a0e27' : '#ffffff',
            scale: 2
        });
        
        const link = document.createElement('a');
        link.download = `${currentMap.title}_${Date.now()}.png`;
        link.href = canvasImage.toDataURL();
        link.click();
        
        showToast('PNG esportato!', 'success');
    } catch (err) {
        showToast('Errore esportazione', 'danger');
    }
}

// ============= UTILITIES =============
function updateNodeCount() {
    document.getElementById('nodeCount').textContent = 
        `Nodi: ${nodes.length} | Collegamenti: ${connections.length}`;
}

function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    
    document.body.appendChild(toast);
    
    setTimeout(() => toast.remove(), 3000);
}

window.addEventListener('resize', () => {
    if (currentMap) renderConnections();
});
