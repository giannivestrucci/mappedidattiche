# 🚀 GUIDA DEPLOY RENDER.COM - PROGETTO PRONTO

## ✅ QUESTO PROGETTO È GIÀ CONFIGURATO!

Tutte le modifiche necessarie sono già fatte:
- ✅ PORT modificato (10000)
- ✅ Server listen su 0.0.0.0
- ✅ render.yaml configurato
- ✅ .gitignore creato
- ✅ README.md aggiornato
- ✅ File non necessari rimossi

---

## 📋 DEPLOY IN 4 PASSI

### PASSO 1: Carica su GitHub (5 minuti)

#### Opzione A - Via Browser (Più Facile):

1. **Vai su** https://github.com
2. **Login** (oppure crea account)
3. Click **"+"** in alto → **"New repository"**
4. **Nome:** `mappedidattiche`
5. **Visibilità:** Privato (consigliato)
6. ✅ Spunta: **"Add a README file"**
7. Click **"Create repository"**

8. **Carica file:**
   - Click **"Add file"** → **"Upload files"**
   - **Trascina** TUTTA la cartella (o seleziona tutti i file)
   - ⚠️ Assicurati che ci siano:
     - server.js
     - package.json
     - render.yaml ⭐
     - .gitignore ⭐
     - README.md
     - public/ (cartella)
   - Message: "Initial commit"
   - Click **"Commit changes"**
   - **ATTENDI** caricamento (1-2 minuti)

#### Opzione B - Con GitHub Desktop (Più Veloce):

1. Scarica **GitHub Desktop**: https://desktop.github.com/
2. Installa e fai login
3. File → New Repository
4. Nome: `mappedidattiche`
5. Local Path: Scegli la cartella MappeDidattiche_Render
6. Click **"Create Repository"**
7. Click **"Publish repository"**
8. ✅ Fatto!

---

### PASSO 2: Deploy su Render (2 minuti)

1. **Vai su** https://render.com
2. Click **"Get Started"**
3. **Sign up with Google** (o GitHub/GitLab)
4. **Autorizza** con Google

5. **Nel Dashboard:**
   - Click **"New +"** in alto
   - Seleziona **"Web Service"**

6. **Collega GitHub:**
   - Click **"Connect account"** sotto GitHub
   - **Autorizza** Render
   - Seleziona repository **"mappedidattiche"**
   - Click **"Connect"**

7. **Configurazione Automatica:**
   Render legge `render.yaml` e configura tutto automaticamente!
   
   Verifica che vedi:
   ```
   Name: mappedidattiche
   Region: Frankfurt
   Branch: main
   Runtime: Node
   Build Command: npm install
   Start Command: npm start
   Plan: Free
   ```

8. **Environment Variables** (già configurate):
   ```
   NODE_ENV = production
   PORT = 10000
   JWT_SECRET = [auto-generato]
   ```

9. Click **"Create Web Service"**

---

### PASSO 3: Attendi Deploy (3-5 minuti)

Vedrai i log in tempo reale:
```
==> Building...
==> Installing dependencies...
==> npm install
==> Build successful!
==> Starting service...
==> Your service is live! 🎉
```

