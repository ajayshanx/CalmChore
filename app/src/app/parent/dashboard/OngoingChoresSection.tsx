"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { pillClass } from "@/lib/chores/calendarColours";
import ChildFilter from "@/components/chores/ChildFilter";
import MarkCompleteButton from "./chores/MarkCompleteButton";

const MARK_COMPLETE_ELIGIBLE_STATUSES = ["assigned", "accepted", "incomplete"];

const STATUS_LABELS: Record<string, string> = {
  assigned: "Assigned",
  accepted: "Accepted",
  unverified: "Awaiting review",
  incomplete: "Incomplete",
};

export type DashboardOngoingChore = {
  id: string;
  status: string;
  date: string;
  choreName: string;
  childId: string;
  childLabel: string;
  colour: string;
  isParentManaged: boolean;
};

// Same child-toggle filter as the Chore Calendar (see ChildFilter) — lets a
// parent narrow "Chores Currently Ongoing" down to one or more kids instead
// of always seeing the whole household's list mixed together.
export default function OngoingChoresSection({
  ongoingChores,
  familyChildren,
  today,
}: {
  ongoingChores: DashboardOngoingChore[];
  familyChildren: { id: string; label: string; colour: string }[];
  today: string;
}) {
  const [childFilter, setChildFilter] = useState<Set<string>>(
    () => new Set(familyChildren.map((c) => c.id))
  );

  const visibleChores = useMemo(
    () => ongoingChores.filter((c) => childFilter.has(c.childId)),
    [ongoingChores, childFilter]
  );

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-medium text-calm-green">Chores Currently Ongoing</h2>
        <Link href="/parent/dashboard/calendar" className="text-sm text-calm-green underline">
          View Calendar
        </Link>
      </div>

      {familyChildren.length > 1 && (
        <div className="mb-3">
          <ChildFilter
            familyChildren={familyChildren}
            selected={childFilter}
            onChange={setChildFilter}
            showUnassigned={false}
          />
        </div>
      )}

      {visibleChores.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {visibleChores.map((c) => {
            // Past-due, still-unsubmitted, and not a Parent-Managed child
            // (who already has their own Manage-tab Mark Done flow) — lets
            // a parent record it here too, without opening the Chores tab.
            const canMarkComplete =
              !!c.date &&
              c.date < today &&
              MARK_COMPLETE_ELIGIBLE_STATUSES.includes(c.status) &&
              !c.isParentManaged;
            return (
              <li
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-calm-green/20 bg-white px-4 py-3"
              >
                <div>
                  <p className="font-medium">{c.choreName}</p>
                  <p className="text-sm text-calm-text/60">
                    {c.childLabel}
                    {c.date ? ` · ${c.date}` : ""}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${pillClass(c.colour)}`}>
                    {STATUS_LABELS[c.status] ?? c.status}
                  </span>
                  {canMarkComplete && <MarkCompleteButton assignmentId={c.id} />}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-calm-text/60">
          {ongoingChores.length === 0 ? "Nothing ongoing right now." : "No ongoing chores for the selected child."}
        </p>
      )}
    </section>
  );
}
