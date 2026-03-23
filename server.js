const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Create uploads directory
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer configuration for image uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'img-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif|webp/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Solo immagini sono permesse (jpg, png, gif, webp)'));
        }
    }
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));

// JWT Secret
const JWT_SECRET = process.env.JWT_SECRET || 'mappedidattiche_secret_key_change_in_production';

// Database Setup
const db = new sqlite3.Database('./mappedidattiche.db', (err) => {
    if (err) {
        console.error('Errore connessione database:', err);
    } else {
        console.log('✅ Database connesso');
        initDatabase();
    }
});

// Initialize Database Tables
function initDatabase() {
    db.serialize(() => {
        // Users table
        db.run(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('student', 'teacher')),
                full_name TEXT,
                theme TEXT DEFAULT 'dark',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Maps table
        db.run(`
            CREATE TABLE IF NOT EXISTS maps (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                description TEXT,
                owner_id INTEGER NOT NULL,
                is_public BOOLEAN DEFAULT 0,
                is_template BOOLEAN DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (owner_id) REFERENCES users(id)
            )
        `);

        // Map data table
        db.run(`
            CREATE TABLE IF NOT EXISTS map_data (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                map_id INTEGER NOT NULL,
                data TEXT NOT NULL,
                version INTEGER DEFAULT 1,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE
            )
        `);

        // Shared maps
        db.run(`
            CREATE TABLE IF NOT EXISTS map_shares (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                map_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                permission TEXT CHECK(permission IN ('view', 'edit')) DEFAULT 'view',
                shared_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                UNIQUE(map_id, user_id)
            )
        `);

        // Activity log
        db.run(`
            CREATE TABLE IF NOT EXISTS activity_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                map_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                details TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        `);

        // Create default accounts
        const defaultPassword = bcrypt.hashSync('admin123', 10);
        db.run(`
            INSERT OR IGNORE INTO users (username, password, email, role, full_name)
            VALUES ('admin', ?, 'admin@scuola.it', 'teacher', 'Amministratore')
        `, [defaultPassword]);

        const studentPassword = bcrypt.hashSync('student123', 10);
        db.run(`
            INSERT OR IGNORE INTO users (username, password, email, role, full_name)
            VALUES ('studente1', ?, 'studente1@scuola.it', 'student', 'Mario Rossi')
        `, [studentPassword]);

        console.log('✅ Database inizializzato');
    });
}

// WebSocket Management
const clients = new Map();
const mapSessions = new Map();

wss.on('connection', (ws, req) => {
    console.log('🔌 Nuova connessione WebSocket');

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            handleWebSocketMessage(ws, data);
        } catch (err) {
            console.error('Errore parsing WebSocket:', err);
        }
    });

    ws.on('close', () => {
        for (const [userId, client] of clients.entries()) {
            if (client === ws) {
                clients.delete(userId);
                for (const [mapId, users] of mapSessions.entries()) {
                    users.delete(userId);
                    if (users.size === 0) {
                        mapSessions.delete(mapId);
                    } else {
                        broadcastToMap(mapId, { type: 'user_left', userId: userId });
                    }
                }
                break;
            }
        }
    });
});

function handleWebSocketMessage(ws, data) {
    const { type, userId, mapId, payload } = data;

    switch (type) {
        case 'join_map':
            clients.set(userId, ws);
            if (!mapSessions.has(mapId)) {
                mapSessions.set(mapId, new Set());
            }
            mapSessions.get(mapId).add(userId);
            
            db.get('SELECT username, full_name, role FROM users WHERE id = ?', [userId], (err, user) => {
                if (user) {
                    broadcastToMap(mapId, {
                        type: 'user_joined',
                        userId: userId,
                        username: user.username,
                        fullName: user.full_name,
                        role: user.role
                    }, userId);
                }
            });
            break;

        case 'map_update':
            broadcastToMap(mapId, {
                type: 'map_update',
                userId: userId,
                payload: payload
            }, userId);
            saveMapData(mapId, payload);
            break;

        case 'cursor_move':
            broadcastToMap(mapId, {
                type: 'cursor_move',
                userId: userId,
                x: payload.x,
                y: payload.y
            }, userId);
            break;

        case 'node_lock':
            broadcastToMap(mapId, {
                type: 'node_lock',
                userId: userId,
                nodeId: payload.nodeId
            }, userId);
            break;

        case 'node_unlock':
            broadcastToMap(mapId, {
                type: 'node_unlock',
                userId: userId,
                nodeId: payload.nodeId
            }, userId);
            break;
    }
}

function broadcastToMap(mapId, message, excludeUserId = null) {
    const users = mapSessions.get(mapId);
    if (!users) return;

    const messageStr = JSON.stringify(message);
    for (const userId of users) {
        if (userId !== excludeUserId) {
            const client = clients.get(userId);
            if (client && client.readyState === WebSocket.OPEN) {
                client.send(messageStr);
            }
        }
    }
}