**URL finale:**
```
https://mappedidattiche.onrender.com
```
(o simile - Render ti mostra l'URL esatto)

---

### PASSO 4: Primo Accesso

1. **Apri l'URL** (da Render dashboard)
2. ⏳ **ATTENDI 30-60 secondi** (primo avvio)
3. **Login:**
   - Username: `admin`
   - Password: `admin123`
4. ✅ **FUNZIONA!**

---

## 🎯 DOPO IL DEPLOY

### Testa Tutte le Funzioni:

- [ ] Login funziona
- [ ] Cambio tema dark/light
- [ ] Crea nuova mappa
- [ ] Aggiungi nodi
- [ ] Carica immagine (drag & drop)
- [ ] Collega nodi
- [ ] Doppio click elimina collegamento
- [ ] Sintesi vocale
- [ ] Export PNG
- [ ] Condivisione (se hai 2+ account)

---

## 🔄 AGGIORNAMENTI FUTURI

Quando modifichi il codice:

### Via GitHub (browser):
1. Vai su GitHub → repository
2. Click file da modificare
3. Click matita ✏️ (Edit)
4. Modifica
5. Commit changes
6. ✅ **Render fa re-deploy automatico!**

### Via GitHub Desktop:
1. Modifica file sul PC
2. Apri GitHub Desktop
3. Vedi modifiche
4. Commit → Push
5. ✅ **Render fa re-deploy automatico!**

---

## 🆘 PROBLEMI COMUNI

### ❌ "Application failed to start"

**Controlla logs:**
- Dashboard Render → Tab "Logs"
- Cerca errori in rosso
- Copia e mandami

**Cause comuni:**
- Manca file `render.yaml` → Ricarica su GitHub
- Errore in `server.js` → Verifica sintassi
- Manca `package.json` → Ricarica

### ❌ "Service Unavailable" / 503

**Causa:** App dormiente (piano Free)

**Soluzione:**
- ⏳ ATTENDI 30-60 secondi
- L'app si risveglia automaticamente
- Poi funziona normale

### ❌ Upload immagini non salva

**Causa:** Render Free ha filesystem effimero

**Soluzione 1 - Disco Persistente (Gratis):**
1. Dashboard → Settings → Disks
2. Add Disk: `uploads`
3. Mount path: `/opt/render/project/src/public/uploads`
4. Size: 1GB
5. Save

**Soluzione 2 - Cloud Storage (Avanzato):**
- Usa Cloudinary o S3
- Richiede modifiche codice

### ❌ Database si svuota dopo deploy

**Causa:** SQLite su filesystem temporaneo

**Soluzione - Disco Persistente:**
1. Add Disk: `database`
2. Mount path: `/opt/render/project/src`
3. Size: 1GB (gratis)

---

## 💰 PIANO FREE - LIMITAZIONI

### ✅ Include:
- Deploy illimitati
- HTTPS automatico
- 750 ore/mese (31 giorni continui!)
- 512MB RAM
- Bandwidth illimitato

### ⚠️ Limitazioni:
- **Dorme dopo 15min** inattività
- **Riavvio lento** (30-60 sec)
- Filesystem temporaneo (usa Disks per persistenza)

### 💡 Upgrade a Starter ($7/mese):
- ✅ Sempre attivo (no sleep)
- ✅ Avvio istantaneo
- ✅ 512MB RAM
- ✅ Filesystem persistente

---

## 📊 MONITORAGGIO

Dashboard Render mostra:
- ✅ Status (Live/Building/Failed)
- ✅ Logs in tempo reale
- ✅ Metriche (CPU, RAM)
- ✅ Deploy history
- ✅ URL pubblico

---

## 🎓 DOMINIO PERSONALIZZATO (Opzionale)

Hai un dominio? (es: mappe.tuascuola.it)

1. Settings → **Custom Domain**
2. Add: `mappe.tuascuola.it`
3. Copia record DNS mostrato
4. Vai nel pannello dominio (Aruba/altro)
5. Aggiungi CNAME record:
   ```
   Name: mappe
   Value: [valore da Render]
   ```
6. Attendi propagazione (5-30 min)
7. ✅ HTTPS automatico!

---

## ✅ CHECKLIST FINALE

- [ ] Progetto caricato su GitHub
- [ ] File `render.yaml` presente
- [ ] File `.gitignore` presente
- [ ] Account Render creato
- [ ] GitHub collegato a Render
- [ ] Deploy completato
- [ ] URL funziona
- [ ] Login testato
- [ ] Upload immagini testato
- [ ] Tutto funziona!

---

## 🎉 COMPLIMENTI!

Hai deployato MappeDidattiche su Render.com!

**Il tuo URL:** https://mappedidattiche.onrender.com (o simile)

**Condividilo con:**
- Colleghi docenti
- Studenti
- Scuola

---

## 📞 SUPPORTO

Problemi durante deploy?
1. Fai screenshot
2. Copia errore da Logs
3. Mandamelo
4. Ti aiuto subito!

---

**Buon deploy! 🚀**

*Piano FREE perfetto per iniziare!*
*Upgrade quando serve (€7/mese)*
