import { useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { Search, Layers, AlertTriangle } from 'lucide-react';

function createColorIcon(color, label) {
  return L.divIcon({
    className: 'custom-map-pin',
    html: `<div style="background:${color};width:26px;height:26px;border-radius:9999px;border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">${label}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

const ICONS = {
  Critical: createColorIcon('#dc2626', '!'),
  High: createColorIcon('#ea580c', 'H'),
  Medium: createColorIcon('#eab308', 'M'),
  Low: createColorIcon('#ca8a04', 'L'),
  Supplier: createColorIcon('#2563eb', 'S'),
  Vehicle: createColorIcon('#9333ea', 'V'),
  Roadblock: createColorIcon('#991b1b', 'X'),
};

function MapController({ center }) {
  const map = useMap();
  if (center) {
    map.setView(center, map.getZoom(), { animate: true });
  }
  return null;
}

function HazardClickDrawer({ enabled, onPointAdd }) {
  useMapEvents({
    click(e) {
      if (enabled && onPointAdd) {
        onPointAdd([Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))]);
      }
    },
  });
  return null;
}

export default function EmergencyMap({
  emergencies = [],
  suppliers = [],
  vehicles = [],
  orders = [],
  height = '440px',
  showControls = true,
  drawingHazard = false,
  draftPolygon = [],
  onAddPolygonPoint,
  focusCenter = null,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [onlyAvailableSuppliers, setOnlyAvailableSuppliers] = useState(false);
  const [onlyAvailableVehicles, setOnlyAvailableVehicles] = useState(false);
  const [manualCenter, setManualCenter] = useState(null);

  const filteredEmergencies = useMemo(() => {
    return emergencies.filter((e) => {
      if (severityFilter !== 'All' && e.severity !== severityFilter) return false;
      if (
        searchTerm &&
        !`${e.title} ${e.location} ${e.district} ${e.state}`.toLowerCase().includes(searchTerm.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [emergencies, severityFilter, searchTerm]);

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((s) => {
      if (onlyAvailableSuppliers && (s.totalAvailableUnits || 0) <= 0) return false;
      if (
        searchTerm &&
        !`${s.organizationName} ${s.warehouseName} ${s.warehouseAddress}`.toLowerCase().includes(searchTerm.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [suppliers, onlyAvailableSuppliers, searchTerm]);

  const filteredVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      if (onlyAvailableVehicles && (!v.availability || v.status !== 'Available')) return false;
      return true;
    });
  }, [vehicles, onlyAvailableVehicles]);

  const defaultCenter =
    focusCenter ||
    manualCenter ||
    (filteredEmergencies[0]
      ? [filteredEmergencies[0].latitude, filteredEmergencies[0].longitude]
      : [17.385, 78.4867]);

  const handleSearchJump = () => {
    if (filteredEmergencies[0]) {
      setManualCenter([filteredEmergencies[0].latitude, filteredEmergencies[0].longitude]);
    } else if (filteredSuppliers[0]) {
      setManualCenter([filteredSuppliers[0].warehouseLat, filteredSuppliers[0].warehouseLng]);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {showControls && (
        <div className="p-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-2.5 justify-between">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchJump()}
                placeholder="Search location, district, depot..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
            >
              <option value="All">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyAvailableSuppliers}
                onChange={(e) => setOnlyAvailableSuppliers(e.target.checked)}
                className="rounded text-indigo-600"
              />
              In-Stock Suppliers
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyAvailableVehicles}
                onChange={(e) => setOnlyAvailableVehicles(e.target.checked)}
                className="rounded text-indigo-600"
              />
              Available Vehicles
            </label>
          </div>
        </div>
      )}

      {drawingHazard && (
        <div className="bg-amber-50 border-b border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Hazard Polygon Drawing Active: Click on the map to add vertices ({draftPolygon.length} points added).
          </span>
        </div>
      )}

      <div style={{ height }} className="relative w-full">
        <MapContainer center={defaultCenter} zoom={11} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {manualCenter && <MapController center={manualCenter} />}
          <HazardClickDrawer enabled={drawingHazard} onPointAdd={onAddPolygonPoint} />

          {/* Emergencies + Hazard Zones + Blocked Roads */}
          {filteredEmergencies.map((emg) => (
            <div key={emg._id || emg.emergencyId}>
              <Marker
                position={[emg.latitude, emg.longitude]}
                icon={ICONS[emg.severity] || ICONS.Medium}
              >
                <Popup>
                  <div className="text-xs space-y-1 max-w-[220px]">
                    <p className="font-bold text-slate-900">
                      {emg.emergencyId}: {emg.title}
                    </p>
                    <p className="text-slate-600">
                      {emg.location}, {emg.district}
                    </p>
                    <p>
                      Severity: <span className="font-semibold">{emg.severity}</span> | Priority:{' '}
                      <span className="font-semibold">{emg.priorityScore}/100</span>
                    </p>
                    <p>Affected: {(emg.affectedPopulation || 0).toLocaleString()} people</p>
                  </div>
                </Popup>
              </Marker>

              {(emg.hazardZones || []).map((hz, idx) => (
                <Polygon
                  key={`${emg._id}-hz-${idx}`}
                  positions={hz.coordinates}
                  pathOptions={{
                    color: hz.severity === 'Critical' ? '#dc2626' : '#ea580c',
                    fillColor: hz.severity === 'Critical' ? '#ef4444' : '#f97316',
                    fillOpacity: 0.25,
                  }}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-red-700">{hz.name}</p>
                      <p>Risk: {hz.severity}</p>
                      {hz.notes && <p className="text-slate-600">{hz.notes}</p>}
                    </div>
                  </Popup>
                </Polygon>
              ))}

              {(emg.blockedRoads || [])
                .filter((b) => b.active)
                .map((br, idx) => (
                  <Marker
                    key={`${emg._id}-br-${idx}`}
                    position={[br.latitude, br.longitude]}
                    icon={ICONS.Roadblock}
                  >
                    <Popup>
                      <div className="text-xs">
                        <p className="font-bold text-red-800">Blocked Road: {br.roadName}</p>
                        <p>{br.reason}</p>
                        <p className="text-slate-500">By: {br.reportedBy}</p>
                      </div>
                    </Popup>
                  </Marker>
                ))}
            </div>
          ))}

          {/* Draft Hazard Polygon */}
          {draftPolygon.length >= 2 && (
            <Polygon
              positions={draftPolygon}
              pathOptions={{ color: '#b91c1c', dashArray: '5,5', fillOpacity: 0.2 }}
            />
          )}

          {/* Suppliers */}
          {filteredSuppliers.map((sup) => (
            <Marker
              key={sup._id}
              position={[sup.warehouseLat || 17.385, sup.warehouseLng || 78.4867]}
              icon={ICONS.Supplier}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <p className="font-bold text-blue-700">{sup.organizationName || sup.name}</p>
                  <p>{sup.warehouseName}</p>
                  <p className="text-slate-600">{sup.warehouseAddress}</p>
                  <p>Available Stock: {sup.totalAvailableUnits ?? 0} units</p>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Vehicles */}
          {filteredVehicles.map((v) => (
            <Marker key={v._id} position={[v.latitude, v.longitude]} icon={ICONS.Vehicle}>
              <Popup>
                <div className="text-xs space-y-1">
                  <p className="font-bold text-purple-700">
                    {v.vehicleNumber} ({v.vehicleType})
                  </p>
                  <p>Driver: {v.driverId?.name || 'Driver'}</p>
                  <p>
                    Status: <span className="font-semibold">{v.status}</span> | Cap: {v.maxCapacityKg} kg
                  </p>
                  <p className="text-[11px] text-amber-700">
                    {v.isSimulatedLocation ? 'Simulated GPS Telemetry' : 'Live Device GPS'}
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Order Routes */}
          {orders
            .filter((o) => o.recommendedRoute?.waypoints?.length >= 2 && !['Rejected', 'Cancelled'].includes(o.status))
            .map((o) => (
              <div key={o._id}>
                <Polyline
                  positions={o.recommendedRoute.waypoints}
                  pathOptions={{ color: '#16a34a', weight: 4, opacity: 0.9 }}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-emerald-700">
                        {o.orderId} — {o.recommendedRoute.routeName}
                      </p>
                      <p>
                        {o.recommendedRoute.distanceKm} km | ~{o.recommendedRoute.estimatedTimeMin} min
                      </p>
                      <p className="text-slate-500">{o.recommendedRoute.source}</p>
                    </div>
                  </Popup>
                </Polyline>
                {(o.alternativeRoutes || []).slice(0, 1).map((alt, i) =>
                  alt.waypoints?.length >= 2 ? (
                    <Polyline
                      key={`${o._id}-alt-${i}`}
                      positions={alt.waypoints}
                      pathOptions={{ color: '#0284c7', weight: 2.5, dashArray: '6,6', opacity: 0.7 }}
                    />
                  ) : null
                )}
              </div>
            ))}
        </MapContainer>
      </div>

      {/* Map Legend */}
      <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center gap-4 text-[11px] text-slate-700">
        <span className="font-semibold flex items-center gap-1 text-slate-900">
          <Layers className="w-3.5 h-3.5" /> Map Legend:
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> Critical / Hazard
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-orange-600 inline-block" /> High Risk
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Moderate Risk
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-blue-600 inline-block" /> Supplier Warehouse
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-purple-600 inline-block" /> Delivery Vehicle
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-1 bg-emerald-600 inline-block" /> Recommended Route
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-900 inline-block" /> Blocked Road
        </span>
      </div>
    </div>
  );
}