function saveMapData(mapId, data) {
    const dataStr = JSON.stringify(data);
    db.run(`
        INSERT INTO map_data (map_id, data, version)
        VALUES (?, ?, (SELECT COALESCE(MAX(version), 0) + 1 FROM map_data WHERE map_id = ?))
    `, [mapId, dataStr, mapId]);
}

// Authentication Middleware
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Token mancante' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Token non valido' });
        }
        req.user = user;
        next();
    });
}

// ============= API ROUTES =============

// Register
app.post('/api/register', async (req, res) => {
    const { username, password, email, role, fullName } = req.body;

    if (!username || !password || !email || !role) {
        return res.status(400).json({ error: 'Campi obbligatori mancanti' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        db.run(
            'INSERT INTO users (username, password, email, role, full_name) VALUES (?, ?, ?, ?, ?)',
            [username, hashedPassword, email, role, fullName || username],
            function(err) {
                if (err) {
                    if (err.message.includes('UNIQUE')) {
                        return res.status(400).json({ error: 'Username o email già esistente' });
                    }
                    return res.status(500).json({ error: 'Errore durante la registrazione' });
                }
                res.json({ message: 'Registrazione completata', userId: this.lastID });
            }
        );
    } catch (err) {
        res.status(500).json({ error: 'Errore server' });
    }
});

// Login
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;

    db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
        if (err || !user) {
            return res.status(401).json({ error: 'Credenziali non valide' });
        }

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Credenziali non valide' });
        }

        const token = jwt.sign(
            { id: user.id, username: user.username, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                fullName: user.full_name,
                theme: user.theme || 'dark'
            }
        });
    });
});

// Update user theme
app.put('/api/user/theme', authenticateToken, (req, res) => {
    const { theme } = req.body;
    
    if (!['light', 'dark'].includes(theme)) {
        return res.status(400).json({ error: 'Tema non valido' });
    }

    db.run('UPDATE users SET theme = ? WHERE id = ?', [theme, req.user.id], (err) => {
        if (err) {
            return res.status(500).json({ error: 'Errore aggiornamento tema' });
        }
        res.json({ message: 'Tema aggiornato', theme });
    });
});

// Upload image
app.post('/api/upload', authenticateToken, upload.single('image'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'Nessuna immagine caricata' });
    }

    const imageUrl = `/uploads/${req.file.filename}`;
    res.json({ imageUrl });
});

// Create map
app.post('/api/maps', authenticateToken, (req, res) => {
    const { title, description, isPublic, isTemplate } = req.body;

    db.run(
        'INSERT INTO maps (title, description, owner_id, is_public, is_template) VALUES (?, ?, ?, ?, ?)',
        [title, description || '', req.user.id, isPublic ? 1 : 0, isTemplate ? 1 : 0],
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Errore creazione mappa' });
            }

            const initialData = { nodes: [], connections: [] };
            db.run('INSERT INTO map_data (map_id, data) VALUES (?, ?)', [this.lastID, JSON.stringify(initialData)]);

            res.json({
                id: this.lastID,
                title,
                description,
                ownerId: req.user.id,
                isPublic: isPublic ? 1 : 0,
                isTemplate: isTemplate ? 1 : 0
            });
        }
    );
});

// Get user's maps
app.get('/api/maps', authenticateToken, (req, res) => {
    const query = `
        SELECT m.*, u.username as owner_username, u.full_name as owner_name
        FROM maps m
        LEFT JOIN users u ON m.owner_id = u.id
        WHERE m.owner_id = ? OR m.id IN (SELECT map_id FROM map_shares WHERE user_id = ?)
        ORDER BY m.updated_at DESC
    `;

    db.all(query, [req.user.id, req.user.id], (err, maps) => {
        if (err) {
            return res.status(500).json({ error: 'Errore recupero mappe' });
        }
        res.json(maps);
    });
});

// Get templates
app.get('/api/templates', authenticateToken, (req, res) => {
    db.all(
        `SELECT m.*, u.full_name as owner_name 
         FROM maps m 
         LEFT JOIN users u ON m.owner_id = u.id
         WHERE m.is_template = 1 AND (m.is_public = 1 OR m.owner_id = ?)
         ORDER BY m.created_at DESC`,
        [req.user.id],
        (err, templates) => {
            if (err) {
                return res.status(500).json({ error: 'Errore recupero template' });
            }
            res.json(templates);
        }
    );
});

// Get specific map
app.get('/api/maps/:id', authenticateToken, (req, res) => {
    const mapId = req.params.id;

    const accessQuery = `
        SELECT m.*, u.username as owner_username, u.full_name as owner_name
        FROM maps m
        LEFT JOIN users u ON m.owner_id = u.id
        WHERE m.id = ? AND (m.owner_id = ? OR m.is_public = 1 OR 
              m.id IN (SELECT map_id FROM map_shares WHERE user_id = ?))
    `;

    db.get(accessQuery, [mapId, req.user.id, req.user.id], (err, map) => {
        if (err || !map) {
            return res.status(404).json({ error: 'Mappa non trovata' });
        }

        db.get('SELECT data FROM map_data WHERE map_id = ? ORDER BY version DESC LIMIT 1',
            [mapId], (err, data) => {
                res.json({
                    ...map,
                    data: data ? JSON.parse(data.data) : { nodes: [], connections: [] }
                });
            }
        );
    });
});

