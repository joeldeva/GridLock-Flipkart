# AstraFlow AI Frontend

This Vite/React frontend preserves the imported Stitch command-center design and connects it to the AstraFlow FastAPI backend.

## Setup

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

The frontend runs at `http://127.0.0.1:3000` by default. Configure the backend URL in `.env.local`:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Start FastAPI from the repository root before using the dashboard:

```powershell
uvicorn backend.app.main:app --reload
```

## Validation

```powershell
npm run lint
npm run build
```
