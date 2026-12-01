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
  signIn: {
    title: "Welcome to Nell",
    intro: "Nell helps you look after someone, together with the rest of the family.",
    emailLabel: "Your email",
    emailPlaceholder: "you@example.com",
    send: "Send me a sign-in link",
    sending: "Sending…",
    sentTitle: "Check your email",
    sent: (email: string) => `We've sent a link to ${email}. Open it on this phone to sign in.`,
    useDifferentEmail: "Use a different email",
    invalidEmail: "That doesn't look like an email address.",
    failed: "We couldn't send the link. Please check your connection and try again.",
    rateLimited:
      "We've sent a few emails already. Please wait a few minutes, or use the code from the last email we sent.",
    haveCode: "I already have a code",
    codeTitle: "Enter your code",
    codeFieldLabel: "Your code",
    codeIntro: (email: string) => `Type the code from the email we sent to ${email}.`,
    codeLabel: "Or type the code from the email",
    codeHint: "Handy if you opened the email on another device.",
    codeSubmit: "Sign in with code",
    codeChecking: "Checking…",
    codeMalformed: "The code is 6 digits.",
    codeInvalid: "That code didn't work. It may have expired. Ask for a new email.",
  },
  callback: {
    signingIn: "Signing you in…",
    failed: "That link didn't work. It may have expired. Please ask for a new one.",
    tryAgain: "Back to sign in",
  },
  setup: {
    title: "Who are you looking after?",
    yourName: "Your first name",
    yourNameHint: "What they call you, like Sarah",
    theirName: "Their first name",
    theirNameHint: "Like Margaret",
    theirLabel: "What do you call them?",
    theirLabelHint: "Like Mum or Dad. You can leave this blank.",
    save: "Continue",
    saving: "Setting up…",
    missing: "Please fill in both names.",
    failed: "Something went wrong. Please try again.",
  },
  today: {
    empty: (careeLabel: string) => `Nothing here for ${careeLabel} yet.`,
    nextStep: (careeLabel: string) =>
      `Next, you'll send Nell to ${careeLabel}'s phone. Then you'll see how ${careeLabel} is getting on here.`,
    signOut: "Sign out",
  },
} as const;

export const safety = {
  seekHelp: "If it gets worse, call 111 — or 999 in an emergency.",
} as const;
