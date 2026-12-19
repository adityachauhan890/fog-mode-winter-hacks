import { useState, type FormEvent } from "react";
import type { MobilityPreset, PlatformTransferScenario } from "@fogmode/engine";
import { ulid } from "ulid";
import type { JourneyInput } from "../lib/journey.js";

const MOBILITY_OPTIONS: { value: MobilityPreset; label: string }[] = [
  { value: "SOLO_LIGHT", label: "Solo, light luggage" },
  { value: "HEAVY_LUGGAGE", label: "Heavy luggage" },
  { value: "ELDERLY_WHEELCHAIR", label: "Elderly / wheelchair" },
];

const SCENARIO_OPTIONS: { value: PlatformTransferScenario; label: string }[] = [
  { value: "SAME_PLATFORM", label: "Same platform" },
  { value: "ADJACENT_PLATFORM", label: "Adjacent platform" },
  { value: "FOOT_OVER_BRIDGE", label: "Foot-over-bridge" },
  { value: "ELEVATOR_LIFT", label: "Elevator / lift" },
];

function toLocalInputValue(epochMs: number): string {
  const d = new Date(epochMs - new Date().getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

function fromLocalInputValue(value: string): number {
  return new Date(value).getTime();
}

const fieldClass =
  "w-full rounded-md border border-slate-700/60 bg-canvas/60 px-2.5 py-1.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-frost/60 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-slate-500";

export interface JourneyFormProps {
  onCreate: (journey: JourneyInput) => void;
}

export function JourneyForm({ onCreate }: JourneyFormProps) {
  const now = Date.now();
  const [fromStation, setFromStation] = useState("NDLS");
  const [junctionStation, setJunctionStation] = useState("CNB");
  const [toStation, setToStation] = useState("LKO");
  const [arrivalAtJunction, setArrivalAtJunction] = useState(toLocalInputValue(now + 60 * 60_000));
  const [departureFromJunction, setDepartureFromJunction] = useState(toLocalInputValue(now + 90 * 60_000));
  const [mobilityPreset, setMobilityPreset] = useState<MobilityPreset>("SOLO_LIGHT");
  const [platformTransferScenario, setPlatformTransferScenario] = useState<PlatformTransferScenario>("SAME_PLATFORM");
  const [isFogActive, setIsFogActive] = useState(true);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const arrival = fromLocalInputValue(arrivalAtJunction);
    const departure = fromLocalInputValue(departureFromJunction);

    onCreate({
      journeyId: ulid(),
      legs: [
        {
          trainNumber: "USER-LEG-1",
          fromStationCode: fromStation.toUpperCase(),
          toStationCode: junctionStation.toUpperCase(),
          scheduledDepartureEpochMs: arrival - 2 * 60 * 60_000,
          scheduledArrivalEpochMs: arrival,
        },
        {
          trainNumber: "USER-LEG-2",
          fromStationCode: junctionStation.toUpperCase(),
          toStationCode: toStation.toUpperCase(),
          scheduledDepartureEpochMs: departure,
          scheduledArrivalEpochMs: departure + 2 * 60 * 60_000,
        },
      ],
      mobilityPreset,
      platformTransferScenario,
      isFogActive,
      alternateTrains: [],
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-700/60 bg-elevated p-5">
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">
          <span className={labelClass}>From</span>
          <input value={fromStation} onChange={(e) => setFromStation(e.target.value)} className={`${fieldClass} uppercase`} maxLength={5} />
        </label>
        <label className="text-sm">
          <span className={labelClass}>Junction</span>
          <input
            value={junctionStation}
            onChange={(e) => setJunctionStation(e.target.value)}
            className={`${fieldClass} uppercase`}
            maxLength={5}
          />
        </label>
        <label className="text-sm">
          <span className={labelClass}>To</span>
          <input value={toStation} onChange={(e) => setToStation(e.target.value)} className={`${fieldClass} uppercase`} maxLength={5} />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          <span className={labelClass}>Arrival at junction</span>
          <input
            type="datetime-local"
            value={arrivalAtJunction}
            onChange={(e) => setArrivalAtJunction(e.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="text-sm">
          <span className={labelClass}>Connecting departure</span>
          <input
            type="datetime-local"
            value={departureFromJunction}
            onChange={(e) => setDepartureFromJunction(e.target.value)}
            className={fieldClass}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          <span className={labelClass}>Mobility / luggage</span>
          <select
            value={mobilityPreset}
            onChange={(e) => setMobilityPreset(e.target.value as MobilityPreset)}
            className={fieldClass}
          >
            {MOBILITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className={labelClass}>Platform transfer</span>
          <select
            value={platformTransferScenario}
            onChange={(e) => setPlatformTransferScenario(e.target.value as PlatformTransferScenario)}
            className={fieldClass}
          >
            {SCENARIO_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-400">
        <input type="checkbox" checked={isFogActive} onChange={(e) => setIsFogActive(e.target.checked)} className="accent-frost" />
        Winter fog active (adds the crowd/fog multiplier to the transfer buffer)
      </label>

      <button
        type="submit"
        className="w-full rounded-md border border-frost/40 bg-frost/10 px-4 py-2 text-sm font-semibold text-frost transition hover:bg-frost/20"
      >
        Check my connection
      </button>
    </form>
  );
}
