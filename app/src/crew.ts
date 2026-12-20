// Who's aboard, from the chat log. The game only logs people coming aboard after you did, so the
// list is "since you boarded", not necessarily everyone on the ship.
import { parseLine, type LogEvent } from "./logparse";

export interface CrewMember {
  pirate: string;
  role: "crew" | "jobber";
  status: "aboard" | "left" | "planked";
  since: string; // game time they came aboard
  changedAt: string; // game time of the last change
}

export interface Crew {
  members: Record<string, CrewMember>;
  jobbers: string[]; // took a job this voyage (the job line usually comes just before boarding)
  applicants?: Record<string, string>; // applied for the posted job (pirate → game time), until they board
  vessel?: string;   // the ship this list is for: going back aboard it carries on
  leftAt?: number;   // when we stepped off (ms): more than 30 minutes away and the list starts over
}

export const emptyCrew = (): Crew => ({ members: {}, jobbers: [], applicants: {} });

/** Updates the crew list from one log event. Returns the same object if nothing changed. */
export function nextCrew(crew: Crew, e: LogEvent): Crew {
  switch (e.kind) {
    case "goingAboard": {
      // Back aboard the same ship (stepped off for a minute, or a crash): carry on. Another ship: a fresh list.
      // (1.5.9: every boarding, log-in or leaving the ship used to wipe it.)
      if (crew.vessel && crew.vessel.toLowerCase() === e.vessel.toLowerCase()) return crew.leftAt ? { ...crew, leftAt: undefined } : crew;
      return { ...emptyCrew(), vessel: e.vessel };
    }
    case "ferry":
      // Off to another island: a fresh list.
      return Object.keys(crew.members).length || crew.jobbers.length || Object.keys(crew.applicants ?? {}).length || crew.vessel ? emptyCrew() : crew;
    case "applied":
      return { ...crew, applicants: { ...(crew.applicants ?? {}), [e.pirate]: e.time } };
    case "jobTaken": {
      const jobbers = crew.jobbers.includes(e.pirate) ? crew.jobbers : [...crew.jobbers, e.pirate];
      const m = crew.members[e.pirate];
      const members = m && m.role !== "jobber" ? { ...crew.members, [e.pirate]: { ...m, role: "jobber" as const } } : crew.members;
      return { ...crew, members, jobbers }; // keeps the ship, applicants and leftAt (1.6.5: they were dropped)
    }
    case "boarded": {
      const { [e.pirate]: _gone, ...applicants } = crew.applicants ?? {};
      return {
        ...crew,
        applicants,
        members: {
          ...crew.members,
          [e.pirate]: {
            pirate: e.pirate,
            role: crew.jobbers.includes(e.pirate) ? "jobber" : "crew",
            status: "aboard",
            since: e.time,
            changedAt: e.time,
          },
        },
      };
    }
    case "left": {
      const m = crew.members[e.pirate];
      if (!m || m.status !== "aboard") return crew;
      return { ...crew, members: { ...crew.members, [e.pirate]: { ...m, status: "left", changedAt: e.time } } };
    }
    case "planked": {
      const m = crew.members[e.pirate] ?? { pirate: e.pirate, role: "crew" as const, since: e.time };
      return { ...crew, members: { ...crew.members, [e.pirate]: { ...m, status: "planked", changedAt: e.time } } };
    }
    default:
      return crew;
  }
}

/** The crew list from a stretch of log (used when the app starts or switches pirates). */
export function crewFromLines(lines: string[]): Crew {
  let crew = emptyCrew();
  for (const line of lines) {
    const e = parseLine(line);
    if (e) crew = nextCrew(crew, e);
  }
  return crew;
}

export const aboardNow = (crew: Crew) =>
  Object.values(crew.members).filter((m) => m.status === "aboard").sort((a, b) => a.pirate.localeCompare(b.pirate));
export const gone = (crew: Crew) =>
  Object.values(crew.members).filter((m) => m.status !== "aboard").sort((a, b) => b.changedAt.localeCompare(a.changedAt));

export const applicantsNow = (crew: Crew) =>
  Object.entries(crew.applicants ?? {}).map(([pirate, at]) => ({ pirate, at })).sort((a, b) => b.at.localeCompare(a.at));

/** The crew list as a hand-off code carries it: who's aboard, left or planked, and since when, on which ship. */
export interface CrewSnapshot {
  vessel?: string;
  members: Record<string, { role: "crew" | "jobber"; status: "aboard" | "left" | "planked"; since: string }>;
  jobbers: string[];
}

export const crewSnapshot = (crew: Crew): CrewSnapshot => ({
  ...(crew.vessel ? { vessel: crew.vessel } : {}),
  members: Object.fromEntries(Object.values(crew.members).map((m) => [m.pirate, { role: m.role, status: m.status, since: m.since }])),
  jobbers: [...crew.jobbers],
});

/** Someone else's crew list (from a hand-off code) added to ours: it fills in pirates who came aboard before we did.
 *  Our own log wins for anyone on both lists. Another ship's list is ignored. */
export function mergeCrew(mine: Crew, theirs: CrewSnapshot): Crew {
  if (mine.vessel && theirs.vessel && mine.vessel.toLowerCase() !== theirs.vessel.toLowerCase()) return mine;
  const members = { ...mine.members };
  for (const [pirate, m] of Object.entries(theirs.members)) {
    if (!members[pirate]) members[pirate] = { pirate, role: m.role, status: m.status, since: m.since, changedAt: m.since };
  }
  const jobbers = [...mine.jobbers, ...theirs.jobbers.filter((j) => !mine.jobbers.includes(j))];
  return { ...mine, members, jobbers, vessel: mine.vessel ?? theirs.vessel };
}
