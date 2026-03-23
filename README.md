# 🎓 MappeDidattiche V2

Sistema completo per mappe concettuali collaborative per scuole italiane.

## ✨ Caratteristiche

- 🖼️ Upload immagini con drag & drop
- 🌓 Modalità Dark/Light
- 🤝 Collaborazione real-time (WebSocket)
- 🔊 Sintesi vocale italiana
- 📋 Template per docenti
- 📤 Condivisione mappe
- 📷 Export PNG
- 🔐 Autenticazione sicura (JWT + bcrypt)

## 🚀 Deploy su Render.com

Questo progetto è configurato per il deploy automatico su Render.com.

### Deploy Rapido:

1. **Fork o clona** questo repository
2. Vai su [Render.com](https://render.com)
3. Crea **New Web Service**
4. Collega questo repository
5. Render rileverà automaticamente `render.yaml`
6. Click **Create Web Service**
7. ✅ Deploy automatico!

### Configurazione Automatica:

Il file `render.yaml` configura automaticamente:
- Runtime: Node.js
- Build: `npm install`
- Start: `npm start`
- Environment: Production
- Port: 10000
- JWT Secret: Generato automaticamente

## 👥 Account Demo

**Docente:**
- Username: `admin`
- Password: `admin123`

**Studente:**
- Username: `studente1`
- Password: `student123`

## 🔧 Sviluppo Locale

```bash
# Installa dipendenze
npm install

# Avvia server
npm start

# Apri browser
http://localhost:3000
```

## 📦 Tecnologie

- **Backend:** Node.js, Express, WebSocket, SQLite
- **Frontend:** HTML5, CSS3, JavaScript ES6+
- **Librerie:** Multer, JWT, bcrypt, KaTeX

## 📝 Licenza

MIT - Libero per uso educativo

---

**Sviluppato per le scuole italiane** 🇮🇹
