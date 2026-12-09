import { useState } from 'react';
import { Cpu, Play, RotateCcw, CheckCircle2, Clock, AlertCircle, ArrowRight } from 'lucide-react';
import api from '../../services/api';

const DEFAULT_SEVEN_AGENTS = [
  { agentKey: 'coordinator', agentName: 'Coordinator Agent', responsibility: 'Central orchestrator managing shared workflow state and human approval.', status: 'Idle', currentTask: 'Standing by' },
  { agentKey: 'weather', agentName: 'Weather Monitoring Agent', responsibility: 'Evaluates weather conditions & storm/flood advisories.', status: 'Idle', currentTask: 'Standing by' },
  { agentKey: 'emergency_analysis', agentName: 'Emergency Analysis Agent', responsibility: 'Estimates supply demand & transparent 0–100 priority.', status: 'Idle', currentTask: 'Standing by' },
  { agentKey: 'supplier_inventory', agentName: 'Supplier & Inventory Agent', responsibility: 'Finds nearby warehouses, splits stock, detects shortages.', status: 'Idle', currentTask: 'Standing by' },
  { agentKey: 'route_optimisation', agentName: 'Route Optimisation Agent', responsibility: 'Computes hazard-avoiding routes via ORS & Dijkstra.', status: 'Idle', currentTask: 'Standing by' },
  { agentKey: 'vehicle_allocation', agentName: 'Vehicle Tracking & Allocation Agent', responsibility: 'Matches available vehicles with cargo & depot location.', status: 'Idle', currentTask: 'Standing by' },
  { agentKey: 'relief_order', agentName: 'Relief Order Management Agent', responsibility: 'Builds atomic relief order proposals without duplicates.', status: 'Idle', currentTask: 'Standing by' },
];

export default function AIAgentControlCenter({
  emergencies,
  workflows,
  selectedEmergencyId,
  setSelectedEmergencyId,
  onRunWorkflow,
  runningAI,
  onRefreshAll,
}) {
  const [approvingId, setApprovingId] = useState(null);
  const latest = workflows[0] || null;
  const agents = latest?.agents?.length === 7 ? latest.agents : DEFAULT_SEVEN_AGENTS;

  const approveOrder = async (orderId) => {
    setApprovingId(orderId);
    try {
      await api.post(`/orders/${orderId}/approve`, {
        notes: 'Approved via AI Agent Control Center Human Approval Gate',
      });
      await onRefreshAll();
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="bg-slate-950 text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 border border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Cpu className="w-4 h-4" /> LangGraph + Google Gemini Multi-Agent Engine
          </div>
          <h2 className="text-xl font-bold mt-1">AI Agent Control Center</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Executes 7 collaborative Python agents with deterministic inventory/routing rules and human-in-the-loop approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedEmergencyId}
            onChange={(e) => setSelectedEmergencyId(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
          >
            {emergencies.map((e) => (
              <option key={e._id} value={e._id}>
                {e.emergencyId} — {e.title.slice(0, 42)}
              </option>
            ))}
          </select>

          <button
            onClick={() => onRunWorkflow(selectedEmergencyId)}
            disabled={runningAI || !selectedEmergencyId}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 disabled:opacity-60"
          >
            <Play className="w-4 h-4" /> {runningAI ? 'Running LangGraph...' : 'Start AI Analysis'}
          </button>

          {latest?.status === 'Failed' && (
            <button
              onClick={() => onRunWorkflow(latest.emergencyId?._id || selectedEmergencyId)}
              disabled={runningAI}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Retry Failed Workflow
            </button>
          )}
        </div>
      </div>

      {/* Agent Collaboration Diagram */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            LangGraph Parallel & Conditional Collaboration Pipeline
          </h3>
          {latest && (
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
              Latest Run: {latest.workflowId} ({latest.status})
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            'Emergency Reported',
            'Coordinator Agent',
            'Weather + Emergency Analysis (Parallel)',
            'Supplier & Inventory Agent',
            'Route + Vehicle Agents (Parallel)',
            'Relief Order Agent',
            'Human Approval Gate',
          ].map((step, i, arr) => (
            <div key={step} className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 font-semibold text-slate-800">
                {step}
              </span>
              {i < arr.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-slate-400" />}
            </div>
          ))}
        </div>
      </div>

      {/* 7 Individual Agent Cards */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {agents.map((ag) => (
          <div key={ag.agentKey} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-sm text-slate-900">{ag.agentName}</h4>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                    ag.status === 'Completed'
                      ? 'bg-emerald-100 text-emerald-700'
                      : ag.status === 'Running'
                      ? 'bg-indigo-100 text-indigo-700'
                      : ag.status === 'Failed'
                      ? 'bg-red-100 text-red-700'
                      : ag.status === 'Waiting'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {ag.status === 'Completed' && <CheckCircle2 className="w-3 h-3" />}
                  {ag.status === 'Failed' && <AlertCircle className="w-3 h-3" />}
                  {(ag.status === 'Idle' || ag.status === 'Waiting') && <Clock className="w-3 h-3" />}
                  {ag.status}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">{ag.responsibility}</p>
            </div>

            <div className="pt-2 border-t border-slate-100 text-xs space-y-1">
              <p className="text-slate-700">
                <strong>Task:</strong> {ag.currentTask}
              </p>
              {ag.resultSummary && (
                <p className="text-emerald-800 bg-emerald-50 p-2 rounded-lg text-[11px]">{ag.resultSummary}</p>
              )}
              {ag.error && (
                <p className="text-red-800 bg-red-50 p-2 rounded-lg text-[11px]">{ag.error}</p>
              )}
              <div className="flex justify-between text-[10px] text-slate-400 pt-1">
                <span>Duration: {ag.durationMs || 0} ms</span>
                <span>{ag.lastExecutedAt ? new Date(ag.lastExecutedAt).toLocaleTimeString() : 'Not executed yet'}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Final Response Plan + Proposed Orders + Timestamped Logs */}
      {latest && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Final AI Response Plan & Explanation</h3>
            {latest.aiExplanation && (
              <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 whitespace-pre-line">
                {latest.aiExplanation}
              </div>
            )}
            {latest.finalResponsePlan && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-line">
                {latest.finalResponsePlan}
              </div>
            )}

            {/* Proposed Orders Human Approval */}
            <div className="space-y-2.5 pt-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Proposed Relief Orders ({latest.proposedOrderIds?.length || 0})
              </h4>
              {(latest.proposedOrderIds || []).map((ord) => (
                <div key={ord._id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{ord.orderId} — {ord.totalAllocatedQty} units</p>
                    <p className="text-slate-500">Status: <strong>{ord.status}</strong></p>
                  </div>
                  {['AI Proposed', 'Pending Approval'].includes(ord.status) ? (
                    <button
                      onClick={() => approveOrder(ord._id)}
                      disabled={approvingId === ord._id}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700"
                    >
                      {approvingId === ord._id ? 'Approving...' : 'Approve & Reserve Stock'}
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                      {ord.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-950 text-slate-200 rounded-2xl border border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Timestamped Agent Execution Logs (Backend Verified)</h3>
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1 text-xs">
              {(latest.logs || []).map((log, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-bold text-emerald-400">{log.agentName}</span>
                    <span className="text-slate-500">{new Date(log.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-slate-300">{log.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
