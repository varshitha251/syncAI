const express = require('express');
const axios = require('axios');
const Emergency = require('../models/Emergency');
const Inventory = require('../models/Inventory');
const Vehicle = require('../models/Vehicle');
const ReliefOrder = require('../models/ReliefOrder');
const AgentWorkflow = require('../models/AgentWorkflow');
const AppSettings = require('../models/AppSettings');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { emitNotification, logActivity, getSocketIO } = require('../utils/notifier');
const { getWeatherForLocation } = require('../services/weatherService');

const router = express.Router();

const SEVEN_AGENTS_TEMPLATE = [
  {
    agentKey: 'coordinator',
    agentName: 'Coordinator Agent',
    responsibility: 'Central orchestrator managing shared workflow state, conflict resolution, and human approval handoff.',
  },
  {
    agentKey: 'weather',
    agentName: 'Weather Monitoring Agent',
    responsibility: 'Fetches current weather & forecast, identifies storm/flood risks, and advises Coordinator.',
  },
  {
    agentKey: 'emergency_analysis',
    agentName: 'Emergency Analysis Agent',
    responsibility: 'Evaluates severity, affected population, supply demand estimates, and transparent priority scoring.',
  },
  {
    agentKey: 'supplier_inventory',
    agentName: 'Supplier & Inventory Agent',
    responsibility: 'Matches nearby suppliers, checks available stock, splits multi-supplier allocations, flags shortages.',
  },
  {
    agentKey: 'route_optimisation',
    agentName: 'Route Optimisation Agent',
    responsibility: 'Computes hazard-avoiding routes via OpenRouteService/Dijkstra and scores corridors.',
  },
  {
    agentKey: 'vehicle_allocation',
    agentName: 'Vehicle Tracking & Allocation Agent',
    responsibility: 'Selects available vehicles matching cargo capacity and proximity to supplier warehouses.',
  },
  {
    agentKey: 'relief_order',
    agentName: 'Relief Order Management Agent',
    responsibility: 'Synthesizes structured relief order proposals without duplicates and submits for human approval.',
  },
];

