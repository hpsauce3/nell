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
  reminder: (name: string, task: string) => `${name}, it's time to ${task}.`,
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
    shareAsk: (carerName: string) =>
      `I'm sorry you're not feeling great. Shall I let ${carerName} know?`,
    shareYes: (carerName: string) => `Yes, tell ${carerName}`,
    shareNo: "No, thank you",
    lowShared: (carerName: string) => `I've let ${carerName} know. Take it easy today.`,
    lowKept: "That's fine. I won't say anything. Take it easy today.",
    savedOffline: "Saved on this phone. It will be sent when you're back online.",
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
    checkedIn: (careeLabel: string, time: string, mood: "good" | "okay" | "low") =>
      `${careeLabel} said hello at ${time}: ${
        mood === "good" ? "feeling good" : mood === "okay" ? "doing okay" : "not feeling so good"
      }.`,
    waiting: (careeLabel: string, by: string) => `${careeLabel} usually says hello by ${by}.`,
    missedDetail: (by: string) => `The check-in time was ${by}.`,
  },
  escalation: {
    nudged: (careeLabel: string) => `Nell has reminded ${careeLabel}.`,
    alerted: "Nell has let everyone in the family know.",
    claim: (careeLabel: string) => `I'll call ${careeLabel} now`,
    youAreCalling: (careeLabel: string) => `You're calling ${careeLabel}.`,
    someoneCalling: (claimer: string, careeLabel: string) => `${claimer} is calling ${careeLabel}.`,
    isFine: (careeLabel: string) => `${careeLabel} is fine`,
    sorted: (outcome: string) => `Sorted: ${outcome}`,
    claimFailed: "Someone else has just said they'll call. Pull down to refresh.",
    ifWorried: (careeLabel: string) =>
      `If you can't reach ${careeLabel} and you're worried, call 999.`,
  },
  notifications: {
    checkinNudge: "Good morning. Nell would love to hear how you are.",
    missedCheckinAlert: (careeLabel: string) => `${careeLabel} hasn't said hello this morning.`,
    escalationClaimed: (claimer: string, careeLabel: string) =>
      `${claimer} is calling ${careeLabel}.`,
    escalationResolved: (careeLabel: string) => `${careeLabel} is fine.`,
    checkedInLate: (careeLabel: string) => `${careeLabel} has said hello.`,
  },
  activity: {
    open: "Who did what",
    title: "Who did what",
    intro: (careeLabel: string) =>
      `Everything done in ${careeLabel}'s circle, newest first. Only you can see this.`,
    empty: "Nothing has happened yet.",
    failed: "Couldn't load this.",
    retry: "Try again",
    older: "Show older",
    today: "Today",
    yesterday: "Yesterday",
    you: "You",
    nell: "Nell",
    /** One line. `who` is already "You", "Nell" or a label; `task` is the task's title. */
    line: (a: {
      action: string;
      who: string;
      careeLabel: string;
      byCaree: boolean;
      byMe: boolean;
      task: string | null;
    }): string => {
      const task = a.task ? `"${a.task}"` : "a task";
      switch (a.action) {
        case "create_circle":
          return `${a.who} set up ${a.careeLabel}'s circle`;
        case "issue_pairing_link":
          return `${a.who} made a code for ${a.careeLabel}'s phone`;
        case "pair_device":
          return `Nell was set up on ${a.careeLabel}'s phone`;
        case "add_task":
          return `${a.who} added ${task}`;
        case "tick_task":
          return `${a.who} ticked off ${task}`;
        case "untick_task":
          return `${a.who} unticked ${task}`;
        case "check_in":
          return `${a.who} said hello`;
        case "raise_item":
          return `${a.careeLabel} said the family could know how they're feeling`;
        case "escalation_waiting":
          return `Nell noticed ${a.careeLabel} hadn't said hello yet`;
        case "escalation_nudged":
          return `Nell reminded ${a.careeLabel} to say hello`;
        case "escalation_called":
          return `Nell would have rung ${a.careeLabel} (calls aren't set up yet)`;
        case "escalation_circle_alerted":
          return "Nell let the family know";
        case "escalation_claimed":
          return a.byMe
            ? `You said you'd call ${a.careeLabel}`
            : `${a.who} said they'd call ${a.careeLabel}`;
        case "escalation_resolved":
          return a.byCaree
            ? `${a.careeLabel} said hello, so Nell stood everyone down`
            : `${a.who} said ${a.careeLabel} is fine`;
        default:
          return `${a.who} made a change`;
      }
    },
  },
  raised: {
    heading: "Things to know",
    lowMood: (careeName: string) => `${careeName} isn't feeling so good this morning.`,
    sharedBy: (careeLabel: string) => `${careeLabel} said you could know`,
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
  herDay: {
    title: (careeLabel: string) => `${careeLabel}'s day`,
    add: (careeLabel: string) => `+ Add to ${careeLabel}'s day`,
    empty: (careeLabel: string) => `Nothing on ${careeLabel}'s day yet.`,
    doneStatus: "Done",
    notDone: "Not ticked yet",
    noTick: "No tick needed",
  },
  addTask: {
    title: (careeLabel: string) => `Add to ${careeLabel}'s day`,
    what: "What is it?",
    whatHint: "Short and clear, like Put the bins out",
    when: "When?",
    today: "Today",
    tomorrow: "Tomorrow",
    anytime: "Any time",
    time: "Time",
    repeat: "How often?",
    once: "Just once",
    daily: "Every day",
    weekly: "Every week",
    weekdays: { MO: "Mon", TU: "Tue", WE: "Wed", TH: "Thu", FR: "Fri", SA: "Sat", SU: "Sun" },
    askToTick: (careeLabel: string) => `Ask ${careeLabel} to tick it off`,
    notifyIfMissed: "Tell me if it isn't ticked off",
    preview: "Nell will say:",
    save: "Add it",
    saving: "Adding…",
    missingTitle: "Please say what it is.",
    failed: "That didn't save. Please try again.",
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