// Update map
app.put('/api/maps/:id', authenticateToken, (req, res) => {
    const mapId = req.params.id;
    const { title, description, isPublic, isTemplate } = req.body;

    db.get('SELECT owner_id FROM maps WHERE id = ?', [mapId], (err, map) => {
        if (err || !map || map.owner_id !== req.user.id) {
            return res.status(403).json({ error: 'Permesso negato' });
        }

        db.run(
            'UPDATE maps SET title = ?, description = ?, is_public = ?, is_template = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [title, description, isPublic ? 1 : 0, isTemplate ? 1 : 0, mapId],
            (err) => {
                if (err) {
                    return res.status(500).json({ error: 'Errore aggiornamento' });
                }
                res.json({ message: 'Mappa aggiornata' });
            }
        );
    });
});

// Delete map
app.delete('/api/maps/:id', authenticateToken, (req, res) => {
    const mapId = req.params.id;

    db.get('SELECT owner_id FROM maps WHERE id = ?', [mapId], (err, map) => {
        if (err || !map || map.owner_id !== req.user.id) {
            return res.status(403).json({ error: 'Permesso negato' });
        }

        db.run('DELETE FROM maps WHERE id = ?', [mapId], (err) => {
            if (err) {
                return res.status(500).json({ error: 'Errore eliminazione' });
            }
            res.json({ message: 'Mappa eliminata' });
        });
    });
});

// Share map
app.post('/api/maps/:id/share', authenticateToken, (req, res) => {
    const mapId = req.params.id;
    const { username, permission } = req.body;

    db.get('SELECT owner_id FROM maps WHERE id = ?', [mapId], (err, map) => {
        if (err || !map || map.owner_id !== req.user.id) {
            return res.status(403).json({ error: 'Permesso negato' });
        }

        db.get('SELECT id FROM users WHERE username = ?', [username], (err, targetUser) => {
            if (err || !targetUser) {
                return res.status(404).json({ error: 'Utente non trovato' });
            }

            db.run(
                'INSERT OR REPLACE INTO map_shares (map_id, user_id, permission) VALUES (?, ?, ?)',
                [mapId, targetUser.id, permission],
                (err) => {
                    if (err) {
                        return res.status(500).json({ error: 'Errore condivisione' });
                    }
                    res.json({ message: 'Mappa condivisa' });
                }
            );
        });
    });
});

// Get users (for teachers)
app.get('/api/users', authenticateToken, (req, res) => {
    if (req.user.role !== 'teacher') {
        return res.status(403).json({ error: 'Permesso negato' });
    }

    db.all(
        'SELECT id, username, full_name, email, role FROM users WHERE id != ? ORDER BY full_name',
        [req.user.id],
        (err, users) => {
            if (err) {
                return res.status(500).json({ error: 'Errore recupero utenti' });
            }
            res.json(users);
        }
    );
});

// Clone template
app.post('/api/maps/:id/clone', authenticateToken, (req, res) => {
    const templateId = req.params.id;

    db.get('SELECT * FROM maps WHERE id = ? AND is_template = 1', [templateId], (err, template) => {
        if (err || !template) {
            return res.status(404).json({ error: 'Template non trovato' });
        }

        db.get('SELECT data FROM map_data WHERE map_id = ? ORDER BY version DESC LIMIT 1',
            [templateId], (err, data) => {
                const newTitle = `${template.title} - Copia`;
                db.run(
                    'INSERT INTO maps (title, description, owner_id) VALUES (?, ?, ?)',
                    [newTitle, template.description, req.user.id],
                    function(err) {
                        if (err) {
                            return res.status(500).json({ error: 'Errore clonazione' });
                        }

                        const newMapId = this.lastID;
                        db.run('INSERT INTO map_data (map_id, data) VALUES (?, ?)',
                            [newMapId, data ? data.data : JSON.stringify({ nodes: [], connections: [] })]);

                        res.json({ id: newMapId, title: newTitle });
                    }
                );
            }
        );
    });
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', connections: clients.size, maps: mapSessions.size });
});

// Start Server
const PORT = process.env.PORT || 10000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║          🎓 MappeDidattiche Server Avviato! 🎓           ║
║                                                            ║
║  Server:     http://localhost:${PORT}                        ║
║                                                            ║
║  👨‍🏫 Docente:  admin    | admin123                         ║
║  👨‍🎓 Studente: studente1 | student123                      ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
    `);
});

process.on('SIGTERM', () => {
    server.close(() => {
        db.close();
        process.exit(0);
    });
});
