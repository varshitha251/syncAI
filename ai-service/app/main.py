import json
import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .graph import RESCUE_GRAPH
from .schemas import ChatRequest, WorkflowRunRequest
from .tools import call_gemini_reasoning

load_dotenv()

app = FastAPI(title="RescueSync AI Multi-Agent Service", version="1.0.0")

origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5000").split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

AGENT_ORDER = [
    "coordinator",
    "weather",
    "emergency_analysis",
    "supplier_inventory",
    "route_optimisation",
    "vehicle_allocation",
    "relief_order",
]


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "RescueSync AI LangGraph FastAPI Service",
        "geminiConfigured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
    }


@app.post("/api/workflow/run")
def run_workflow(req: WorkflowRunRequest):
    initial_state = {
        "workflowId": req.workflowId,
        "emergency": req.emergency.model_dump(),
        "weather": req.weather,
        "inventory": [i.model_dump() for i in req.inventory],
        "vehicles": [v.model_dump() for v in req.vehicles],
        "settings": req.settings,
        "existingActiveOrderCount": req.existingActiveOrderCount,
        "weatherAssessment": {},
        "emergencyPriority": {},
        "requiredSupplies": [],
        "supplierRecommendations": [],
        "shortages": [],
        "routeRecommendations": [],
        "vehicleRecommendations": [],
        "proposedOrders": [],
        "agentCards": {},
        "logs": [],
        "finalResponsePlan": "",
        "aiExplanation": "",
        "haltedReason": "",
    }

    final_state = RESCUE_GRAPH.invoke(initial_state)

    cards_dict = final_state.get("agentCards", {})
    ordered_cards = []
    for key in AGENT_ORDER:
        if key in cards_dict:
            ordered_cards.append(cards_dict[key])
        else:
            ordered_cards.append(
                {
                    "agentKey": key,
                    "agentName": key.replace("_", " ").title(),
                    "responsibility": "Workflow stage skipped due to conditional branch.",
                    "status": "Waiting",
                    "currentTask": "Skipped",
                    "lastExecutedAt": None,
                    "durationMs": 0,
                    "resultSummary": "Skipped because no matching supplier stock was available.",
                    "error": "",
                }
            )

    return {
        "workflowId": req.workflowId,
        "agents": ordered_cards,
        "weatherAssessment": final_state.get("weatherAssessment"),
        "emergencyPriority": final_state.get("emergencyPriority"),
        "requiredSupplies": final_state.get("requiredSupplies", []),
        "supplierRecommendations": final_state.get("supplierRecommendations", []),
        "routeRecommendations": final_state.get("routeRecommendations", []),
        "vehicleRecommendations": final_state.get("vehicleRecommendations", []),
        "proposedOrders": final_state.get("proposedOrders", []),
        "logs": final_state.get("logs", []),
        "finalResponsePlan": final_state.get("finalResponsePlan", ""),
        "aiExplanation": final_state.get("aiExplanation", ""),
    }


@app.post("/api/assistant/chat")
def coordinator_assistant(req: ChatRequest):
    q = req.question.strip()
    ctx = req.context or {}
    emergencies = ctx.get("emergencies", [])
    vehicles = ctx.get("vehicles", [])
    inventory = ctx.get("inventory", [])
    orders = ctx.get("orders", [])

    prompt = (
        "You are RescueSync AI Coordinator Assistant. Answer the coordinator's question strictly using ONLY the JSON database snapshot below. "
        "If the answer is not in the data, explicitly say that information is unavailable in current records. "
        "Never invent records and never claim to execute dispatches or database changes.\n\n"
        f"DATABASE SNAPSHOT:\n{json.dumps(ctx, indent=2)[:9000]}\n\n"
        f"COORDINATOR QUESTION: {q}"
    )
    gemini_answer, used_gemini = call_gemini_reasoning(prompt)
    if used_gemini:
        return {"answer": gemini_answer, "source": "Google Gemini (DB-Grounded)"}

    # Deterministic DB-grounded fallback when GEMINI_API_KEY is not configured
    ql = q.lower()
    if "highest" in ql or "priority" in ql:
        if not emergencies:
            ans = "No emergencies are currently recorded in the database."
        else:
            top = max(emergencies, key=lambda e: e.get("priorityScore", 0))
            ans = f"Highest priority emergency: {top['emergencyId']} — {top['title']} (Score: {top['priorityScore']}/100, Severity: {top['severity']}, Location: {top['location']})."
    elif "vehicle" in ql:
        avail = [v for v in vehicles if v.get("availability") and v.get("status") == "Available"]
        ans = f"There are {len(avail)} available vehicles out of {len(vehicles)} total registered vehicles: " + (
            ", ".join(f"{v['vehicleNumber']} ({v['vehicleType']}, {v['maxCapacityKg']} kg)" for v in avail) or "None available"
        )
    elif "water" in ql or "supplier" in ql or "insufficient" in ql or "low" in ql:
        water = [i for i in inventory if "water" in i.get("category", "").lower() or "water" in i.get("productName", "").lower()]
        low = [i for i in inventory if i.get("availabilityStatus") in ("Low Stock", "Out of Stock")]
        ans = (
            f"Drinking water stock entries ({len(water)}): "
            + ("; ".join(f"{w['supplier']} has {w['availableQuantity']} {w['unit']} ({w['productName']})" for w in water) or "None")
            + f". Low/Out-of-stock items ({len(low)}): "
            + (", ".join(f"{l['productName']} ({l['availableQuantity']} {l['unit']})" for l in low) or "None")
        )
    elif "pending" in ql or "order" in ql:
        pend = [o for o in orders if o.get("status") in ("AI Proposed", "Pending Approval", "Approved", "In Transit")]
        ans = f"Active/Pending relief orders ({len(pend)}): " + (
            "; ".join(f"{o['orderId']} ({o['status']}, {o['totalAllocatedQty']} units)" for o in pend) or "None"
        )
    else:
        ans = (
            f"Operations Summary (DB-Grounded): {len(emergencies)} emergencies recorded, "
            f"{len([v for v in vehicles if v.get('availability')])} vehicles available, "
            f"{len(inventory)} inventory records, and {len(orders)} relief orders. "
            "(Set GEMINI_API_KEY in ai-service/.env for natural-language Gemini reasoning.)"
        )

    return {"answer": ans, "source": "Deterministic DB Query (Gemini API Key Not Set)"}
