Community for student founders built using [EJS](https://ejs.co/) and [Node.js](https://nodejs.org/en) project bootstrapped with [`npm init`](https://docs.npmjs.com/cli/v8/commands/npm-init).

## Getting Started

First, run the development server:

```bash
npm run dev

```

Open [http://localhost:8000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `index.js`. The page auto-updates as you edit the file.




## Getting Started

### 1. Install dependencies

```bash
# Backend (repo root)
npm install

# Frontend (web/)
cd web && npm install
```

### 2. Environment variables

Copy `.env.example` to `.env` and fill in your values (`MONGO_URI`, `JWT_SECRET`, etc.):

```bash
cp .env.example .env
```

### 3. Run the development servers

Run the backend and frontend in separate terminals:

```bash
# Terminal 1 — Backend API (default port 8000)
npm run dev
```

```bash
# Terminal 2 — Web app (React Router dev server)
cd web && npm run dev
```

### 4. Production

```bash
# Backend
npm start

# Frontend
cd web && npm run build && npm start
```

### 5. Useful scripts

```bash
# Backend (repo root)
npm run test          # Architecture, views, validation, and integration tests
npm run test:unit     # Vitest unit tests
npm run lint          # ESLint
npm run typecheck     # TypeScript check
npm run seed          # Seed database

# Frontend (web/)
cd web && npm run test       # Vitest unit tests
cd web && npm run lint       # ESLint
cd web && npm run typecheck  # React Router typegen + tsc
```
