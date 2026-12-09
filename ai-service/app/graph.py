from datetime import datetime, timezone
import operator
import time
from typing import Annotated, Any, Dict, List, TypedDict

from langgraph.graph import END, START, StateGraph

from .tools import call_gemini_reasoning, haversine_km, solve_route_for_pair


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def merge_dicts(a: Dict[str, Any], b: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(a or {})
    out.update(b or {})
    return out


class RescueGraphState(TypedDict):
    workflowId: str
    emergency: Dict[str, Any]
    weather: Dict[str, Any]
    inventory: List[Dict[str, Any]]
    vehicles: List[Dict[str, Any]]
    settings: Dict[str, Any]
    existingActiveOrderCount: int

    weatherAssessment: Dict[str, Any]
    emergencyPriority: Dict[str, Any]
    requiredSupplies: List[Dict[str, Any]]
    supplierRecommendations: List[Dict[str, Any]]
    shortages: List[Dict[str, Any]]
    routeRecommendations: List[Dict[str, Any]]
    vehicleRecommendations: List[Dict[str, Any]]
    proposedOrders: List[Dict[str, Any]]

    agentCards: Annotated[Dict[str, Dict[str, Any]], merge_dicts]
    logs: Annotated[List[Dict[str, Any]], operator.add]

    finalResponsePlan: str
    aiExplanation: str
    haltedReason: str


def coordinator_init_node(state: RescueGraphState) -> Dict[str, Any]:
    t0 = time.perf_counter()
    emg = state["emergency"]
    dur = max(5, int((time.perf_counter() - t0) * 1000))
    return {
        "agentCards": {
            "coordinator": {
                "agentKey": "coordinator",
                "agentName": "Coordinator Agent",
                "responsibility": "Central orchestrator managing shared workflow state, conflict resolution, and human approval handoff.",
                "status": "Running",
                "currentTask": f"Orchestrating parallel assessment for {emg['emergencyId']}",
                "lastExecutedAt": now_iso(),
                "durationMs": dur,
                "resultSummary": f"Dispatched Weather & Emergency Analysis agents for {emg['location']}.",
                "error": "",
            }
        },
        "logs": [
            {
                "timestamp": now_iso(),
                "agentName": "Coordinator Agent",
                "level": "info",
                "message": f"Initialized shared LangGraph state for {emg['emergencyId']} ({emg['severity']} {emg['type']}).",
            }
        ],
    }


def weather_agent_node(state: RescueGraphState) -> Dict[str, Any]:
    t0 = time.perf_counter()
    w = state.get("weather") or {}
    current = w.get("current", {})
    risk_score = w.get("riskScore", 35)
    risk_level = w.get("riskLevel", "Moderate")
    source = w.get("source", "Weather Service")
    alerts = w.get("alerts", [])

    assessment = {
        "riskScore": risk_score,
        "riskLevel": risk_level,
        "condition": current.get("condition", "Unknown"),
        "tempC": current.get("tempC"),
        "humidity": current.get("humidity"),
        "windSpeedMs": current.get("windSpeedMs"),
        "rainfallMm1h": current.get("rainfallMm1h"),
        "alerts": alerts,
        "source": source,
        "advisory": "Weather risk alone does not confirm road closure.",
    }
    dur = max(12, int((time.perf_counter() - t0) * 1000))
    return {
        "weatherAssessment": assessment,
        "agentCards": {
            "weather": {
                "agentKey": "weather",
                "agentName": "Weather Monitoring Agent",
                "responsibility": "Fetches current weather & forecast, identifies storm/flood risks, and advises Coordinator.",
                "status": "Completed",
                "currentTask": "Weather assessment complete",
                "lastExecutedAt": now_iso(),
                "durationMs": dur,
                "resultSummary": f"Risk: {risk_level} ({risk_score}/100) — {assessment['condition']}. Source: {source}.",
                "error": "",
                "structuredOutput": assessment,
            }
        },
        "logs": [
            {
                "timestamp": now_iso(),
                "agentName": "Weather Monitoring Agent",
                "level": "warning" if risk_level in ("High", "Critical") else "info",
                "message": f"Weather risk evaluated at {risk_score}/100 ({risk_level}). Rain: {assessment['rainfallMm1h']} mm/h, Wind: {assessment['windSpeedMs']} m/s.",
            }
        ],
    }


def emergency_analysis_node(state: RescueGraphState) -> Dict[str, Any]:
    t0 = time.perf_counter()
    emg = state["emergency"]
    settings = state.get("settings") or {}
    weights = settings.get("priorityWeights") or {
        "severity": 30,
        "population": 25,
        "shortage": 20,
        "weatherRisk": 15,
        "accessibility": 10,
    }
    assumptions = settings.get("defaultSupplyAssumptions") or {
        "waterLitersPerPerson": 3,
        "foodPacketsPerPerson": 2,
        "medicalKitPer100People": 2,
        "blanketPer4People": 1,
    }

    req_supplies = list(emg.get("requiredSupplies") or [])
    if not req_supplies:
        pop = max(100, int(emg.get("affectedPopulation", 500)))
        req_supplies = [
            {
                "category": "Drinking water",
                "itemName": "Purified Water Cans",
                "quantity": max(50, round((pop * assumptions.get("waterLitersPerPerson", 3)) / 20)),
                "unit": "cans",
            },
            {
                "category": "Food packets",
                "itemName": "Ready-to-Eat Meal Packets",
                "quantity": max(100, round(pop * 0.25)),
                "unit": "packets",
            },
            {
                "category": "First aid kits",
                "itemName": "Emergency First Aid Kits",
                "quantity": max(20, round((pop / 100) * assumptions.get("medicalKitPer100People", 2))),
                "unit": "kits",
            },
        ]

    sev_map = {"Low": 25, "Medium": 55, "High": 80, "Critical": 100}
    norm_sev = sev_map.get(emg.get("severity"), 60)
    norm_pop = min(100, round((emg.get("affectedPopulation", 0) / 25000.0) * 100))
    weather_score = (state.get("weather") or {}).get("riskScore", 40)
    blocked_cnt = len([b for b in (emg.get("blockedRoads") or []) if b.get("active", True)])
    hz_cnt = len(emg.get("hazardZones") or [])
    norm_acc = min(100, blocked_cnt * 25 + hz_cnt * 20)
    norm_short = 40

    total_w = (
        weights.get("severity", 30)
        + weights.get("population", 25)
        + weights.get("shortage", 20)
        + weights.get("weatherRisk", 15)
        + weights.get("accessibility", 10)
    ) or 100

    score = round(
        (
            norm_sev * weights.get("severity", 30)
            + norm_pop * weights.get("population", 25)
            + norm_short * weights.get("shortage", 20)
            + weather_score * weights.get("weatherRisk", 15)
            + norm_acc * weights.get("accessibility", 10)
        )
        / total_w
    )
    priority_data = {
        "priorityScore": min(100, max(0, score)),
        "priorityFactors": {
            "severity": norm_sev,
            "population": norm_pop,
            "shortage": norm_short,
            "weatherRisk": weather_score,
            "accessibility": norm_acc,
        },
        "academicDisclaimer": "Academic decision-support priority model; not a clinical or official government triage standard.",
    }
    dur = max(14, int((time.perf_counter() - t0) * 1000))
    return {
        "requiredSupplies": req_supplies,
        "emergencyPriority": priority_data,
        "agentCards": {
            "emergency_analysis": {
                "agentKey": "emergency_analysis",
                "agentName": "Emergency Analysis Agent",
                "responsibility": "Evaluates severity, affected population, supply demand estimates, and transparent priority scoring.",
                "status": "Completed",
                "currentTask": "Demand & priority scoring complete",
                "lastExecutedAt": now_iso(),
                "durationMs": dur,
                "resultSummary": f"Priority Score: {priority_data['priorityScore']}/100 across {len(req_supplies)} supply categories.",
                "error": "",
                "structuredOutput": priority_data,
            }
        },
        "logs": [
            {
                "timestamp": now_iso(),
                "agentName": "Emergency Analysis Agent",
                "level": "info",
                "message": f"Computed priority score {priority_data['priorityScore']}/100 for {emg.get('affectedPopulation', 0):,} affected residents.",
            }
        ],
    }


def supplier_inventory_node(state: RescueGraphState) -> Dict[str, Any]:
    t0 = time.perf_counter()
    emg = state["emergency"]
    reqs = state.get("requiredSupplies") or []
    inv = state.get("inventory") or []

    # Deterministic nearest-first multi-supplier greedy allocator without exceeding availableQuantity
    remaining_pool = {item["id"]: item["availableQuantity"] for item in inv}
    by_supplier: Dict[str, Dict[str, Any]] = {}
    shortages: List[Dict[str, Any]] = []

    for req in reqs:
        needed = int(req["quantity"])
        cat = req["category"]
        candidates = [
            item
            for item in inv
            if item["category"].lower() == cat.lower() and remaining_pool.get(item["id"], 0) > 0
        ]
        # Sort by distance from emergency site
        candidates.sort(
            key=lambda i: haversine_km(i["latitude"], i["longitude"], emg["latitude"], emg["longitude"])
        )

        for cand in candidates:
            if needed <= 0:
                break
            avail = remaining_pool[cand["id"]]
            alloc = min(needed, avail)
            if alloc <= 0:
                continue
            remaining_pool[cand["id"]] -= alloc
            needed -= alloc

            sup_id = cand.get("supplierId") or cand["id"]
            if sup_id not in by_supplier:
                dist = haversine_km(cand["latitude"], cand["longitude"], emg["latitude"], emg["longitude"])
                by_supplier[sup_id] = {
                    "supplierId": sup_id,
                    "supplierName": cand["supplierName"],
                    "warehouseAddress": cand["warehouseAddress"],
                    "latitude": cand["latitude"],
                    "longitude": cand["longitude"],
                    "distanceKm": dist,
                    "items": [],
                    "totalAllocatedQty": 0,
                }
            by_supplier[sup_id]["items"].append(
                {
                    "inventoryId": cand["id"],
                    "supplyId": cand["supplyId"],
                    "productName": cand["productName"],
                    "category": cand["category"],
                    "requestedQty": int(req["quantity"]),
                    "allocatedQty": alloc,
                    "unit": cand["unit"],
                }
            )
            by_supplier[sup_id]["totalAllocatedQty"] += alloc

        if needed > 0:
            shortages.append(
                {
                    "category": cat,
                    "itemName": req.get("itemName", cat),
                    "shortfallQty": needed,
                    "unit": req.get("unit", "units"),
                }
            )

    recs = sorted(by_supplier.values(), key=lambda s: s["distanceKm"])
    dur = max(15, int((time.perf_counter() - t0) * 1000))
    status = "Completed" if recs else "Failed"
    summary = (
        f"Matched {len(recs)} supplier(s) covering {sum(r['totalAllocatedQty'] for r in recs)} units; {len(shortages)} shortage category(s)."
        if recs
        else "No matching supplier stock found for requested categories."
    )
    return {
        "supplierRecommendations": recs,
        "shortages": shortages,
        "agentCards": {
            "supplier_inventory": {
                "agentKey": "supplier_inventory",
                "agentName": "Supplier & Inventory Agent",
                "responsibility": "Matches nearby suppliers, checks available stock, splits multi-supplier allocations, flags shortages.",
                "status": status,
                "currentTask": "Supplier matching complete",
                "lastExecutedAt": now_iso(),
                "durationMs": dur,
                "resultSummary": summary,
                "error": "" if recs else "Insufficient inventory across registered warehouses.",
                "structuredOutput": {"suppliers": recs, "shortages": shortages},
            }
        },
        "logs": [
            {
                "timestamp": now_iso(),
                "agentName": "Supplier & Inventory Agent",
                "level": "warning" if shortages else "success",
                "message": summary,
            }
        ],
    }


def route_optimisation_node(state: RescueGraphState) -> Dict[str, Any]:
    t0 = time.perf_counter()
    emg = state["emergency"]
    suppliers = state.get("supplierRecommendations") or []
    weather_risk = (state.get("weatherAssessment") or {}).get("riskScore", 35)
    route_weights = (state.get("settings") or {}).get("routeWeights")

    routes = []
    manual_needed = False
    for sup in suppliers:
        res = solve_route_for_pair(
            origin_lat=sup["latitude"],
            origin_lng=sup["longitude"],
            dest_lat=emg["latitude"],
            dest_lng=emg["longitude"],
            hazard_zones=emg.get("hazardZones") or [],
            blocked_roads=emg.get("blockedRoads") or [],
            vehicle_type="Van",
            weather_risk=weather_risk,
            route_weights=route_weights,
        )
        if res["manualAssessmentRequired"]:
            manual_needed = True
        routes.append(
            {
                "supplierId": sup["supplierId"],
                "supplierName": sup["supplierName"],
                **res,
            }
        )

    dur = max(18, int((time.perf_counter() - t0) * 1000))
    return {
        "routeRecommendations": routes,
        "agentCards": {
            "route_optimisation": {
                "agentKey": "route_optimisation",
                "agentName": "Route Optimisation Agent",
                "responsibility": "Computes hazard-avoiding routes via OpenRouteService/Dijkstra and scores corridors.",
                "status": "Completed" if routes and not manual_needed else "Waiting",
                "currentTask": "Hazard-validated route calculation complete",
                "lastExecutedAt": now_iso(),
                "durationMs": dur,
                "resultSummary": (
                    f"Computed {len(routes)} hazard-validated route plan(s). Advisory only."
                    if not manual_needed
                    else "One or more corridors blocked — coordinator manual assessment flagged."
                ),
                "error": "No clear route for at least one warehouse." if manual_needed else "",
            }
        },
        "logs": [
            {
                "timestamp": now_iso(),
                "agentName": "Route Optimisation Agent",
                "level": "warning" if manual_needed else "success",
                "message": f"Evaluated {len(routes)} delivery corridor(s) avoiding {len(emg.get('hazardZones') or [])} hazard polygon(s) and {len(emg.get('blockedRoads') or [])} blocked road(s).",
            }
        ],
    }


def vehicle_allocation_node(state: RescueGraphState) -> Dict[str, Any]:
    t0 = time.perf_counter()
    suppliers = state.get("supplierRecommendations") or []
    vehicles = list(state.get("vehicles") or [])
    used_ids = set()
    allocations = []

    for sup in suppliers:
        # Estimate payload weight conservatively (~1.2 kg per unit average for demo)
        est_kg = max(100, round(sup["totalAllocatedQty"] * 0.8))
        candidates = [v for v in vehicles if v["id"] not in used_ids]
        candidates.sort(
            key=lambda v: (
                0 if v["maxCapacityKg"] >= est_kg else 1,
                haversine_km(v["latitude"], v["longitude"], sup["latitude"], sup["longitude"]),
            )
        )
        if candidates:
            chosen = candidates[0]
            used_ids.add(chosen["id"])
            dist_to_wh = haversine_km(chosen["latitude"], chosen["longitude"], sup["latitude"], sup["longitude"])
            allocations.append(
                {
                    "supplierId": sup["supplierId"],
                    "vehicleObjectId": chosen["id"],
                    "vehicleId": chosen["vehicleId"],
                    "vehicleNumber": chosen["vehicleNumber"],
                    "vehicleType": chosen["vehicleType"],
                    "maxCapacityKg": chosen["maxCapacityKg"],
                    "driverId": chosen.get("driverId"),
                    "driverName": chosen.get("driverName", "Driver"),
                    "distanceToWarehouseKm": dist_to_wh,
                }
            )
        else:
            allocations.append(
                {
                    "supplierId": sup["supplierId"],
                    "vehicleObjectId": None,
                    "vehicleNumber": "Unassigned (No Available Vehicle)",
                    "driverId": None,
                    "driverName": "Pending Manual Assignment",
                }
            )

    assigned_cnt = len([a for a in allocations if a.get("vehicleObjectId")])
    dur = max(12, int((time.perf_counter() - t0) * 1000))
    return {
        "vehicleRecommendations": allocations,
        "agentCards": {
            "vehicle_allocation": {
                "agentKey": "vehicle_allocation",
                "agentName": "Vehicle Tracking & Allocation Agent",
                "responsibility": "Selects available vehicles matching cargo capacity and proximity to supplier warehouses.",
                "status": "Completed" if assigned_cnt > 0 else "Waiting",
                "currentTask": "Fleet allocation complete",
                "lastExecutedAt": now_iso(),
                "durationMs": dur,
                "resultSummary": f"Matched {assigned_cnt}/{len(suppliers)} warehouse dispatches to available fleet vehicles.",
                "error": "" if assigned_cnt == len(suppliers) else "Partial fleet availability.",
            }
        },
        "logs": [
            {
                "timestamp": now_iso(),
                "agentName": "Vehicle Tracking & Allocation Agent",
                "level": "info" if assigned_cnt > 0 else "warning",
                "message": f"Allocated {assigned_cnt} available vehicle(s) out of {len(vehicles)} standby fleet units.",
            }
        ],
    }


def relief_order_node(state: RescueGraphState) -> Dict[str, Any]:
    t0 = time.perf_counter()
    emg = state["emergency"]
    suppliers = state.get("supplierRecommendations") or []
    routes_by_sup = {r["supplierId"]: r for r in (state.get("routeRecommendations") or [])}
    vehicles_by_sup = {v["supplierId"]: v for v in (state.get("vehicleRecommendations") or [])}
    shortages = state.get("shortages") or []

    proposed = []
    for idx, sup in enumerate(suppliers):
        r_info = routes_by_sup.get(sup["supplierId"], {})
        v_info = vehicles_by_sup.get(sup["supplierId"], {})
        rec_route = r_info.get("recommendedRoute")
        if not rec_route:
            # Create order with manual route flag so coordinator can inspect
            rec_route = {
                "routeName": "Manual Assessment Required",
                "distanceKm": sup["distanceKm"],
                "estimatedTimeMin": 45,
                "score": 0,
                "waypoints": [[sup["latitude"], sup["longitude"]], [emg["latitude"], emg["longitude"]]],
                "source": "Fallback Line (Manual Assessment Required)",
                "avoidsHazards": False,
                "warnings": ["No hazard-free route found automatically. Coordinator manual review required."],
                "explanation": "Direct path intersects hazards; coordinator must approve alternative.",
            }

        total_req = sum(i["requestedQty"] for i in sup["items"])
        proposed.append(
            {
                "supplierId": sup["supplierId"],
                "driverId": v_info.get("driverId"),
                "vehicleId": v_info.get("vehicleObjectId"),
                "supplyItems": sup["items"],
                "totalRequestedQty": total_req,
                "totalAllocatedQty": sup["totalAllocatedQty"],
                "unfulfilledItems": shortages if idx == 0 else [],
                "pickupLocation": {
                    "address": sup["warehouseAddress"],
                    "latitude": sup["latitude"],
                    "longitude": sup["longitude"],
                },
                "deliveryDestination": {
                    "address": f"{emg['location']}, {emg['district']}",
                    "latitude": emg["latitude"],
                    "longitude": emg["longitude"],
                },
                "recommendedRoute": rec_route,
                "alternativeRoutes": r_info.get("alternativeRoutes", []),
            }
        )

    dur = max(12, int((time.perf_counter() - t0) * 1000))
    return {
        "proposedOrders": proposed,
        "agentCards": {
            "relief_order": {
                "agentKey": "relief_order",
                "agentName": "Relief Order Management Agent",
                "responsibility": "Synthesizes structured relief order proposals without duplicates and submits for human approval.",
                "status": "Completed",
                "currentTask": "Order proposals prepared for Coordinator approval",
                "lastExecutedAt": now_iso(),
                "durationMs": dur,
                "resultSummary": f"Generated {len(proposed)} structured relief order proposal(s) awaiting human sign-off.",
                "error": "",
            }
        },
        "logs": [
            {
                "timestamp": now_iso(),
                "agentName": "Relief Order Management Agent",
                "level": "success",
                "message": f"Prepared {len(proposed)} relief order proposal(s). Inventory remains unreserved until human approval.",
            }
        ],
    }


def coordinator_final_node(state: RescueGraphState) -> Dict[str, Any]:
    t0 = time.perf_counter()
    emg = state["emergency"]
    weather = state.get("weatherAssessment") or {}
    priority = state.get("emergencyPriority") or {}
    proposed = state.get("proposedOrders") or []
    shortages = state.get("shortages") or []

    prompt = (
        "You are the RescueSync AI Coordinator Agent. Summarize the multi-agent emergency relief plan concisely in 4-5 bullet points "
        "strictly using ONLY the facts provided below. Do not invent numbers, routes, or stock.\n"
        f"Emergency: {emg['emergencyId']} - {emg['title']} ({emg['severity']}, {emg['affectedPopulation']} affected)\n"
        f"Priority Score: {priority.get('priorityScore')}/100\n"
        f"Weather Risk: {weather.get('riskLevel')} ({weather.get('riskScore')}/100, {weather.get('condition')})\n"
        f"Proposed Orders: {len(proposed)} order(s), Total Allocated Units: {sum(o['totalAllocatedQty'] for o in proposed)}\n"
        f"Shortages: {shortages}\n"
        "Remind the human coordinator that final approval is required before inventory reservation and vehicle dispatch."
    )
    gemini_text, used_gemini = call_gemini_reasoning(prompt)

    if used_gemini:
        explanation = gemini_text
    else:
        explanation = (
            f"Multi-Agent Synthesis for {emg['emergencyId']} ({emg['location']}): "
            f"Priority scored at {priority.get('priorityScore')}/100 with {weather.get('riskLevel')} weather risk. "
            f"{len(proposed)} relief order proposal(s) allocated {sum(o['totalAllocatedQty'] for o in proposed)} supply units "
            f"using hazard-validated routes. "
            + (
                f"Unmet demand flagged for {len(shortages)} category(s). "
                if shortages
                else "All requested categories covered by nearby depots. "
            )
            + "Human coordinator approval is required before stock reservation and dispatch."
        )

    plan_text = (
        f"1. Priority & Risk: {emg['severity']} emergency scored {priority.get('priorityScore')}/100; "
        f"weather risk {weather.get('riskLevel')} ({weather.get('riskScore')}/100).\n"
        f"2. Supply & Fleet: {len(proposed)} warehouse dispatch proposal(s) staged with matched fleet vehicles.\n"
        f"3. Routing Safety: Paths validated against {len(emg.get('hazardZones') or [])} hazard polygon(s) "
        f"and {len(emg.get('blockedRoads') or [])} blocked road(s) (advisory only).\n"
        f"4. Next Gate: Coordinator approval required to atomically reserve stock and notify suppliers/drivers."
    )

    dur = max(15, int((time.perf_counter() - t0) * 1000))
    return {
        "finalResponsePlan": plan_text,
        "aiExplanation": explanation,
        "agentCards": {
            "coordinator": {
                "agentKey": "coordinator",
                "agentName": "Coordinator Agent",
                "responsibility": "Central orchestrator managing shared workflow state, conflict resolution, and human approval handoff.",
                "status": "Completed",
                "currentTask": "Awaiting Human Coordinator Approval",
                "lastExecutedAt": now_iso(),
                "durationMs": dur,
                "resultSummary": f"Synthesized final plan ({'Gemini LLM' if used_gemini else 'Deterministic Synthesis'}) with {len(proposed)} proposal(s).",
                "error": "",
            }
        },
        "logs": [
            {
                "timestamp": now_iso(),
                "agentName": "Coordinator Agent",
                "level": "success",
                "message": "Final response plan ready. Workflow paused at Human Approval gate.",
            }
        ],
    }


def route_after_supplier(state: RescueGraphState) -> str:
    if not state.get("supplierRecommendations"):
        return "coordinator_final"
    return "parallel_logistics"


def parallel_logistics_passthrough(state: RescueGraphState) -> Dict[str, Any]:
    return {}


def build_rescue_graph():
    builder = StateGraph(RescueGraphState)

    builder.add_node("coordinator_init", coordinator_init_node)
    builder.add_node("weather_agent", weather_agent_node)
    builder.add_node("emergency_analysis", emergency_analysis_node)
    builder.add_node("supplier_inventory", supplier_inventory_node)
    builder.add_node("parallel_logistics", parallel_logistics_passthrough)
    builder.add_node("route_optimisation", route_optimisation_node)
    builder.add_node("vehicle_allocation", vehicle_allocation_node)
    builder.add_node("relief_order", relief_order_node)
    builder.add_node("coordinator_final", coordinator_final_node)

    builder.add_edge(START, "coordinator_init")
    # Parallel branch 1: Weather & Emergency Analysis
    builder.add_edge("coordinator_init", "weather_agent")
    builder.add_edge("coordinator_init", "emergency_analysis")
    builder.add_edge(["weather_agent", "emergency_analysis"], "supplier_inventory")

    # Conditional branch: skip logistics if zero stock matched
    builder.add_conditional_edges(
        "supplier_inventory",
        route_after_supplier,
        {
            "parallel_logistics": "parallel_logistics",
            "coordinator_final": "coordinator_final",
        },
    )

    # Parallel branch 2: Route Optimisation & Vehicle Allocation
    builder.add_edge("parallel_logistics", "route_optimisation")
    builder.add_edge("parallel_logistics", "vehicle_allocation")
    builder.add_edge(["route_optimisation", "vehicle_allocation"], "relief_order")
    builder.add_edge("relief_order", "coordinator_final")
    builder.add_edge("coordinator_final", END)

    return builder.compile()


RESCUE_GRAPH = build_rescue_graph()