// List workflows
router.get('/workflows', authenticate, authorizeRoles('admin'), async (req, res) => {
  try {
    const workflows = await AgentWorkflow.find({})
      .populate('emergencyId', 'emergencyId title severity location status')
      .populate('proposedOrderIds', 'orderId status totalAllocatedQty priorityLevel')
      .sort({ createdAt: -1 })
      .limit(20);
    res.json({ workflows });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Run LangGraph Multi-Agent Workflow for an Emergency
router.post('/run/:emergencyId', authenticate, authorizeRoles('admin'), async (req, res) => {
  const wfCount = await AgentWorkflow.countDocuments();
  const workflowId = `WF-2026-${String(wfCount + 1).padStart(3, '0')}`;

  const emergency = await Emergency.findById(req.params.emergencyId);
  if (!emergency) return res.status(404).json({ message: 'Emergency not found.' });

  const workflow = await AgentWorkflow.create({
    workflowId,
    emergencyId: emergency._id,
    status: 'Running',
    agents: SEVEN_AGENTS_TEMPLATE.map((a) => ({
      ...a,
      status: a.agentKey === 'coordinator' ? 'Running' : 'Waiting',
      currentTask: a.agentKey === 'coordinator' ? 'Initializing multi-agent state' : 'Queued by Coordinator',
    })),
    logs: [
      {
        agentName: 'Coordinator Agent',
        level: 'info',
        message: `Started LangGraph workflow ${workflowId} for ${emergency.emergencyId} (${emergency.title}).`,
      },
    ],
  });

  const io = getSocketIO();
  if (io) io.to('role:admin').emit('agent:workflow_started', workflow);

  try {
    const [inventory, vehicles, existingOrders, settings, weatherData] = await Promise.all([
      Inventory.find({ availableQuantity: { $gt: 0 } }).populate('supplierId', 'name organizationName warehouseName warehouseAddress warehouseLat warehouseLng'),
      Vehicle.find({ availability: true, status: 'Available' }).populate('driverId', 'name phone'),
      ReliefOrder.find({
        emergencyId: emergency._id,
        status: { $in: ['AI Proposed', 'Pending Approval', 'Approved', 'Supplier Accepted', 'Ready for Pickup', 'Driver Assigned', 'Picked Up', 'In Transit'] },
      }),
      AppSettings.findOne({ key: 'global' }),
      getWeatherForLocation(emergency.latitude, emergency.longitude, emergency.location),
    ]);

    const payload = {
      workflowId,
      emergency: {
        id: emergency._id.toString(),
        emergencyId: emergency.emergencyId,
        title: emergency.title,
        type: emergency.type,
        description: emergency.description,
        location: emergency.location,
        district: emergency.district,
        state: emergency.state,
        latitude: emergency.latitude,
        longitude: emergency.longitude,
        affectedPopulation: emergency.affectedPopulation,
        severity: emergency.severity,
        requiredSupplies: emergency.requiredSupplies,
        hazardZones: emergency.hazardZones,
        blockedRoads: emergency.blockedRoads,
      },
      weather: weatherData,
      inventory: inventory.map((i) => ({
        id: i._id.toString(),
        supplyId: i.supplyId,
        supplierId: i.supplierId?._id?.toString(),
        supplierName: i.supplierId?.organizationName || i.supplierId?.name || 'Supplier',
        warehouseAddress: i.warehouseLocation,
        productName: i.productName,
        category: i.category,
        availableQuantity: i.availableQuantity,
        unit: i.unit,
        latitude: i.latitude,
        longitude: i.longitude,
      })),
      vehicles: vehicles.map((v) => ({
        id: v._id.toString(),
        vehicleId: v.vehicleId,
        driverId: v.driverId?._id?.toString(),
        driverName: v.driverId?.name || 'Driver',
        vehicleNumber: v.vehicleNumber,
        vehicleType: v.vehicleType,
        maxCapacityKg: v.maxCapacityKg,
        latitude: v.latitude,
        longitude: v.longitude,
      })),
      existingActiveOrderCount: existingOrders.length,
      settings: settings ? settings.toObject() : {},
    };

    const aiUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000';
    const aiRes = await axios.post(`${aiUrl}/api/workflow/run`, payload, { timeout: 45000 });
    const data = aiRes.data;

    // Create actual ReliefOrder proposals (status: AI Proposed) preventing duplicates
    const createdOrderIds = [];
    let orderSeq = await ReliefOrder.countDocuments();

    for (const prop of data.proposedOrders || []) {
      // Prevent exact duplicate AI Proposed order for same emergency + supplier
      const duplicate = await ReliefOrder.findOne({
        emergencyId: emergency._id,
        supplierId: prop.supplierId,
        status: { $in: ['AI Proposed', 'Pending Approval'] },
      });
      if (duplicate) {
        createdOrderIds.push(duplicate._id);
        continue;
      }

      orderSeq += 1;
      const orderId = `ORD-2026-${String(orderSeq).padStart(3, '0')}`;
      const createdOrder = await ReliefOrder.create({
        orderId,
        emergencyId: emergency._id,
        supplierId: prop.supplierId,
        driverId: prop.driverId || null,
        vehicleId: prop.vehicleId || null,
        supplyItems: prop.supplyItems,
        totalRequestedQty: prop.totalRequestedQty,
        totalAllocatedQty: prop.totalAllocatedQty,
        unfulfilledItems: prop.unfulfilledItems || [],
        pickupLocation: prop.pickupLocation,
        deliveryDestination: prop.deliveryDestination,
        recommendedRoute: prop.recommendedRoute,
        alternativeRoutes: prop.alternativeRoutes || [],
        estimatedTravelTimeMin: prop.recommendedRoute?.estimatedTimeMin || 0,
        priorityLevel: emergency.severity,
        status: 'AI Proposed',
        inventoryReserved: false,
        workflowRunId: workflowId,
        statusHistory: [
          {
            status: 'AI Proposed',
            changedBy: 'Relief Order Management Agent',
            role: 'system',
            note: `Generated by LangGraph workflow ${workflowId}. Awaiting coordinator approval.`,
          },
        ],
      });
      createdOrderIds.push(createdOrder._id);
    }

    // Update emergency priority score unless overridden by human
    if (!emergency.priorityOverride?.overridden && data.emergencyPriority?.priorityScore !== undefined) {
      emergency.priorityScore = data.emergencyPriority.priorityScore;
      emergency.priorityFactors = data.emergencyPriority.priorityFactors;
      if (emergency.status === 'Reported') emergency.status = 'Under Assessment';
      await emergency.save();
    }

    workflow.status = createdOrderIds.length > 0 ? 'Waiting Approval' : 'Completed';
    workflow.agents = data.agents;
    workflow.weatherAssessment = data.weatherAssessment;
    workflow.emergencyPriority = data.emergencyPriority;
    workflow.requiredSupplies = data.requiredSupplies;
    workflow.supplierRecommendations = data.supplierRecommendations;
    workflow.routeRecommendations = data.routeRecommendations;
    workflow.vehicleRecommendations = data.vehicleRecommendations;
    workflow.proposedOrderIds = createdOrderIds;
    workflow.logs = data.logs;
    workflow.finalResponsePlan = data.finalResponsePlan;
    workflow.aiExplanation = data.aiExplanation;
    workflow.completedAt = new Date();
    await workflow.save();

    await emitNotification({
      recipientRole: 'admin',
      type: 'AI workflow completion',
      title: `AI Multi-Agent Plan Ready: ${emergency.emergencyId}`,
      message: `${createdOrderIds.length} relief order proposal(s) generated by LangGraph workflow ${workflowId}.`,
      severity: 'success',
      relatedEntityType: 'AgentWorkflow',
      relatedEntityId: workflowId,
    });

    await logActivity({
      actor: req.user,
      action: 'AI Multi-Agent Workflow Completed',
      entityType: 'AgentWorkflow',
      entityId: workflowId,
      details: `${createdOrderIds.length} proposed orders created for ${emergency.emergencyId}.`,
    });

    const populated = await AgentWorkflow.findById(workflow._id)
      .populate('emergencyId', 'emergencyId title severity location')
      .populate('proposedOrderIds');

    if (io) io.to('role:admin').emit('agent:workflow_completed', populated);

    res.json({ workflow: populated });
  } catch (err) {
    const errMsg = err.response?.data?.detail || err.message || 'AI service execution failed.';
    workflow.status = 'Failed';
    workflow.errorMessage = errMsg;
    workflow.agents = workflow.agents.map((a) =>
      a.status === 'Running' || a.status === 'Waiting'
        ? { ...a.toObject(), status: 'Failed', error: errMsg, currentTask: 'Execution halted' }
        : a
    );
    workflow.logs.push({
      agentName: 'Coordinator Agent',
      level: 'error',
      message: `Workflow failed: ${errMsg}`,
    });
    workflow.completedAt = new Date();
    await workflow.save();

    await emitNotification({
      recipientRole: 'admin',
      type: 'AI workflow failure',
      title: `AI Workflow Failed: ${workflowId}`,
      message: errMsg,
      severity: 'critical',
      relatedEntityType: 'AgentWorkflow',
      relatedEntityId: workflowId,
    });

    if (io) io.to('role:admin').emit('agent:workflow_failed', workflow);
    res.status(502).json({ message: errMsg, workflow });
  }
});

// Controlled Coordinator AI Assistant Chatbot (Read-Only DB Grounded)
router.post('/chat', authenticate, authorizeRoles('admin'), async (req, res) => {
  try {
    const { question } = req.body;
    if (!question || !question.trim()) {
      return res.status(400).json({ message: 'Please enter a question.' });
    }

    // Controlled read-only MongoDB context
    const [emergencies, vehicles, inventory, orders, workflows] = await Promise.all([
      Emergency.find({}).sort({ priorityScore: -1 }).lean(),
      Vehicle.find({}).populate('driverId', 'name').lean(),
      Inventory.find({}).populate('supplierId', 'organizationName name').lean(),
      ReliefOrder.find({}).populate('emergencyId', 'emergencyId title').populate('supplierId', 'organizationName').lean(),
      AgentWorkflow.find({}).sort({ createdAt: -1 }).limit(3).lean(),
    ]);

    const dbSnapshot = {
      emergencies: emergencies.map((e) => ({
        emergencyId: e.emergencyId,
        title: e.title,
        type: e.type,
        severity: e.severity,
        status: e.status,
        location: `${e.location}, ${e.district}`,
        affectedPopulation: e.affectedPopulation,
        priorityScore: e.priorityScore,
        requiredSupplies: e.requiredSupplies,
        blockedRoadsCount: (e.blockedRoads || []).filter((b) => b.active).length,
      })),
      vehicles: vehicles.map((v) => ({
        vehicleId: v.vehicleId,
        vehicleNumber: v.vehicleNumber,
        vehicleType: v.vehicleType,
        maxCapacityKg: v.maxCapacityKg,
        status: v.status,
        availability: v.availability,
        driverName: v.driverId?.name || 'Unassigned',
      })),
      inventory: inventory.map((i) => ({
        supplyId: i.supplyId,
        productName: i.productName,
        category: i.category,
        availableQuantity: i.availableQuantity,
        reservedQuantity: i.reservedQuantity,
        unit: i.unit,
        availabilityStatus: i.availabilityStatus,
        supplier: i.supplierId?.organizationName || i.supplierId?.name || 'Supplier',
      })),
      orders: orders.map((o) => ({
        orderId: o.orderId,
        emergency: o.emergencyId?.emergencyId,
        supplier: o.supplierId?.organizationName,
        status: o.status,
        totalAllocatedQty: o.totalAllocatedQty,
        unfulfilledItems: o.unfulfilledItems,
        routeSummary: o.recommendedRoute?.explanation || '',
      })),
      recentWorkflows: workflows.map((w) => ({
        workflowId: w.workflowId,
        status: w.status,
        aiExplanation: w.aiExplanation,
      })),
    };

    const aiUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000';
    const aiRes = await axios.post(`${aiUrl}/api/assistant/chat`, { question, context: dbSnapshot }, { timeout: 20000 });
    res.json(aiRes.data);
  } catch (err) {
    res.status(502).json({
      answer:
        'The Python AI Assistant service is currently unreachable. Please ensure the FastAPI AI service is running on port 8000.',
      error: err.message,
    });
  }
});

module.exports = router;
