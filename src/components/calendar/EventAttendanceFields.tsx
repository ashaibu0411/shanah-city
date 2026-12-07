"use client";

export type EventAttendanceFormState = {
  attendanceEnabled: boolean;
  attendanceOpenTime: string;
  attendanceCloseTime: string;
};

export function defaultEventAttendanceFormState(): EventAttendanceFormState {
  return { attendanceEnabled: false, attendanceOpenTime: "", attendanceCloseTime: "" };
}

export function eventAttendanceFormToPayload(state: EventAttendanceFormState) {
  return {
    attendanceEnabled: state.attendanceEnabled,
    attendanceOpenTime: state.attendanceEnabled ? state.attendanceOpenTime : null,
    attendanceCloseTime: state.attendanceEnabled ? state.attendanceCloseTime : null,
  };
}

export function EventAttendanceFields({
  state,
  onChange,
}: {
  state: EventAttendanceFormState;
  onChange: (state: EventAttendanceFormState) => void;
}) {
  return (
    <div className="rounded-2xl border border-night-900/10 bg-white p-4 sm:col-span-2 dark:border-white/10 dark:bg-white/5">
      <label className="flex min-h-12 items-start gap-3 text-base text-night-900 dark:text-sand-50">
        <input
          type="checkbox"
          className="mt-1"
          checked={state.attendanceEnabled}
          onChange={(event) => onChange({ ...state, attendanceEnabled: event.target.checked })}
        />
        <span>
          <span className="font-semibold">Enable attendance check-in</span>
          <span className="mt-1 block text-sm text-night-600 dark:text-sand-300">
            Members can check in during these Denver times. Use a calendar date so attendance is assigned to this event.
          </span>
        </span>
      </label>
      {state.attendanceEnabled ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold text-night-800 dark:text-sand-100">
            Opens
            <input
              type="time"
              required
              value={state.attendanceOpenTime}
              onChange={(event) => onChange({ ...state, attendanceOpenTime: event.target.value })}
              className="mt-1 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50"
            />
          </label>
          <label className="text-sm font-semibold text-night-800 dark:text-sand-100">
            Closes
            <input
              type="time"
              required
              value={state.attendanceCloseTime}
              onChange={(event) => onChange({ ...state, attendanceCloseTime: event.target.value })}
              className="mt-1 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50"
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
