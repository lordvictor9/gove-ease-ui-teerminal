import React, { useMemo, useState } from 'react';
import { GENERATED_IMAGES, TEHSIL_ROOMS } from '../data/goveaseData';
import { NavPath } from '../types';

interface TehsilDeskNavigationProps {
  onNavigate: (path: NavPath) => void;
  onOpenApplyModal: () => void;
}

export const TehsilDeskNavigation: React.FC<TehsilDeskNavigationProps> = ({
  onNavigate,
  onOpenApplyModal,
}) => {
  const [floor, setFloor] = useState<'ground' | 'first'>('ground');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('room-04');
  const [wheelchairOnly, setWheelchairOnly] = useState(false);

  const floorRooms = useMemo(
    () => TEHSIL_ROOMS.filter((r) => r.floor === floor),
    [floor]
  );

  const selectedRoom =
    TEHSIL_ROOMS.find((r) => r.id === selectedRoomId) ?? floorRooms[0];

  const handleSwitchFloor = (nextFloor: 'ground' | 'first') => {
    setFloor(nextFloor);
    const firstOnFloor = TEHSIL_ROOMS.find((r) => r.floor === nextFloor);
    if (firstOnFloor) setSelectedRoomId(firstOnFloor.id);
  };

  return (
    <section className="w-full py-8 lg:py-12">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-6">
        {/* Header with Aerial Administrative Complex Preview */}
        <div className="bg-surface-card rounded-2xl shadow-lg overflow-hidden border border-border-subtle grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-label-sm text-secondary uppercase tracking-wider mb-1">
                <span className="material-symbols-outlined text-[16px]">explore</span>
                <span>Middleman-Free Indoor Blueprint • Bhopal Sadar Tehsil</span>
              </div>
              <h1 className="text-headline-md lg:text-headline-lg font-headline-lg text-primary">
                Tehsil Desk Wayfinding Map
              </h1>
              <p className="text-body-sm text-on-surface-variant mt-1">
                Tap any room or counter to calculate the direct, tout-free walkpath from Gate 2 with step-by-step directions, or switch to Real-Time Google Maps to scan offices across India.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-surface-container-low p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleSwitchFloor('ground')}
                  className={
                    floor === 'ground'
                      ? 'px-4 py-2 rounded-lg bg-ashoka-navy text-on-primary text-label-sm font-label-sm shadow-sm cursor-pointer'
                      : 'px-4 py-2 rounded-lg text-on-surface-variant text-label-sm font-label-sm hover:text-primary cursor-pointer'
                  }
                >
                  Ground Floor
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchFloor('first')}
                  className={
                    floor === 'first'
                      ? 'px-4 py-2 rounded-lg bg-ashoka-navy text-on-primary text-label-sm font-label-sm shadow-sm cursor-pointer'
                      : 'px-4 py-2 rounded-lg text-on-surface-variant text-label-sm font-label-sm hover:text-primary cursor-pointer'
                  }
                >
                  First Floor
                </button>
              </div>
              <button
                type="button"
                onClick={() => setWheelchairOnly((prev) => !prev)}
                className={`px-3.5 py-2.5 rounded-xl text-label-sm font-label-sm flex items-center gap-1.5 transition-colors cursor-pointer ${
                  wheelchairOnly
                    ? 'bg-emerald-active text-on-primary'
                    : 'bg-surface-container-low text-primary hover:bg-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">
                  accessible
                </span>
                <span>Step-Free Ramp Route</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('live-maps-scanner')}
                className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-saffron-accent to-marigold-gold text-white text-label-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">radar</span>
                <span>Open Real-Time Google Maps</span>
              </button>
            </div>
          </div>
          <div className="lg:col-span-4 relative min-h-[180px] bg-ashoka-navy">
            <img
              src={GENERATED_IMAGES.civicMapAerial}
              alt="Aerial view of Indian District Tehsil campus"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ashoka-navy/90 via-ashoka-navy/40 to-transparent p-3.5 text-white">
              <div className="text-[11px] font-bold uppercase tracking-wider text-marigold-gold">
                Gate 2 Direct Entry
              </div>
              <div className="text-xs text-white/90">
                10 mapped ground &amp; first floor counters with wheelchair ramps
              </div>
            </div>
          </div>
        </div>

        {/* Main Interactive Blueprint + Directions Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive SVG Map */}
          <div className="lg:col-span-8 bg-surface-card p-5 rounded-2xl shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm text-on-surface-variant">
              <span className="font-semibold text-primary">
                {floor === 'ground'
                  ? 'Ground Floor — Revenue Courts, Helpdesk & Stamps'
                  : 'First Floor — Social Welfare, Survey Cell & Vigilance'}
              </span>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-1 bg-saffron-accent inline-block rounded" /> Verified Route
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-active inline-block" /> Selected Desk
                </span>
              </div>
            </div>

            <div className="bg-surface-container-low p-3 rounded-xl overflow-x-auto">
              <svg
                viewBox="0 0 600 260"
                className="w-full min-w-[500px] h-auto bg-surface-card rounded-xl shadow-inner"
                role="img"
                aria-label="Interactive Tehsil Complex Floor Blueprint"
              >
                {/* Grid backdrop */}
                <rect
                  x="8"
                  y="8"
                  width="584"
                  height="244"
                  rx="12"
                  fill="#f8fafc"
                  stroke="#cbd5e1"
                  strokeDasharray="4 3"
                  strokeWidth="1.5"
                />

                {/* Central Corridor label */}
                <rect x="20" y="102" width="450" height="36" rx="4" fill="#f1f5f9" />
                <text
                  x="245"
                  y="124"
                  textAnchor="middle"
                  fill="#64748b"
                  fontFamily="Inter"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="2"
                >
                  {floor === 'ground'
                    ? 'MAIN CITIZEN CORRIDOR • CCTV MONITORED • NO TOUTS ZONE'
                    : 'FIRST FLOOR CORRIDOR • EAST WING ELEVATOR ACCESS'}
                </text>

                {/* Elevator box on first floor */}
                {floor === 'first' && (
                  <g>
                    <rect
                      x="485"
                      y="40"
                      width="90"
                      height="180"
                      rx="8"
                      fill="#ecfdf5"
                      stroke="#059669"
                      strokeWidth="1.5"
                    />
                    <text
                      x="530"
                      y="122"
                      textAnchor="middle"
                      fill="#005137"
                      fontFamily="Outfit"
                      fontSize="11"
                      fontWeight="700"
                    >
                      ELEVATOR
                    </text>
                    <text
                      x="530"
                      y="138"
                      textAnchor="middle"
                      fill="#059669"
                      fontFamily="Inter"
                      fontSize="9"
                    >
                      Step-Free Access
                    </text>
                  </g>
                )}

                {/* Tout warning zone outside Gate 2 (ground floor) */}
                {floor === 'ground' && (
                  <g>
                    <text
                      x="75"
                      y="20"
                      textAnchor="middle"
                      fill="#ba1a1a"
                      fontFamily="Inter"
                      fontSize="8"
                      fontWeight="700"
                    >
                      ▲ BYPASS PRIVATE STALLS OUTSIDE GATE
                    </text>
                  </g>
                )}

                {/* Room Blocks */}
                {floorRooms.map((room) => {
                  const isSelected = room.id === selectedRoom.id;
                  const fill = isSelected
                    ? '#0A2540'
                    : room.category === 'amenity'
                      ? '#ecfdf5'
                      : room.category === 'entry'
                        ? '#fff4ed'
                        : '#ebf5ff';
                  const stroke = isSelected
                    ? '#FF7A00'
                    : room.category === 'amenity'
                      ? '#059669'
                      : '#cbd5e1';
                  return (
                    <g
                      key={room.id}
                      onClick={() => setSelectedRoomId(room.id)}
                      className="cursor-pointer transition-opacity hover:opacity-95"
                    >
                      <rect
                        x={room.x}
                        y={room.y}
                        width={room.width}
                        height={room.height}
                        rx="8"
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isSelected ? 2.5 : 1.2}
                      />
                      <text
                        x={room.x + room.width / 2}
                        y={room.y + room.height / 2 - 4}
                        textAnchor="middle"
                        fill={isSelected ? '#ffffff' : '#000f22'}
                        fontFamily="Outfit"
                        fontSize="11"
                        fontWeight="700"
                      >
                        {room.code}
                      </text>
                      <text
                        x={room.x + room.width / 2}
                        y={room.y + room.height / 2 + 11}
                        textAnchor="middle"
                        fill={isSelected ? '#b0c8eb' : '#43474d'}
                        fontFamily="Inter"
                        fontSize="8.5"
                      >
                        {room.label.length > 22
                          ? `${room.label.slice(0, 20)}…`
                          : room.label}
                      </text>
                    </g>
                  );
                })}

                {/* Active Walkpath */}
                {selectedRoom.floor === floor && (
                  <>
                    <path
                      d={selectedRoom.walkPath}
                      fill="none"
                      stroke={wheelchairOnly ? '#059669' : '#FF7A00'}
                      strokeDasharray="6 4"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    <circle
                      className="animate-ping opacity-70"
                      cx={selectedRoom.pinX}
                      cy={selectedRoom.pinY}
                      r="9"
                      fill="#059669"
                    />
                    <circle
                      cx={selectedRoom.pinX}
                      cy={selectedRoom.pinY}
                      r="5.5"
                      fill="#059669"
                    />
                  </>
                )}
              </svg>
            </div>

            {/* Quick Room Selector Chips */}
            <div className="flex flex-wrap gap-2">
              {floorRooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setSelectedRoomId(room.id)}
                  className={
                    room.id === selectedRoom.id
                      ? 'px-3 py-1.5 rounded-lg bg-ashoka-navy text-on-primary text-label-sm font-label-sm'
                      : 'px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container-high text-primary text-label-sm font-label-sm transition-colors'
                  }
                >
                  {room.code} • {room.label.split(' (')[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Right Panel: Turn-by-Turn Walking Instructions */}
          <div className="lg:col-span-4 bg-surface-card p-6 rounded-2xl shadow-lg space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="px-2.5 py-1 rounded bg-ashoka-navy text-on-primary text-label-sm font-label-sm">
                  {selectedRoom.code}
                </span>
                <span className="text-label-sm text-emerald-active flex items-center gap-1 tabular-nums">
                  <span className="material-symbols-outlined text-[16px]">
                    directions_walk
                  </span>
                  {selectedRoom.estimatedWalkSeconds === 0
                    ? 'Start Point'
                    : `~${selectedRoom.estimatedWalkSeconds} sec walk`}
                </span>
              </div>
              <h2 className="text-title-lg font-title-lg text-primary">
                {selectedRoom.label}
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                {selectedRoom.subtitle}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low space-y-2 text-label-sm">
              {selectedRoom.officerName && (
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant font-normal">In-Charge:</span>
                  <strong className="text-primary">{selectedRoom.officerName}</strong>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant font-normal">Hours:</span>
                <strong className="text-primary tabular-nums">{selectedRoom.timings}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant font-normal">Accessibility:</span>
                <strong className="text-emerald-active">
                  {selectedRoom.wheelchairAccessible ? 'Ramp / Lift Ready' : 'Stairs'}
                </strong>
              </div>
            </div>

            <div>
              <h3 className="text-label-md text-primary mb-2.5">
                Step-by-Step Walking Guide
              </h3>
              <ol className="space-y-2.5">
                {selectedRoom.walkSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-body-sm text-on-surface">
                    <span className="w-6 h-6 rounded-full bg-saffron-subtle text-secondary text-label-sm font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="p-3 rounded-xl bg-emerald-subtle text-on-tertiary-fixed-variant text-label-sm font-normal flex items-start gap-2">
              <span className="material-symbols-outlined text-emerald-active text-[18px] shrink-0">
                verified_user
              </span>
              <span>{selectedRoom.feeNote}</span>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onOpenApplyModal}
                className="w-full py-3 rounded-xl bg-saffron-accent hover:bg-secondary text-on-primary text-label-md font-label-md shadow-sm transition-colors"
              >
                Generate e-Token for {selectedRoom.code}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('live-officer-tracker')}
                className="w-full py-2.5 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-primary text-label-sm font-label-sm transition-colors"
              >
                Check Officer Biometric Attendance
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
