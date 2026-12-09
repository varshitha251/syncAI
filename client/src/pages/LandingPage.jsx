import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  Cpu,
  Route,
  Truck,
  PackageCheck,
  CloudRain,
  Activity,
  ArrowRight,
  CheckCircle2,
  Mail,
  MapPin,
  Layers,
} from 'lucide-react';

const AGENTS_LIST = [
  { name: 'Coordinator Agent', desc: 'Orchestrates shared LangGraph workflow state, resolves conflicts, and enforces human approval.' },
  { name: 'Weather Monitoring Agent', desc: 'Evaluates OpenWeatherMap storm, wind, and rainfall risk indicators.' },
  { name: 'Emergency Analysis Agent', desc: 'Calculates transparent 0–100 priority scores and essential supply demand.' },
  { name: 'Supplier & Inventory Agent', desc: 'Matches nearby depots, splits large orders across suppliers, and flags shortages.' },
  { name: 'Route Optimisation Agent', desc: 'Scores hazard-avoiding corridors via OpenRouteService & Dijkstra simulation.' },
  { name: 'Vehicle Allocation Agent', desc: 'Pairs available fleet capacity and GPS proximity with relief dispatches.' },
  { name: 'Relief Order Agent', desc: 'Builds atomic order proposals without duplicates and tracks fulfilment.' },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Navbar */}
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-emerald-500/20">
              RS
            </div>
            <div>
              <span className="font-bold tracking-tight text-white text-lg">RescueSync AI</span>
              <span className="hidden sm:inline-block ml-2 text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Multi-Agent Command
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
            <a href="#features" className="hover:text-white transition">Features</a>
            <a href="#how-it-works" className="hover:text-white transition">How It Works</a>
            <a href="#architecture" className="hover:text-white transition">Multi-Agent AI</a>
            <a href="#about" className="hover:text-white transition">About Us</a>
            <a href="#contact" className="hover:text-white transition">Contact</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-200 hover:text-white hover:bg-slate-800 transition"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition"
            >
              Register
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/80">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(16,185,129,0.16),transparent_45%),radial-gradient(circle_at_bottom_left,_rgba(6,182,212,0.12),transparent_45%)]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 lg:py-28 relative">
          <div className="max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-700 text-xs font-medium text-emerald-300">
              <Activity className="w-3.5 h-3.5" />
              Intelligent Coordination. Faster Relief. Safer Communities.
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight">
              RescueSync AI
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-300 to-sky-400 text-2xl sm:text-3xl lg:text-4xl mt-2 font-bold">
                Multi-Agent Emergency Response & Intelligent Supply Chain Coordination
              </span>
            </h1>

            <p className="text-slate-300 text-base sm:text-lg leading-relaxed max-w-2xl">
              An AI-powered disaster relief command platform uniting weather intelligence, real-time hazard mapping,
              supplier warehouse inventory, fleet GPS tracking, and a 7-agent LangGraph + Gemini workflow to deliver
              essential supplies faster during floods, cyclones, and supply chain disruptions.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/20"
              >
                Get Started <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-semibold text-sm hover:bg-slate-800 transition"
              >
                Join as Supplier or Driver
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="mb-10">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">Platform Capabilities</p>
          <h2 className="text-3xl font-bold text-white mt-1">Built for Coordinated Disaster Logistics</h2>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: Cpu,
              title: '7-Agent LangGraph Collaboration',
              desc: 'Specialised Python agents execute in parallel and sequence with Gemini reasoning and human-in-the-loop approval.',
            },
            {
              icon: CloudRain,
              title: 'Live Weather Risk Monitoring',
              desc: 'Tracks rainfall, wind gusts, and forecasts via OpenWeatherMap with automatic rule-based risk advisories.',
            },
            {
              icon: Route,
              title: 'Hazard-Aware Route Optimisation',
              desc: 'Avoids flooded polygons and blocked roads using OpenRouteService and Dijkstra road network simulation.',
            },
            {
              icon: PackageCheck,
              title: 'Atomic Inventory & Multi-Supplier Split',
              desc: 'Prevents negative stock or double-booking with atomic reservations across distributed warehouses.',
            },
            {
              icon: Truck,
              title: 'Real-Time Fleet Telemetry (Socket.IO)',
              desc: 'Live driver GPS or clearly labelled simulated movement with instant roadblock replanning alerts.',
            },
            {
              icon: ShieldAlert,
              title: 'Transparent Priority Scoring',
              desc: 'Configurable 0–100 emergency triage weights combining severity, population, shortage, weather, and access.',
            },
          ].map((f) => (
            <div key={f.title} className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-emerald-500/40 transition">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-4">
                <f.icon className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white">{f.title}</h3>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How the System Works & Supply Coordination */}
      <section id="how-it-works" className="bg-slate-900/50 border-y border-slate-800/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid lg:grid-cols-2 gap-10 items-start">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-cyan-400">How RescueSync AI Works</p>
              <h2 className="text-3xl font-bold text-white mt-1">From Incident Report to Verified Delivery</h2>
              <div className="mt-6 space-y-4">
                {[
                  ['1. Incident & Hazard Mapping', 'Coordinators log floods, cyclones, or disruptions with affected population, hazard polygons, and roadblocks.'],
                  ['2. Multi-Agent AI Orchestration', 'LangGraph runs Weather, Emergency Analysis, Supplier Matching, Route Optimisation, and Vehicle Allocation agents.'],
                  ['3. Human Coordinator Approval', 'Proposed relief orders require coordinator sign-off before stock is atomically reserved and drivers dispatched.'],
                  ['4. Live Fulfillment & Replanning', 'Suppliers pack orders and drivers stream GPS locations; any roadblock triggers immediate route recalculation.'],
                ].map(([title, body]) => (
                  <div key={title} className="flex gap-3 p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-bold text-white text-sm">{title}</h4>
                      <p className="text-xs text-slate-400 mt-1">{body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
              <div className="flex items-center gap-2 text-cyan-300 text-xs font-bold uppercase tracking-wider">
                <Layers className="w-4 h-4" /> Emergency Supply Chain Coordination
              </div>
              <h3 className="text-xl font-bold text-white">Three Role Dashboards, One Synchronized Truth</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Every action taken by a Supplier updating warehouse stock, a Driver reporting a submerged causeway, or an
                Emergency Coordinator approving an AI relief plan updates MongoDB Atlas and broadcasts over Socket.IO in real time.
              </p>
              <div className="grid sm:grid-cols-3 gap-3 pt-2">
                <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                  <p className="text-xs font-bold text-emerald-400">Admin / Coordinator</p>
                  <p className="text-xs text-slate-400 mt-1">Command center, AI control, hazard map, order approval & simulation.</p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                  <p className="text-xs font-bold text-cyan-400">Supplier Portal</p>
                  <p className="text-xs text-slate-400 mt-1">Manage 11 supply categories, stock alerts & order packing.</p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                  <p className="text-xs font-bold text-purple-400">Driver App</p>
                  <p className="text-xs text-slate-400 mt-1">Mobile-ready routes, live/simulated GPS & roadblock reporting.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Agent Architecture Overview */}
      <section id="architecture" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">LangGraph + Gemini Architecture</p>
          <h2 className="text-3xl font-bold text-white mt-1">Seven Collaborative AI Agents</h2>
          <p className="text-sm text-slate-400 mt-2 max-w-2xl">
            Deterministic algorithms enforce inventory limits, vehicle capacities, and hazard avoidance, while Google Gemini
            synthesizes transparent explanations and operational summaries.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {AGENTS_LIST.map((a, idx) => (
            <div key={a.name} className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[11px] font-bold text-cyan-400">AGENT 0{idx + 1}</span>
              <h3 className="font-bold text-white text-sm mt-1">{a.name}</h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{a.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Benefits + About Us + Contact */}
      <section id="about" className="bg-slate-900/40 border-t border-slate-800/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid md:grid-cols-2 gap-10">
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">Benefits & About Us</p>
            <h2 className="text-2xl font-bold text-white">Academic Innovation in Disaster Relief Logistics</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Developed as a second-year B.Tech CSE-AIML engineering project, RescueSync AI demonstrates how multi-agent
              state graphs, geospatial routing, and full-stack web engineering reduce supply bottlenecks, eliminate
              duplicate allocations, and improve situational awareness during critical emergencies.
            </p>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Zero-fabrication decision support with full audit logs</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Built-in Hyderabad Flood & Coastal Cyclone simulation scenarios</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Free-tier friendly stack (React, Express, MongoDB Atlas, FastAPI, LangGraph)</li>
            </ul>
          </div>

          <div id="contact" className="p-6 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-400">Contact & Project Desk</p>
            <h3 className="text-xl font-bold text-white">Get in Touch</h3>
            <div className="space-y-3 text-sm text-slate-300">
              <p className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-emerald-400" /> rescuesync.ai.project@example.edu
              </p>
              <p className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-emerald-400" /> Department of CSE (AI & ML), Academic Innovation Lab
              </p>
            </div>
            <div className="pt-2">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition"
              >
                Launch Command Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-500">
        RescueSync AI — Intelligent Coordination. Faster Relief. Safer Communities. | Academic CSE-AIML Project
      </footer>
    </div>
  );
}
