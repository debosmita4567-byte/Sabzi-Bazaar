# SabziBazar — Indian Vegetable & Fruit Shop E-Commerce + Voice POS

A full-stack Indian vegetable & fruit shop management and online ordering application featuring separate **Shopkeeper/Admin** and **Customer** dashboards, multilingual Voice POS (`English`, `বাংলা`, `हिन्दी`) powered by **Gemini AI + Web Audio/Speech**, **MongoDB Atlas**, **Firebase Auth & FCM**, **Cloudinary**, **Socket.IO**, **Recharts**, **jsPDF** invoicing, **Nodemailer**, and scheduled stock reminders via **node-cron**.

---

## Project Structure

- `frontend/` — React + Vite + Tailwind CSS application (`CustomerShop`, `AdminDashboard`, `VoicePOS`, `ProductDetailModal`, `AppRatingModal`, `ShopCheckupModal`)
- `backend/` — Node.js + Express + Socket.IO + Mongoose API server (`/api/auth`, `/api/products`, `/api/orders`, `/api/suppliers`, `/api/wastage`, `/api/analytics`, `/api/notifications`, `/api/payments`, `/api/voice`, `/api/reviews`)

---

## Setup Instructions

> **Security:** Never commit `.env` files or Firebase service account credentials. Always use `.env.example` as your template.

### 1. Backend Setup (`backend/`)
1. Copy `backend/.env.example` to `backend/.env` and fill in your credentials (`MONGODB_URI`, Firebase Admin credentials, Cloudinary keys, SMTP settings, `INITIAL_SHOPKEEPER_EMAIL`, and `GEMINI_API_KEY`).
2. Install dependencies and start the server:
   ```bash
   cd backend
   npm install
   npm start
   ```

### 2. Frontend Setup (`frontend/`)
1. Copy `frontend/.env.example` to `frontend/.env` and fill in your Firebase Web SDK keys, `VITE_API_URL`, and optional `VITE_FIREBASE_VAPID_KEY` / `VITE_GOOGLE_MAPS_API_KEY`.
2. Install dependencies and run the dev server:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

### 3. Run Both Services with Docker (`docker-compose.yml`)
1. Ensure `backend/.env` and `frontend/.env` are configured from their `.env.example` templates.
2. Build and start both containers together from the `voice-pos-app` root folder:
   ```bash
   docker compose --env-file frontend/.env up --build -d
   ```
3. Open **Frontend** at `http://localhost:5173/` and **Backend Health** at `http://localhost:5000/api/health`.
4. To stop the containers:
   ```bash
   docker compose down
   ```
