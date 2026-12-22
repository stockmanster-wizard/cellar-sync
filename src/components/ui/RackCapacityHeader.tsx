import React from 'react';
import { SlidersHorizontal } from 'lucide-react';

export interface RackCapacityHeaderProps {
  rackId: string;
  rackName: string;
  occupiedSlots: number;
  totalSlots: number;
  onManageRacks?: () => void;
}

export const RackCapacityHeader: React.FC<RackCapacityHeaderProps> = ({
  rackId,
  rackName,
  occupiedSlots,
  totalSlots,
  onManageRacks,
}) => {
  const percentage = totalSlots > 0 ? Math.round((occupiedSlots / totalSlots) * 100) : 0;

  return (
    <div data-rack-id={rackId} className="w-full flex flex-col gap-2.5">
      {/* 3px Top Hairline Progress Rule */}
      <div
        className="w-full h-[3px] bg-[#EFECE5] rounded-full overflow-hidden"
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${rackName} capacity`}
      >
        <div
          className="h-full bg-[#6B1D2A] rounded-full transition-all duration-300"
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Compact Horizontal Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0 flex-1">
          <h2 className="font-serif text-lg font-semibold text-[#1A1917] truncate">
            {rackName}
          </h2>
          <span className="text-xs font-medium text-[#57534E] tabular-nums whitespace-nowrap">
            {occupiedSlots} of {totalSlots} slots filled
          </span>
        </div>

        {onManageRacks && (
          <button
            type="button"
            onClick={onManageRacks}
            aria-label="Manage Racks"
            title="Rack Settings"
            className="min-h-10 min-w-10 px-2.5 rounded-xl border border-[#E4E1D8] bg-[#FDFCFA] hover:bg-[#EFECE5] text-[#57534E] hover:text-[#1A1917] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Settings</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default RackCapacityHeader;
