// Every user-facing and spoken string lives here (CLAUDE.md non-negotiable 7).
// Screen text and spoken text must match, so each entry carries both when they differ.

export const caree = {
  home: {
    title: "Your day",
    talkToNell: "Talk to Nell",
    needHelp: "I need help",
    callSomeone: "Call someone",
    done: "Done",
  },
  task: {
    ticked: "Ticked off",
  },
  checkIn: {
    question: "How are you feeling this morning?",
    good: "I'm feeling good",
    okay: "I'm okay",
    low: "Not so good",
    saidHello: (carerName: string) => `You've said hello. ${carerName} can see.`,
  },
  taskSource: {
    routine: "Every day",
    calendar: "From your calendar",
    carer: (carerName: string) => `${carerName} added this`,
    agency: (agencyName: string) => `${agencyName} visit`,
    caree: "You added this",
  },
} as const;

export const carer = {
  tabs: { today: "Today", herDay: "Her day", followUps: "Follow-ups", circle: "Circle" },
  task: {
    markDone: "Mark done",
    done: "Done",
  },
  status: {
    notYet: (careeLabel: string) => `${careeLabel} hasn't said hello this morning`,
    claimCall: "I'll call her now",
  },
} as const;

export const safety = {
  seekHelp: "If it gets worse, call 111 — or 999 in an emergency.",
} as const;
