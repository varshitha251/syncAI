# RescueSync AI

**Intelligent Coordination. Faster Relief. Safer Communities.**

A full-stack, multi-agent emergency response and intelligent supply chain coordination platform built with React, Node.js/Express, MongoDB Atlas (Mongoose), Socket.IO, Python FastAPI, LangGraph, Google Gemini API, Leaflet/OpenStreetMap, OpenWeatherMap, and OpenRouteService.

## Architecture

- **Frontend (`client/`)**: React + Vite + Tailwind CSS + React Router + Axios + Leaflet + Recharts + Socket.IO Client.
- **Backend (`server/`)**: Node.js + Express + Mongoose + JWT/bcrypt + Socket.IO + OpenWeatherMap & OpenRouteService + Dijkstra fallback.
- **AI Service (`ai-service/`)**: Python + FastAPI + LangGraph 7-agent state graph + Google Gemini reasoning + Pydantic models.

## 7 Specialized AI Agents (LangGraph)

1. **Coordinator Agent**: Orchestrates workflow state, resolves conflicts, enforces human-in-the-loop approval.
2. **Weather Monitoring Agent**: Evaluates OpenWeatherMap storm, rainfall, and wind advisories.
3. **Emergency Analysis Agent**: Computes transparent 0–100 priority scores and essential demand estimates.
4. **Supplier & Inventory Agent**: Matches nearby warehouses, splits large orders across suppliers, and flags shortages.
5. **Route Optimisation Agent**: Calculates hazard-avoiding routes using OpenRouteService and Dijkstra simulation.
6. **Vehicle Tracking & Allocation Agent**: Pairs available fleet vehicles matching capacity and warehouse proximity.
7. **Relief Order Management Agent**: Proposes atomic relief orders without duplicates for coordinator sign-off.

## Local Setup

### 1. AI Service (Python FastAPI + LangGraph)
```bash
cd ai-service
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Backend (Express + Mongoose + Socket.IO)
```bash
cd server
npm install
npm run dev
```
> If `MONGODB_URI` is left blank in `server/.env`, the server automatically starts a local `mongodb-memory-server` instance and seeds demo accounts and Hyderabad/Coastal AP data. For production or Atlas, set `MONGODB_URI` in `server/.env`.

### 3. Frontend (React + Vite)
```bash
cd client
npm install
npm run dev
```

## Seeded Demo Accounts

- **Admin / Coordinator**: `admin@rescuesync.ai` / `Admin@123`
- **Supplier 1 (Hyderabad)**: `supplier1@rescuesync.ai` / `Password@123`
- **Supplier 2 (Visakhapatnam)**: `supplier2@rescuesync.ai` / `Password@123`
- **Driver 1**: `driver1@rescuesync.ai` / `Password@123`
- **Driver 2**: `driver2@rescuesync.ai` / `Password@123`
