// Every user-facing and spoken string lives here (CLAUDE.md non-negotiable 7).
// Screen text and spoken text must match, so each entry carries both when they differ.

export const caree = {
  home: {
    title: "Your day",
    greeting: (name: string) => `Hello, ${name}.`,
    nothingYet: "Nothing on your day yet. Your family will add things soon.",
    anytime: "Any time today",
    allDone: "That's everything for today. Well done.",
    savedOffline: "Saved on this phone. It will reach your family when you're back online.",
    comingSoon: "Nell will be able to do this soon.",
    couldNotLoad: "Nell couldn't load your day just now. Showing what she saved earlier.",
    talkToNell: "Talk to Nell",
    needHelp: "I need help",
    callSomeone: "Call someone",
    done: "Done",
  },
  task: {
    ticked: "Ticked off",
  },
  pairing: {
    settingUp: "Setting up Nell…",
    failed: "That code didn't work. Please ask your family for a new one.",
    tryAgain: "Try again",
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
    sendToPhone: (careeLabel: string) => `Send Nell to ${careeLabel}'s phone`,
  },
  pair: {
    title: (careeLabel: string) => `Send Nell to ${careeLabel}'s phone`,
    step1: (careeLabel: string) => `On ${careeLabel}'s phone, install Nell.`,
    step2: "Then scan this code with that phone's camera, or send the link.",
    qrLabel: (careeLabel: string) => `QR code to set up Nell on ${careeLabel}'s phone`,
    share: "Send the link",
    shareMessage: (careeLabel: string, link: string, code: string) =>
      `Here's Nell for ${careeLabel}'s phone. Open this link on that phone: ${link}\nIf asked, the code is ${code}.`,
    orType: "Or type this code on the phone:",
    expiry: "This code works once and lasts 24 hours.",
    newCode: "Make a new code",
    making: "Making a code…",
    failed: "We couldn't make a code. Please try again.",
    done: "Done",
  },
  enterCode: {
    link: "Setting up Nell on someone's phone? Enter their code",
    title: "Enter the code",
    intro: "Type the code from the family member who set up Nell.",
    label: "Code",
    submit: "Set up this phone",
    malformed: "The code is 8 letters and numbers, like AB3K-7MQP.",
  },
} as const;

export const safety = {
  seekHelp: "If it gets worse, call 111 — or 999 in an emergency.",
} as const;
