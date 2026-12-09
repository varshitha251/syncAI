from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RequiredSupplyInput(BaseModel):
    category: str
    itemName: str
    quantity: int
    unit: str = "units"


class HazardZoneInput(BaseModel):
    name: str
    severity: str = "High"
    coordinates: List[List[float]] = []
    notes: str = ""


class BlockedRoadInput(BaseModel):
    roadName: str
    reason: str
    latitude: float
    longitude: float
    active: bool = True


class EmergencyInput(BaseModel):
    id: str
    emergencyId: str
    title: str
    type: str
    description: str
    location: str
    district: str
    state: str
    latitude: float
    longitude: float
    affectedPopulation: int
    severity: str
    requiredSupplies: List[RequiredSupplyInput] = []
    hazardZones: List[HazardZoneInput] = []
    blockedRoads: List[BlockedRoadInput] = []


class InventoryInput(BaseModel):
    id: str
    supplyId: str
    supplierId: Optional[str] = None
    supplierName: str = "Supplier"
    warehouseAddress: str = ""
    productName: str
    category: str
    availableQuantity: int
    unit: str = "units"
    latitude: float
    longitude: float


class VehicleInput(BaseModel):
    id: str
    vehicleId: str
    driverId: Optional[str] = None
    driverName: str = "Driver"
    vehicleNumber: str
    vehicleType: str
    maxCapacityKg: float
    latitude: float
    longitude: float


class WorkflowRunRequest(BaseModel):
    workflowId: str
    emergency: EmergencyInput
    weather: Dict[str, Any] = {}
    inventory: List[InventoryInput] = []
    vehicles: List[VehicleInput] = []
    existingActiveOrderCount: int = 0
    settings: Dict[str, Any] = {}


class AgentExecutionCard(BaseModel):
    agentKey: str
    agentName: str
    responsibility: str
    status: str
    currentTask: str
    lastExecutedAt: str
    durationMs: int
    resultSummary: str
    error: str = ""
    structuredOutput: Optional[Dict[str, Any]] = None


class WorkflowLogEntry(BaseModel):
    timestamp: str
    agentName: str
    level: str = "info"
    message: str


class ChatRequest(BaseModel):
    question: str
    context: Dict[str, Any] = Field(default_factory=dict)
