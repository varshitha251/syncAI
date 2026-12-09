const mongoose = require('mongoose');

const agentStateSchema = new mongoose.Schema(
  {
    agentKey: { type: String, required: true },
    agentName: { type: String, required: true },
    responsibility: { type: String, required: true },
    status: {
      type: String,
      enum: ['Idle', 'Running', 'Completed', 'Waiting', 'Failed'],
      default: 'Idle',
    },
    currentTask: { type: String, default: 'Standing by' },
    lastExecutedAt: { type: Date, default: null },
    durationMs: { type: Number, default: 0 },
    resultSummary: { type: String, default: '' },
    error: { type: String, default: '' },
    structuredOutput: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const workflowLogSchema = new mongoose.Schema(
  {
    timestamp: { type: Date, default: Date.now },
    agentName: { type: String, required: true },
    level: { type: String, enum: ['info', 'warning', 'error', 'success'], default: 'info' },
    message: { type: String, required: true },
  },
  { _id: false }
);

const agentWorkflowSchema = new mongoose.Schema(
  {
    workflowId: { type: String, required: true, unique: true },
    emergencyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Emergency', required: true },
    status: {
      type: String,
      enum: ['Running', 'Waiting Approval', 'Completed', 'Failed'],
      default: 'Running',
    },
    agents: [agentStateSchema],
    weatherAssessment: { type: mongoose.Schema.Types.Mixed, default: null },
    emergencyPriority: { type: mongoose.Schema.Types.Mixed, default: null },
    requiredSupplies: { type: [mongoose.Schema.Types.Mixed], default: [] },
    supplierRecommendations: { type: [mongoose.Schema.Types.Mixed], default: [] },
    routeRecommendations: { type: [mongoose.Schema.Types.Mixed], default: [] },
    vehicleRecommendations: { type: [mongoose.Schema.Types.Mixed], default: [] },
    proposedOrderIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ReliefOrder' }],
    logs: [workflowLogSchema],
    finalResponsePlan: { type: String, default: '' },
    aiExplanation: { type: String, default: '' },
    approvalStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    errorMessage: { type: String, default: '' },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AgentWorkflow', agentWorkflowSchema);
