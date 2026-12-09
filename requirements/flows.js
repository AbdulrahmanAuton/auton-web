// User flows, one per section (9 Dec 2026). Drafted from the requirements; review in the Flows view.
window.FLOWS = [
{
"id": "M1",
"actor": "Business user",
"title": "Sign in",
"summary": "Signs in once with the work account and lands where they meant to go.",
"mermaid": "flowchart TD\n  S([Opens Auton or a shared link])\n  A[Send to organisation sign in]\n  X{Identity provider reachable?}\n  X1[Show sign in unavailable, retry]\n  B(Signs in with work account)\n  C{Account set up and active?}\n  D[Show who to contact]\n  E1([Asks the contact for access])\n  F{Came from a link?}\n  Y{Item exists and still visible?}\n  G[Open the linked item]\n  H[Open the inbox]\n  L{Change language?}\n  I(Picks Arabic or English)\n  J[Switch text and layout direction]\n  K(Signs out)\n  E2([Signed out])\n  S --> A\n  A --> X\n  X -->|No| X1\n  X1 --> A\n  X -->|Yes| B\n  B --> C\n  C -->|No| D\n  D --> E1\n  C -->|Yes| F\n  F -->|Yes| Y\n  Y -->|Yes| G\n  Y -->|No| H\n  F -->|No| H\n  G --> L\n  H --> L\n  L -->|Yes| I\n  I --> J\n  J --> K\n  L -->|No| K\n  K --> E2",
"reqs": [
"M1.1",
"M1.2",
"M1.3",
"M1.4",
"M1.5",
"M1.6",
"M1.8"
],
"open": [
"D1",
"D2"
]
},
{
"id": "M2",
"actor": "Business user",
"title": "Inbox",
"summary": "Sees every waiting decision from every agent in one list and opens the one to act on.",
"mermaid": "flowchart TD\n  S([Opens the inbox])\n  A[Gather items from every agent]\n  P{All sources loaded?}\n  P1[Mark missing sources and last update]\n  N{Item needs a decision?}\n  K[Hold it for the digest]\n  E3([Reads it in the digest])\n  B{Any items waiting?}\n  C[Show an empty inbox]\n  E1([Nothing to decide])\n  D[List agent, action, risk, due, cost]\n  F[Mark items received as deputy]\n  G(Filters or sorts the list)\n  H{Any matching items?}\n  I[Show no matches with clear filters]\n  J(Opens an item)\n  E2([Decision packet opens])\n  S --> A\n  A --> P\n  P -->|No| P1\n  P1 --> N\n  P -->|Yes| N\n  N -->|No| K\n  K --> E3\n  N -->|Yes| B\n  B -->|No| C\n  C --> E1\n  B -->|Yes| D\n  D --> F\n  F --> G\n  G --> H\n  H -->|No| I\n  I --> G\n  H -->|Yes| J\n  J --> E2",
"reqs": [
"M2.1",
"M2.2",
"M2.3",
"M2.4",
"M2.5",
"M2.6"
],
"open": []
},
{
"id": "M3",
"actor": "Business user",
"title": "Review a decision",
"summary": "Checks the proposal and its evidence, then approves, edits, declines, asks for more or takes over.",
"mermaid": "flowchart TD\n  S([Opens an item from inbox or card])\n  A{High risk item on a card?}\n  A1[Send them to Auton to decide]\n  B{Allowed to decide this item?}\n  B1[Show the separation of duties reason]\n  E1([Not decided by them])\n  H{Highest risk item?}\n  I(Enters own estimate first)\n  C[Show proposal, evidence, doubts, undo path]\n  J{Which response?}\n  K(Edits the proposal)\n  V{Item still open and unchanged?}\n  V1[Show it was not applied and why]\n  P[Run the approved action once]\n  F{Action done in full?}\n  F1[Show what was done and undone]\n  N[Agent works on and resends]\n  E2([Decision recorded])\n  S --> A\n  A -->|Yes| A1\n  A1 --> B\n  A -->|No| B\n  B -->|No| B1\n  B1 --> E1\n  B -->|Yes| H\n  H -->|Yes| I\n  I --> C\n  H -->|No| C\n  C --> J\n  J -->|Approve| V\n  J -->|Edit then approve| K\n  K --> V\n  J -->|Decline with reason| E2\n  J -->|Take over| E2\n  J -->|Ask for more| N\n  N --> C\n  V -->|No| V1\n  V1 --> E1\n  V -->|Yes| P\n  P --> F\n  F -->|No| F1\n  F1 --> E2\n  F -->|Yes| E2",
"reqs": [
"M3.1",
"M3.2",
"M3.3",
"M3.4",
"M3.5",
"M3.6",
"M3.7",
"M3.8",
"M3.9",
"M3.10",
"M3.11",
"M3.12",
"M3.15"
],
"open": [
"D6"
]
},
{
"id": "M4",
"actor": "Business user",
"title": "Delegate",
"summary": "Names a deputy for an absence or passes one item, so nothing waits on them.",
"mermaid": "flowchart TD\n  S([Will be away or cannot decide])\n  A{Cover a period or one item?}\n  B(Names a deputy and dates)\n  D[Save the cover period]\n  E[Route new items to the deputy]\n  X{Deputy still able to decide?}\n  Y[Route to next approver and tell]\n  F[Route back when the period ends]\n  E1([Items keep moving])\n  G(Opens the item to pass on)\n  H(Picks a colleague)\n  I{Colleague allowed to decide it?}\n  J[Show they cannot take it]\n  K[Move the item to their inbox]\n  E2([Colleague now holds the item])\n  S --> A\n  A -->|Period| B\n  B --> D\n  D --> E\n  E --> X\n  X -->|Yes| F\n  X -->|No| Y\n  Y --> F\n  F --> E1\n  A -->|One item| G\n  G --> H\n  H --> I\n  I -->|No| J\n  J --> H\n  I -->|Yes| K\n  K --> E2",
"reqs": [
"M4.1",
"M4.2",
"M4.3",
"M4.4"
],
"open": []
},
{
"id": "M5",
"actor": "Business user",
"title": "Ask an agent for work",
"summary": "Briefs an agent in their own words, checks its restated brief and plan, then starts the run.",
"mermaid": "flowchart TD\n  S([Wants work done])\n  A[List agents they may use]\n  B{Any agent available?}\n  B1[Show that no agent is available]\n  E1([No request made])\n  C(Describes request, adds files, libraries)\n  F[Restate it as a brief]\n  G{Brief looks right?}\n  H(Edits the brief)\n  I[Show the plan]\n  J{Go ahead?}\n  Q{Cost within cap and budget?}\n  Q1[Show the cost over the limit]\n  V{Agent still available?}\n  V1[Keep the request as a draft]\n  K[Start the run]\n  E2([Request cancelled])\n  E3([Run starts])\n  S --> A\n  A --> B\n  B -->|No| B1\n  B1 --> E1\n  B -->|Yes| C\n  C --> F\n  F --> G\n  G -->|No| H\n  H --> F\n  G -->|Yes| I\n  I --> J\n  J -->|Edit| H\n  J -->|Cancel| E2\n  J -->|Proceed| Q\n  Q -->|No| Q1\n  Q1 --> H\n  Q -->|Yes| V\n  V -->|No| V1\n  V1 --> E1\n  V -->|Yes| K\n  K --> E3",
"reqs": [
"M5.1",
"M5.2",
"M5.3",
"M5.4",
"M5.5",
"M5.6"
],
"open": [
"D7"
]
},
{
"id": "M6",
"actor": "Business user",
"title": "Follow work in progress",
"summary": "Watches their runs step by step, stops one if needed, and receives the approved result.",
"mermaid": "flowchart TD\n  S([Opens work in progress])\n  A{Any runs in progress?}\n  A1[Show no runs in progress]\n  E1([Nothing running])\n  B[List runs with step, next, cost]\n  C(Opens a run)\n  W{Waiting or paused?}\n  W1[Show what it waits on, since when]\n  D{Wants to stop it?}\n  F(Stops the run)\n  G[Show actions taken and undo options]\n  H{Run completes?}\n  H1[Show why, keep partial results]\n  R{Retry it?}\n  I{Approver approves the result?}\n  J[Deliver result stamped agent and approver]\n  E2([Run ended])\n  E3([Result received])\n  S --> A\n  A -->|No| A1\n  A1 --> E1\n  A -->|Yes| B\n  B --> C\n  C --> W\n  W -->|Yes| W1\n  W1 --> D\n  W -->|No| D\n  D -->|Yes| F\n  F --> G\n  G --> E2\n  D -->|No| H\n  H -->|No| H1\n  H1 --> R\n  R -->|Yes| B\n  R -->|No| E2\n  H -->|Yes| I\n  I -->|No| E2\n  I -->|Yes| J\n  J --> E3",
"reqs": [
"M6.1",
"M6.2",
"M6.3",
"M6.4",
"M6.5",
"M6.6",
"M6.7",
"M6.8"
],
"open": []
},
{
"id": "M7",
"actor": "Business user",
"title": "Own an agent",
"summary": "Keeps the agents they own staffed, within limits, paused or handed on when needed.",
"mermaid": "flowchart TD\n  S([Opens agents they own])\n  S2([Gets a tool or source change alert])\n  A{Owns any agents?}\n  E1([No agents to manage])\n  B[List agents, reviewer, deputy, status]\n  C(Opens an agent)\n  C2[Show quality, corrections, decisions, cost]\n  D{What to change?}\n  F(Names reviewer and deputy)\n  G(Sets log, notify or approve per action)\n  H{Within admin limits?}\n  H1[Show the admin limit]\n  R{Stopped by an admin?}\n  R1[Show who stopped it and why]\n  J(Names a new owner)\n  K{New owner accepts?}\n  SV[Apply and record the change]\n  E2([Agent updated])\n  S --> A\n  A -->|No| E1\n  A -->|Yes| B\n  B --> C\n  S2 --> C\n  C --> C2\n  C2 --> D\n  D -->|People| F\n  F --> SV\n  D -->|Approvals| G\n  G --> H\n  H -->|No| H1\n  H1 --> G\n  H -->|Yes| SV\n  D -->|Pause| SV\n  D -->|Resume| R\n  R -->|Yes| R1\n  R1 --> C\n  R -->|No| SV\n  D -->|Hand over| J\n  J --> K\n  K -->|No| C\n  K -->|Yes| SV\n  SV --> E2",
"reqs": [
"M7.1",
"M7.2",
"M7.3",
"M7.4",
"M7.5",
"M7.6",
"M7.7",
"M7.8"
],
"open": [
"D29"
]
},
{
"id": "M8",
"actor": "Business user",
"title": "History",
"summary": "Finds a past decision with its evidence and exports it as one pack.",
"mermaid": "flowchart TD\n  S([Opens history])\n  A(Searches past decisions)\n  B[Search own and owned agent decisions]\n  C{Any results?}\n  C1[Show no matching decisions]\n  D(Opens a decision)\n  F[Show outcome, decider and evidence]\n  G{Export it?}\n  H[Build pack with evidence they may see]\n  L{Too large to download now?}\n  L1[Send an expiring link when ready]\n  E1([Pack downloaded])\n  E2([Done reviewing])\n  S --> A\n  A --> B\n  B --> C\n  C -->|No| C1\n  C1 --> A\n  C -->|Yes| D\n  D --> F\n  F --> G\n  G -->|Yes| H\n  H --> L\n  L -->|Yes| L1\n  L1 --> E1\n  L -->|No| E1\n  G -->|No| E2",
"reqs": [
"M8.1",
"M8.2",
"M8.4",
"M8.5"
],
"open": []
},
{
"id": "M9",
"actor": "Business user",
"title": "Notifications",
"summary": "Chooses where and when to hear about items, then gets reminders and escalation notices there.",
"mermaid": "flowchart TD\n  S([Opens notification settings])\n  A(Chooses channels)\n  B{Channel available to them?}\n  B1[Show channel not available]\n  C(Sets quiet hours)\n  D[Save preferences]\n  E1([Preferences saved])\n  S2([Item due, escalated or run done])\n  G{Inside quiet hours?}\n  U{Due or escalates before they end?}\n  H[Hold until quiet hours end]\n  I[Send notice on chosen channels]\n  X{Delivered?}\n  X1[Send in Auton and other channels]\n  E2([User is told in time])\n  S --> A\n  A --> B\n  B -->|No| B1\n  B1 --> A\n  B -->|Yes| C\n  C --> D\n  D --> E1\n  S2 --> G\n  G -->|Yes| U\n  U -->|Yes| I\n  U -->|No| H\n  H --> I\n  G -->|No| I\n  I --> X\n  X -->|No| X1\n  X1 --> E2\n  X -->|Yes| E2",
"reqs": [
"M9.1",
"M9.2",
"M9.3",
"M9.4",
"M9.5",
"M9.6"
],
"open": [
"D6"
]
},
{
"id": "F1",
"actor": "Auton FDE",
"title": "Access a customer",
"summary": "Gets time limited, logged access to a customer only after its admin grants it.",
"mermaid": "flowchart TD\n  S([Needs to work at a customer])\n  A(Signs in with Auton sign in)\n  B(Requests access to the customer)\n  C[Send request to customer admin]\n  D{Admin grants access?}\n  D1[Show the request was declined]\n  E1([No access])\n  F[Open customer for granted time]\n  G(Works in the named customer workspace)\n  H[Log every action]\n  I{Grant still valid?}\n  X{Extension granted before the end?}\n  J[End access, keep drafts unapplied]\n  E2([Access closed])\n  S --> A\n  A --> B\n  B --> C\n  C --> D\n  D -->|No| D1\n  D1 --> E1\n  D -->|Yes| F\n  F --> G\n  G --> H\n  H --> I\n  I -->|Yes| G\n  I -->|No| X\n  X -->|Yes| F\n  X -->|No| J\n  J --> E2",
"reqs": [
"F1.1",
"F1.2",
"F1.3",
"F1.5",
"F1.6"
],
"open": [
"D4"
]
},
{
"id": "F2",
"actor": "Auton FDE",
"title": "Discover",
"summary": "Records the workflow, its decision points and today's baseline before building.",
"mermaid": "flowchart TD\n  S([Starts a use case])\n  A(Opens the customer engagement)\n  B(Maps the workflow steps)\n  C(Marks where people decide)\n  D(Records baseline time, volume, cost)\n  G{Baseline complete?}\n  H[Flag missing baseline figures]\n  I[Save the workflow map]\n  E1([Ready to build])\n  S --> A\n  A --> B\n  B --> C\n  C --> D\n  D --> G\n  G -->|No| H\n  H --> D\n  G -->|Yes| I\n  I --> E1",
"reqs": [
"F2.1"
],
"open": []
},
{
"id": "F3",
"actor": "Auton FDE",
"title": "Build an agent",
"summary": "Builds an agent from a blueprint or scratch and publishes it only once owner, reviewer and deputy are named.",
"mermaid": "flowchart TD\n  S([Starts a new agent])\n  A{Start from a blueprint?}\n  B[Copy the blueprint setup]\n  C[Create an empty agent]\n  D(Sets instructions, tools and knowledge)\n  F(Sets triggers and model per step)\n  G(Sets which actions need approval)\n  H{Within customer policies?}\n  H1[Show the policy limit]\n  I(Publishes the agent)\n  J{Owner, reviewer and deputy named?}\n  J1[Block and list who is missing]\n  K(Names the missing people)\n  L[Publish the agent]\n  E1([Agent published])\n  S --> A\n  A -->|Yes| B\n  A -->|No| C\n  B --> D\n  C --> D\n  D --> F\n  F --> G\n  G --> H\n  H -->|No| H1\n  H1 --> G\n  H -->|Yes| I\n  I --> J\n  J -->|No| J1\n  J1 --> K\n  K --> J\n  J -->|Yes| L\n  L --> E1",
"reqs": [
"F3.1",
"F3.2",
"F3.3",
"F3.4"
],
"open": [
"D10"
]
},
{
"id": "F4",
"actor": "Auton FDE",
"title": "Connect data",
"summary": "Connects a customer system with permission sync and a freshness target, through a relay if private.",
"mermaid": "flowchart TD\n  S([Needs a customer data source])\n  A{System on a private network?}\n  B(Installs the outbound only relay)\n  C{Relay connects?}\n  C1[Show the relay error]\n  D(Sets up the connector)\n  F(Turns on permission sync)\n  G(Sets a freshness target)\n  H[Run the first sync]\n  I{Sync succeeds?}\n  I1[Show what failed]\n  M{All source users matched?}\n  M1[Hide what unmatched users guard]\n  J[Track freshness against target]\n  E1([Data connected and fresh])\n  S --> A\n  A -->|Yes| B\n  B --> C\n  C -->|No| C1\n  C1 --> B\n  C -->|Yes| D\n  A -->|No| D\n  D --> F\n  F --> G\n  G --> H\n  H --> I\n  I -->|No| I1\n  I1 --> D\n  I -->|Yes| M\n  M -->|No| M1\n  M1 --> J\n  M -->|Yes| J\n  J --> E1",
"reqs": [
"F4.1",
"F4.2",
"F4.3"
],
"open": []
},
{
"id": "F5",
"actor": "Auton FDE",
"title": "Evaluate",
"summary": "Builds an eval set with customer experts and runs it until results are fit for release.",
"mermaid": "flowchart TD\n  S([Prepares to test an agent])\n  A(Writes cases with customer experts)\n  B(Adds Arabic cases)\n  C{Experts agree with the cases?}\n  D(Revises cases with experts)\n  G[Save the eval set]\n  H(Runs the evals)\n  I[Show results by case]\n  J{Results good enough?}\n  K(Fixes the agent)\n  E1([Ready for release])\n  S --> A\n  A --> B\n  B --> C\n  C -->|No| D\n  D --> C\n  C -->|Yes| G\n  G --> H\n  H --> I\n  I --> J\n  J -->|No| K\n  K --> H\n  J -->|Yes| E1",
"reqs": [
"F5.1",
"F5.2"
],
"open": []
},
{
"id": "F6",
"actor": "Auton FDE",
"title": "Dry run",
"summary": "Runs the agent with real effects off so experts can review real decision packets.",
"mermaid": "flowchart TD\n  S([Starts a dry run])\n  A[Run the agent with effects off]\n  B{Step would change a real system?}\n  C[Block the step and log it]\n  D[Produce packets marked as tests]\n  F[Send packets to expert reviewers]\n  G(Experts review the packets)\n  H{Packets correct?}\n  I(Fixes the agent)\n  E1([Ready for evals or release])\n  S --> A\n  A --> B\n  B -->|Yes| C\n  C --> D\n  B -->|No| D\n  D --> F\n  F --> G\n  G --> H\n  H -->|No| I\n  I --> A\n  H -->|Yes| E1",
"reqs": [
"F6.1",
"F6.2",
"F6.3"
],
"open": [
"D30"
]
},
{
"id": "F7",
"actor": "Auton FDE",
"title": "Release",
"summary": "Packages a release, gets the customer admin to approve it live, and can roll back.",
"mermaid": "flowchart TD\n  S([Agent ready to release])\n  A(Packages the release bundle)\n  B[Show changes since last release]\n  C{Eval results included?}\n  C1[Ask for eval results first]\n  D(Requests admin approval to go live)\n  F{Customer admin approves?}\n  F1[Return with admin feedback]\n  V{Bundle unchanged since approval?}\n  G[Go live with the new release]\n  H{Problem after release?}\n  I(Rolls back)\n  J[Restore the previous release]\n  E1([Release live])\n  E2([Previous release restored])\n  S --> A\n  A --> B\n  B --> C\n  C -->|No| C1\n  C1 --> A\n  C -->|Yes| D\n  D --> F\n  F -->|No| F1\n  F1 --> A\n  F -->|Yes| V\n  V -->|No| D\n  V -->|Yes| G\n  G --> H\n  H -->|No| E1\n  H -->|Yes| I\n  I --> J\n  J --> E2",
"reqs": [
"F7.1",
"F7.2",
"F7.3",
"F7.4"
],
"open": []
},
{
"id": "F8",
"actor": "Auton FDE",
"title": "Handover",
"summary": "Moves the customer through handover stages until named staff own the agents and have a runbook.",
"mermaid": "flowchart TD\n  S([Plans the handover])\n  A[Show stage and its checklist]\n  B(Completes checklist items)\n  C{Stage checklist complete?}\n  D{Final stage reached?}\n  F[Move to the next stage]\n  G(Transfers ownership to customer staff)\n  H{Named person accepts?}\n  H1(Picks another person)\n  I(Writes the runbook)\n  J[Share runbook with customer admin]\n  O{Open drafts or requests left?}\n  O1(Hands over or closes each)\n  E1([Customer runs it alone])\n  S --> A\n  A --> B\n  B --> C\n  C -->|No| B\n  C -->|Yes| D\n  D -->|No| F\n  F --> A\n  D -->|Yes| G\n  G --> H\n  H -->|No| H1\n  H1 --> G\n  H -->|Yes| I\n  I --> J\n  J --> O\n  O -->|Yes| O1\n  O1 --> O\n  O -->|No| E1",
"reqs": [
"F8.1",
"F8.2",
"F8.3",
"F8.4"
],
"open": [
"D29"
]
},
{
"id": "F9",
"actor": "Auton FDE",
"title": "Reuse",
"summary": "Publishes a blueprint, skill or connector to Auton's library with customer data removed.",
"mermaid": "flowchart TD\n  S([Has an asset worth reusing])\n  A(Picks a blueprint, skill or connector)\n  B[Remove customer data]\n  C{Any customer data left?}\n  D(Cleans what is left)\n  CA{Customer admin approves sharing?}\n  E2([Not published])\n  F(Publishes to the Auton library)\n  G[Add it to the library]\n  E1([Ready for other customers])\n  S --> A\n  A --> B\n  B --> C\n  C -->|Yes| D\n  D --> C\n  C -->|No| CA\n  CA -->|No| E2\n  CA -->|Yes| F\n  F --> G\n  G --> E1",
"reqs": [
"F9.1",
"F9.2"
],
"open": []
},
{
"id": "F10",
"actor": "Auton FDE",
"title": "System settings (FDE)",
"summary": "Changes draft and test settings directly; production and looser security go to the customer admin.",
"mermaid": "flowchart TD\n  S([Changes a setting])\n  S2([Pushes configuration as code])\n  PL[Show a plan of changes]\n  A{Protected setting?}\n  A1[Block and refer to customer admin]\n  E1([Change not made])\n  B{Loosens security?}\n  C{Tightens security?}\n  T[Apply and notify customer admin]\n  D{Production environment?}\n  R(Writes request with diff and evidence)\n  Q{Customer admin approves?}\n  Z{Setting unchanged since the diff?}\n  P[Apply and record the change]\n  RB{Undo own draft change?}\n  RB1(Rolls back the change)\n  E2([Settings up to date])\n  S --> A\n  S2 --> PL\n  PL --> A\n  A -->|Yes| A1\n  A1 --> E1\n  A -->|No| B\n  B -->|Yes| R\n  B -->|No| C\n  C -->|Yes| T\n  T --> E2\n  C -->|No| D\n  D -->|Yes| R\n  D -->|No| P\n  R --> Q\n  Q -->|No| E1\n  Q -->|Yes| Z\n  Z -->|No| R\n  Z -->|Yes| P\n  P --> RB\n  RB -->|Yes| RB1\n  RB1 --> E2\n  RB -->|No| E2",
"reqs": [
"F10.1",
"F10.2",
"F10.3",
"F10.4",
"F10.5",
"F10.6",
"F10.8",
"F10.10"
],
"open": [
"D30",
"D31"
]
},
{
"id": "B1",
"actor": "Builder",
"title": "Start an agent",
"summary": "Builder has a draft agent from a description, blueprint, blank start or copy.",
"mermaid": "flowchart TD\n    A([Builder opens new agent]) --> B{How to start?}\n    B -->|Describe| Q(Ask which tools are open)\n    Q --> C(Describe the job in own words)\n    C --> D[Restate as brief, ask for gaps]\n    D --> E(Complete or edit the brief)\n    E --> F[Show the build plan]\n    F --> G{Approve the plan?}\n    G -->|Edit| E\n    G -->|Cancel| X([No agent created])\n    G -->|Approve| I[Draft each part for review]\n    I --> R{Drafting worked?}\n    R -->|No| T[Keep brief, show the reason]\n    T -->|Retry| I\n    T -->|By hand| L\n    R -->|Yes| J(Accept, change or dismiss each)\n    B -->|Blueprint| K(Fill in team specific fields)\n    B -->|Blank| L(Set every part by hand)\n    B -->|Duplicate| M[Copy, leave out of scope items]\n    J --> N[Draft opens, chat and fields synced]\n    K --> N\n    L --> N\n    M --> N\n    N --> P([Draft agent saved])",
"reqs": [
"B1.1",
"B1.2",
"B1.3",
"B1.4",
"B1.5",
"B1.6",
"B1.7",
"B1.8",
"B1.9",
"B1.11"
],
"open": [
"D10"
]
},
{
"id": "B2",
"actor": "Builder",
"title": "Choose the agent type",
"summary": "Agent has a type that fits its job, changeable later without a rebuild.",
"mermaid": "flowchart TD\n    A([Builder creates an agent]) --> B[Show three types, suggest one]\n    B --> C(Pick a type)\n    C --> D{Which type?}\n    D -->|Assistant| E(Configure the assistant)\n    D -->|Task agent| F(Split work into tasks)\n    F --> G(Set tools and model per task)\n    D -->|Workflow| H(Add a decision point)\n    H --> I[Route packet to policy approver]\n    E --> J{Needs more structure?}\n    G --> J\n    J -->|Yes| K[Convert type, keep configuration]\n    K --> D\n    J -->|No| L([Type set, draft continues])\n    I --> L",
"reqs": [
"B2.1",
"B2.2",
"B2.3",
"B2.4",
"B2.5"
],
"open": [
"D11",
"D12"
]
},
{
"id": "B3",
"actor": "Builder",
"title": "Identity and accountability",
"summary": "Agent has a clear identity and an accepted owner before it can publish.",
"mermaid": "flowchart TD\n    A([Builder opens agent details]) --> B[Suggest a name from its job]\n    B --> C(Set name, description and icon)\n    C --> D(Set department and tags)\n    D --> E{Builder is the owner?}\n    E -->|Yes| H[Owner recorded]\n    E -->|No| F(Propose another owner)\n    F --> G{Owner accepts in time?}\n    G -->|Yes| H\n    G -->|No| I[Tell builder, publishing stays blocked]\n    I --> F\n    H --> J[Show the agent passport]\n    J --> K([Identity and owner set])",
"reqs": [
"B3.1",
"B3.2",
"B3.3",
"B3.4"
],
"open": [
"D29"
]
},
{
"id": "B4",
"actor": "Builder",
"title": "Behaviour",
"summary": "Agent's role, language, limits, inputs and output are set and previewed.",
"mermaid": "flowchart TD\n    A([Builder opens behaviour]) --> B(Write role, goal and instructions)\n    B --> C(Set reply language and tone)\n    C --> D(List never do rules and refusals)\n    D --> E(Name teams for handed topics)\n    E --> F(Declare required and optional inputs)\n    F --> G(Set when to ask, not guess)\n    G --> H(Choose the output format)\n    H --> I{Is it an assistant?}\n    I -->|Yes| J(Set starters and placeholder)\n    I -->|No| K\n    J --> K[Preview in Arabic and English]\n    K --> L{Behaves as expected?}\n    L -->|No| B\n    L -->|Yes| M([Behaviour saved])",
"reqs": [
"B4.1",
"B4.2",
"B4.3",
"B4.4",
"B4.5",
"B4.6",
"B4.7",
"B4.8"
],
"open": []
},
{
"id": "B5",
"actor": "Builder",
"title": "Tools and actions",
"summary": "Agent has approved tools, each narrowed, priced and at a safe approval level.",
"mermaid": "flowchart TD\n    A([Builder opens tools]) --> B[Show catalogue open to builder]\n    B --> C{Tool available?}\n    C -->|No| D(Request the tool)\n    D --> E([Request sent to admin])\n    C -->|Yes| F[Show effect, risk and cost]\n    F --> G(Add tool or pinned skill)\n    G --> H(Narrow operations and fixed inputs)\n    H --> I[Show approval level per action]\n    I --> J{Raise the level?}\n    J -->|Yes| K(Raise above admin minimum)\n    J -->|No| L\n    K --> L(Set retries, timeout, rate limit)\n    L --> M(Set cost limit per run, tool)\n    M --> N{Within agent budget?}\n    N -->|No| M\n    N -->|Yes| O([Tool added])",
"reqs": [
"B5.1",
"B5.2",
"B5.3",
"B5.4",
"B5.5",
"B5.6",
"B5.7"
],
"open": []
},
{
"id": "B6",
"actor": "Builder",
"title": "Knowledge",
"summary": "Agent answers only from attached, fresh sources and cites them.",
"mermaid": "flowchart TD\n    A([Builder opens knowledge]) --> B(Attach knowledge libraries)\n    B --> C{Add agent only files?}\n    C -->|Yes| D(Upload with owner and expiry)\n    C -->|No| E\n    D --> E[Show sync status and errors]\n    E --> F{Any sync errors?}\n    F -->|Yes| G(Review the failing source)\n    G --> E\n    F -->|No| H[Flag libraries some users lack]\n    H --> I(Require a citation per claim)\n    I --> J{When no source supports?}\n    J -->|Say so| K[Answer states no source]\n    J -->|Ask| L[Agent asks the user]\n    K --> M([Knowledge set])\n    L --> M",
"reqs": [
"B6.1",
"B6.2",
"B6.3",
"B6.4",
"B6.5"
],
"open": []
},
{
"id": "B7",
"actor": "Builder",
"title": "Models",
"summary": "Each step runs on the admin default or an allowed model.",
"mermaid": "flowchart TD\n    A([Builder opens model settings]) --> B[Show admin default model]\n    B --> C{Keep the default?}\n    C -->|Yes| H([Default model used])\n    C -->|No| D[List models allowed to builder]\n    D --> E[Show location, Arabic score, cost]\n    E --> F(Pick a model for a step)\n    F --> G{More steps to set?}\n    G -->|Yes| F\n    G -->|No| I([Step models saved])",
"reqs": [
"B7.1"
],
"open": [
"D14"
]
},
{
"id": "B8",
"actor": "Builder",
"title": "Memory",
"summary": "Memory is off unless chosen, and every entry can be seen and removed.",
"mermaid": "flowchart TD\n    A([Builder opens memory]) --> B{Turn memory on?}\n    B -->|No| C([Memory stays off])\n    B -->|Yes| D{Which scope?}\n    D -->|Person| E[Memory on at that scope]\n    D -->|Team| E\n    D -->|Agent| E\n    E --> F[Entries saved with run and date]\n    F --> G(Owner reviews entries)\n    G --> H{Entry correct?}\n    H -->|No| I(Edit or delete entry)\n    H -->|Yes| J\n    I --> J[Users see and delete own items]\n    J --> K([Memory kept in check])",
"reqs": [
"B8.1",
"B8.2",
"B8.3"
],
"open": [
"D13"
]
},
{
"id": "B9",
"actor": "Builder",
"title": "Triggers",
"summary": "Agent starts the right way, under a known identity, preparing only by default.",
"mermaid": "flowchart TD\n    A([Builder opens triggers]) --> B{How does it start?}\n    B -->|Schedule| C(Set frequency, days, times, zone)\n    B -->|Event| D(Define the event condition)\n    D --> E[Check against a sample event]\n    E --> F{Condition matches?}\n    F -->|No| D\n    F -->|Yes| G\n    C --> G[Show whose access runs use]\n    G --> H{Does a person start it?}\n    H -->|No| I(Request a service identity)\n    H -->|Yes| L\n    I --> J{Identity granted and current?}\n    J -->|No| X([Triggers stay paused])\n    J -->|Yes| L\n    B -->|Request, API or agent| L[Set to prepare only]\n    L --> M[Trigger saved]\n    M --> N(User declines a kind of item)\n    N --> O[Owner gets a proposed change]\n    O --> P([Trigger in use])",
"reqs": [
"B9.1",
"B9.2",
"B9.3",
"B9.4",
"B9.5",
"B9.6",
"B9.7"
],
"open": [
"D22"
]
},
{
"id": "B10",
"actor": "Builder",
"title": "Guardrails",
"summary": "Agent runs with guardrails at least as strict as the admin set.",
"mermaid": "flowchart TD\n    A([Builder opens guardrails]) --> B[Show the admin guardrail set]\n    B --> C(Turn on chosen guardrails)\n    C --> D(Adjust thresholds)\n    D --> E{Below admin minimum?}\n    E -->|Yes| F[Block and show the minimum]\n    F --> D\n    E -->|No| G(Set grounding and relevance floors)\n    G --> H[Withhold answers below floors]\n    H --> I([Guardrails saved])",
"reqs": [
"B10.1",
"B10.2"
],
"open": []
},
{
"id": "B11",
"actor": "Builder",
"title": "Test",
"summary": "Draft is checked by preview, dry run and evals before anyone relies on it.",
"mermaid": "flowchart TD\n    A([Builder has a draft]) --> B[Show automatic draft warnings]\n    B --> C{Warnings to fix?}\n    C -->|Yes| D(Fix instructions, tools or knowledge)\n    D --> B\n    C -->|No| E(Chat in preview beside editor)\n    E --> F[Show tools, sources, model used]\n    F --> G(Re-run input or reset preview)\n    G --> H(Dry run on real inputs)\n    H --> I[Simulate actions, skip and list others]\n    I --> J(Build or generate eval cases)\n    J --> K[Run eval set as a batch]\n    K --> Q{Eval run finished?}\n    Q -->|No| R[Show done, left and reason]\n    R --> K\n    Q -->|Yes| L{Meets eval threshold?}\n    L -->|No| D\n    L -->|Yes| M(Compare with another version)\n    M --> N[Show quality, cost and speed]\n    N --> P{Draft changed since eval?}\n    P -->|Yes| K\n    P -->|No| O([Draft ready to publish])",
"reqs": [
"B11.1",
"B11.2",
"B11.3",
"B11.4",
"B11.5",
"B11.6",
"B11.7",
"B11.8",
"B11.9",
"B11.10"
],
"open": []
},
{
"id": "B12",
"actor": "Builder",
"title": "Publish",
"summary": "A checked version goes live, with admin approval when policy needs it.",
"mermaid": "flowchart TD\n    A([Builder chooses publish]) --> B[Show the publish checklist]\n    B --> C{All checks pass?}\n    C -->|No| D(Fix failing checks)\n    D --> B\n    C -->|Yes| E(Add a change note)\n    E --> F{Policy needs admin approval?}\n    F -->|Yes| G(Request approval for this draft)\n    G --> R{Draft changed while waiting?}\n    R -->|Yes, resubmit| G\n    R -->|No| I{Approval outcome?}\n    I -->|Declined| T[Show reason, keep history]\n    T --> D\n    I -->|Withdrawn| J([Stays unpublished])\n    I -->|Approved| K\n    F -->|No| K[Publish new version]\n    K --> V{Publish worked?}\n    V -->|No| W([Previous version stays live])\n    V -->|Yes| M[Live, new edits marked unpublished]\n    M --> N{Keep the changes?}\n    N -->|No| P([Back to published version])\n    N -->|Yes| Q([Changes wait for next publish])",
"reqs": [
"B12.1",
"B12.2",
"B12.3",
"B12.4",
"B12.5",
"B12.6",
"B12.7",
"B12.8",
"B12.10"
],
"open": [
"D21"
]
},
{
"id": "B13",
"actor": "Builder",
"title": "Versions",
"summary": "Every change is traceable, comparable and reversible.",
"mermaid": "flowchart TD\n    A([Builder opens version history]) --> B[List versions, authors, dates, evals]\n    B --> D[Diff two chosen versions]\n    D --> E{What next?}\n    E -->|Roll back| F(Owner picks version, gives reason)\n    F --> R[Check against current scope, tools]\n    R --> S{Anything missing?}\n    S -->|Yes| T(Fix or pick another version)\n    T --> F\n    S -->|No| G[Record rollback as new version]\n    G --> H([Earlier behaviour live])\n    E -->|Propose change| I(Open a separate draft)\n    I --> J(Teammates review and comment)\n    J --> K{Ready to merge?}\n    K -->|No| I\n    K -->|Yes| U{Main draft changed meanwhile?}\n    U -->|Yes| V(Resolve each conflict)\n    V --> L\n    U -->|No| L[Merge into the main draft]\n    L --> M([Change ready to publish])\n    E -->|Nothing| N([History reviewed])",
"reqs": [
"B13.1",
"B13.2",
"B13.3",
"B13.4",
"B13.5",
"B13.7"
],
"open": []
},
{
"id": "B14",
"actor": "Builder",
"title": "Share",
"summary": "The right people can run or edit the agent, and know what that grants.",
"mermaid": "flowchart TD\n    A([Builder opens sharing]) --> B[Show reach the admin allows]\n    B --> C(Pick people, groups or organisation)\n    C --> D(Set role, user or editor)\n    D --> E[Explain what sharing grants]\n    E --> F{Within allowed reach?}\n    F -->|No| G[Limit to allowed reach]\n    G --> C\n    F -->|Yes| H(Confirm sharing)\n    H --> I[Listed in their agent catalogue]\n    I --> J{Stop sharing later?}\n    J -->|Yes| K(Remove person or group)\n    K --> L[Hidden for them at once]\n    L --> M([Access updated])\n    J -->|No| N([Agent shared])",
"reqs": [
"B14.1",
"B14.2",
"B14.3",
"B14.4"
],
"open": []
},
{
"id": "B15",
"actor": "Builder",
"title": "Channels",
"summary": "Agent is reachable in allowed channels, on a chosen version and rollout.",
"mermaid": "flowchart TD\n    A([Builder opens channels]) --> B[Show channels the admin allows]\n    B --> C(Pick a channel)\n    C --> D(Choose the version it runs)\n    D --> E{Roll out to everyone?}\n    E -->|No| F(Pick a first group of users)\n    F --> G\n    E -->|Yes| G[Deploy to the channel]\n    G --> H{Is the channel API?}\n    H -->|Yes| I[Show input schema and address]\n    I --> J(Request access through admin)\n    J --> K\n    H -->|No| K([Agent live in channel])",
"reqs": [
"B15.1",
"B15.2",
"B15.3"
],
"open": [
"D6"
]
},
{
"id": "B16",
"actor": "Builder",
"title": "Monitor and improve",
"summary": "Owner sees how the agent runs and turns lessons into governed changes.",
"mermaid": "flowchart TD\n    A([Owner opens monitoring]) --> B[List runs by trigger, channel]\n    B --> C(Filter to failed runs)\n    C --> D(Open a run)\n    D --> E[Show steps, models, tools, cost]\n    E --> F{Correction or decline found?}\n    F -->|Yes| G(Turn it into an eval case)\n    G --> H\n    F -->|No| H[Show proposed skills and memory]\n    H --> I{Approve the proposal?}\n    I -->|Yes| J[Proposal takes effect]\n    I -->|No| K[Proposal discarded]\n    J --> L[Show usage and plan acceptance]\n    K --> L\n    L --> M([Owner acts on findings])",
"reqs": [
"B16.1",
"B16.2",
"B16.3",
"B16.4",
"B16.5"
],
"open": []
},
{
"id": "B17",
"actor": "Builder",
"title": "Archive, delete and review",
"summary": "Agent leaves service safely, with dependants known and the record kept.",
"mermaid": "flowchart TD\n    A([Owner opens agent lifecycle]) --> B[Show what depends on agent]\n    B --> C{What to do?}\n    C -->|Archive| D(Confirm archive)\n    D --> E[Stop runs, keep history and ledger]\n    E --> G{Later step?}\n    G -->|Restore| R[Check scope, tools and models]\n    R --> S{Anything missing?}\n    S -->|Yes| T([Restored paused, gaps listed])\n    S -->|No| H([Agent restored])\n    G -->|Delete| I(Type agent name to confirm)\n    I --> J{Name matches?}\n    J -->|No| I\n    J -->|Yes| K[Delete agent, keep ledger]\n    K --> L([Agent deleted])\n    C -->|Set review| N(Set a review date)\n    N --> O{Confirmed by the date?}\n    O -->|No| P([Agent paused])\n    O -->|Yes| Q([Agent keeps running])",
"reqs": [
"B17.1",
"B17.2",
"B17.3",
"B17.4",
"B17.5"
],
"open": [
"D15"
]
},
{
"id": "B18",
"actor": "Builder",
"title": "Blueprints and external agents",
"summary": "Proven agents are reused as blueprints and outside agents are registered.",
"mermaid": "flowchart TD\n    A([Builder opens blueprint library]) --> B[Show purpose, tools, sample, teams]\n    B --> C{What to do?}\n    C -->|Use| D(Pick one, fill team fields)\n    D --> E([Draft from blueprint])\n    C -->|Save own| F(Save agent as blueprint)\n    F --> G[Strip data, memory, sharing, secrets]\n    G --> H([Team blueprint saved])\n    C -->|Register external| I(Request external agent registration)\n    I --> J(Name owner, reviewer, deputy)\n    J --> K(State what it may ask)\n    K --> L{Admin approves?}\n    L -->|No| M([Not registered])\n    L -->|Yes| N[Listed as built elsewhere]\n    N --> O([Visible, not editable here])",
"reqs": [
"B18.1",
"B18.2",
"B18.3",
"B18.4"
],
"open": []
},
{
"id": "B19",
"actor": "Builder",
"title": "Link agents",
"summary": "Agents are combined through one named pattern, never a free graph.",
"mermaid": "flowchart TD\n    A([Builder adds a link]) --> B[List usable agents, owner, risk]\n    B --> C{Agent accepts calls?}\n    C -->|No| D(Pick another agent)\n    D --> B\n    C -->|Yes| E{Which pattern?}\n    E -->|Step| F[Callee returns result to caller]\n    E -->|Chain| G(Order agents, output feeds next)\n    E -->|Parallel| H(Set read only subtasks, merger)\n    E -->|Review loop| I(Set verifier and max rounds)\n    E -->|Router| J(Set routes and default path)\n    E -->|Handoff| K[Callee becomes the active agent]\n    E -->|Orchestrator| L(Pick fixed list within limits)\n    F --> M(Send history or task only)\n    G --> M\n    H --> M\n    I --> M\n    J --> M\n    K --> M\n    L --> M\n    M --> N([Link added])",
"reqs": [
"B19.1",
"B19.2",
"B19.3",
"B19.4",
"B19.5",
"B19.6",
"B19.7",
"B19.8",
"B19.9"
],
"open": [
"D16",
"D17",
"D18"
]
},
{
"id": "B20",
"actor": "Builder",
"title": "Workflow builder",
"summary": "A bounded workflow of typed steps, branches, approvals and error paths.",
"mermaid": "flowchart TD\n    A([Builder opens workflow canvas]) --> B(Add a step)\n    B --> C{Step kind?}\n    C -->|Agent, prompt, search, action, respond| D(Configure the step)\n    C -->|Branch| E(Set conditions and default path)\n    C -->|Loop| F(Set list or stop condition)\n    F --> G{Max rounds set?}\n    G -->|No| H[Block until max rounds set]\n    H --> F\n    G -->|Yes| I\n    C -->|Approval| J[Send decision packet to inbox]\n    J --> K(Map approve, decline, edit paths)\n    C -->|Wait| L(Wait on time, event or task)\n    L --> W(Set max wait and timeout path)\n    D --> I(Set retries, fallback, undo, escalation)\n    E --> I\n    K --> I\n    W --> I\n    I --> M(Pass named, typed variables)\n    M --> N[Show where each is set, read]\n    N --> O{More steps?}\n    O -->|Yes| B\n    O -->|No| P([Flow ready to test])",
"reqs": [
"B20.1",
"B20.2",
"B20.3",
"B20.4",
"B20.5",
"B20.6",
"B20.7",
"B20.8",
"B20.11"
],
"open": [
"D12",
"D18"
]
},
{
"id": "B21",
"actor": "Builder",
"title": "Handoff card",
"summary": "Every link carries a complete, readable contract and credit for contributors.",
"mermaid": "flowchart TD\n    A([Builder selects a link]) --> B[Open delegation contract]\n    B --> C(Fill objective, output, tools, boundaries)\n    C --> D(Set budget and done condition)\n    D --> E{Any field empty?}\n    E -->|Yes| F[Block publish, flag the field]\n    F --> C\n    E -->|No| G[Show the handoff card]\n    G --> H[Run viewers see the same card]\n    H --> I[Packet lists contributing agents]\n    I --> J(Approver opens contributor findings)\n    J --> K([Decision made with attribution])",
"reqs": [
"B21.1",
"B21.2",
"B21.3"
],
"open": []
},
{
"id": "B22",
"actor": "Builder",
"title": "Ownership of linked agents",
"summary": "Composite and linked agents each keep a named, informed owner.",
"mermaid": "flowchart TD\n    A([Builder publishes a composite]) --> B{Composite owner named?}\n    B -->|No| C(Name the composite owner)\n    C --> B\n    B -->|Yes| D[Linked agents keep own owners]\n    D --> E{New caller for linked agent?}\n    E -->|Yes| F[Request sent to agent owner]\n    F --> G{Owner approves caller?}\n    G -->|No| H([Link refused])\n    G -->|Yes| I\n    E -->|No| I[Owner sees composites calling it]\n    I --> J[Watch linked agent changes]\n    J --> K{Paused, retired, new owner or release?}\n    K -->|Yes| L[Alert the composite owner]\n    K -->|No| M([Composite runs as published])\n    L --> N([Owner reviews the change])",
"reqs": [
"B22.1",
"B22.2",
"B22.3"
],
"open": [
"D17",
"D29"
]
},
{
"id": "B23",
"actor": "Builder",
"title": "Follow a multi-agent run",
"summary": "People see where a multi agent run stands and can step in.",
"mermaid": "flowchart TD\n    A([User opens a run]) --> B{Wide parallel run?}\n    B -->|Yes| C[Show counts, cost, outlier branches]\n    B -->|No| D[Show the run graph]\n    C --> E[Show where it waits, on whom]\n    D --> E\n    E --> F{Step in?}\n    F -->|Pause| G[Whole run paused]\n    F -->|Cancel branch| I[Branch cancelled]\n    F -->|Take over| J(Run owner does the step)\n    F -->|No| K\n    G --> K{Did a branch fail?}\n    I --> K\n    J --> K\n    K -->|Yes| L[Show completed and partial results]\n    L --> M{Retry, skip or stop?}\n    M -->|Retry| N[Branch retried]\n    M -->|Skip| O[Run continues without branch]\n    M -->|Stop| P([Run stopped])\n    N --> Q([Run resumes])\n    O --> Q\n    K -->|No| Q",
"reqs": [
"B23.1",
"B23.2",
"B23.3",
"B23.4"
],
"open": [
"D18"
]
},
{
"id": "B24",
"actor": "Builder",
"title": "Version and test composites",
"summary": "A composite ships as one tested bundle and takes linked updates deliberately.",
"mermaid": "flowchart TD\n    A([Builder prepares a composite release]) --> B(Pin each linked agent release)\n    B --> C(Simulate with stubbed outputs)\n    C --> D[Run with no real effects]\n    D --> E(Run eval set on composite)\n    E --> F[Compare with the previous version]\n    F --> G{Results acceptable?}\n    G -->|No| H(Adjust flow or contracts)\n    H --> C\n    G -->|Yes| I[Release composite as one bundle]\n    I --> J{Linked agent new release?}\n    J -->|No| K([Bundle stays pinned])\n    J -->|Yes| L[Show affected composites]\n    L --> M[Run composite tests on it]\n    M --> N{Accept the update?}\n    N -->|Yes| O([Update applies to bundle])\n    N -->|No| K",
"reqs": [
"B24.1",
"B24.2",
"B24.3",
"B24.4"
],
"open": [
"D19"
]
},
{
"id": "B25",
"actor": "Builder",
"title": "Build within scope",
"summary": "Builder uses only what their scopes allow and asks for the rest in place.",
"mermaid": "flowchart TD\n    A([Builder edits an agent]) --> B[Show scopes the builder holds]\n    B --> C(Pick tools, libraries, models, channels)\n    C --> D{Item inside scope?}\n    D -->|No| E[Show why it is unavailable]\n    E --> F(Request scope, reason and duration)\n    F --> G[Show request status]\n    G --> H{Granted?}\n    H -->|No| I([Build without the item])\n    H -->|Yes| J\n    D -->|Yes| J(Set action autonomy)\n    J --> K{Above ceiling or owner choice?}\n    K -->|Yes| L[Block and cap autonomy]\n    L --> J\n    K -->|No| M(Add other builders as editors)\n    M --> N([Agent built within scope])",
"reqs": [
"B25.1",
"B25.2",
"B25.3",
"B25.4",
"B25.5",
"B25.6"
],
"open": [
"D10",
"D23"
]
},
{
"id": "B26",
"actor": "Builder",
"title": "Publish reach and access",
"summary": "Agent reaches as far as approved, and owners control who uses it.",
"mermaid": "flowchart TD\n    A([Builder publishes an agent]) --> B{Named owner accepted?}\n    B -->|No| C([Agent stays in draft])\n    B -->|Yes| D{Publish reach?}\n    D -->|Own use| E[Published without approval]\n    D -->|Team or organisation| F(Request release approval)\n    F --> G{Release approved?}\n    G -->|No| X([Stays at current reach])\n    G -->|Yes| H[Published to wider reach]\n    H --> I[Users see reachable tools, gaps]\n    I --> J(Others request access)\n    J --> K(Owner reviews who can use it)\n    E --> K\n    K --> L{Remove someone?}\n    L -->|Yes| M[Access removed]\n    L -->|No| N\n    M --> N[Preview losses from scope change]\n    N --> O([Reach and access managed])",
"reqs": [
"B26.1",
"B26.2",
"B26.3",
"B26.4",
"B26.5",
"B26.6"
],
"open": [
"D21",
"D26",
"D29"
]
},
{
"id": "A1",
"actor": "Admin",
"title": "Sign in and SSO",
"summary": "Admin reaches the console through SSO, checks the connection and maps groups to roles.",
"mermaid": "flowchart TD\n  S([Admin opens Auton]) --> R[Redirect to single sign-on]\n  R --> U{SSO available?}\n  U -->|Yes| H[Admin console opens]\n  U -->|No| EM(Use the emergency sign in route)\n  EM --> LG[Record the emergency sign in]\n  LG --> NT[Alert every other admin]\n  NT --> H\n  H --> ST(Open SSO connection status)\n  ST --> T(Run a connection test)\n  T --> OK{Test passes?}\n  OK -->|No| ER[Show the failing step]\n  ER --> ST\n  OK -->|Yes| MP(Map provider groups to roles)\n  MP --> BM{Every mapped group still exists?}\n  BM -->|No| FX[Flag mapping, grant no role]\n  FX --> MP\n  BM -->|Yes| PV(Choose how users are created)\n  PV --> E([Access follows the identity provider])",
"reqs": [
"A1.1",
"A1.2",
"A1.3",
"A1.4",
"A1.5",
"A1.6",
"A1.7",
"A1.8"
],
"open": [
"D1",
"D2",
"D3"
]
},
{
"id": "A2",
"actor": "Admin",
"title": "Users and roles",
"summary": "Every user has the right role, and nothing is left without an owner when someone leaves.",
"mermaid": "flowchart TD\n  S([Admin opens users]) --> L[List users with role, team, activity]\n  L --> P(Select a user)\n  P --> W{What changes?}\n  W -->|Role| R(Pick one of four roles)\n  R --> LA{Last active admin?}\n  LA -->|Yes| RF[Refuse and say why]\n  RF --> P\n  LA -->|No| RS[Save role and record change]\n  W -->|Leaving| D(Deactivate the user)\n  W -->|Removed in provider| ID[Move waiting decisions to deputies]\n  ID --> O\n  D --> O[List everything they own or hold]\n  O --> RA(Reassign items to new owners)\n  RA --> C{Everything reassigned?}\n  C -->|No| UO[List agents and items without owner]\n  UO --> NO(Assign a new owner)\n  NO --> E\n  C -->|Yes| E([Every agent has an owner])\n  RS --> E",
"reqs": [
"A2.1",
"A2.2",
"A2.3",
"A2.4",
"A2.5",
"A2.6",
"A2.7",
"A2.8",
"A2.9"
],
"open": [
"D29"
]
},
{
"id": "A3",
"actor": "Admin",
"title": "Agent registry",
"summary": "Every agent from every vendor is registered with an owner and can be stopped at once.",
"mermaid": "flowchart TD\n  S([Admin opens agent registry]) --> L[Show agents with owner, vendor, risk, cost]\n  L --> W{What is needed?}\n  W -->|Register| RG(Add an agent from outside or in house)\n  RG --> FD(Set owner, scopes and connection)\n  FD --> SV[Agent added to registry]\n  W -->|Stop one| ST(Stop the agent)\n  ST --> HD[Hold its runs and waiting decisions]\n  W -->|Emergency| ALL(Stop all agents)\n  ALL --> HD\n  HD --> CF{Stop confirmed at every gateway?}\n  CF -->|No| RT[Show and retry unconfirmed parts]\n  RT --> CF\n  W -->|Inspect| Q(Quarantine the agent)\n  Q --> QS[Agent held for inspection, not deleted]\n  SV --> E([Registry shows the current state])\n  CF -->|Yes| E\n  QS --> E",
"reqs": [
"A3.1",
"A3.2",
"A3.3",
"A3.4",
"A3.5",
"A3.7",
"P9.4"
],
"open": []
},
{
"id": "A4",
"actor": "Admin",
"title": "Policies and approvals",
"summary": "Policy changes are tested on past runs and approved by a second admin before they apply.",
"mermaid": "flowchart TD\n  S([Admin opens policies]) --> LM(Set limits by action type)\n  LM --> AR(Set approvers, thresholds, due times, escalation)\n  AR --> SD(Require separation of duties)\n  SD --> SM(Test the change on past runs)\n  SM --> RS[Show runs that would change]\n  RS --> OK{Result acceptable?}\n  OK -->|No| LM\n  OK -->|Yes| SA{Second admin approval required?}\n  SA -->|No| PB[Publish the policy]\n  SA -->|Yes| SN[Send to a different admin]\n  SN --> CH{Policy changed meanwhile?}\n  CH -->|Yes| BK[Return to the author]\n  BK --> LM\n  CH -->|No| AP{Second admin approves?}\n  AP -->|No| LM\n  AP -->|Yes| PB\n  PB --> RW[Move waiting items to new approvers]\n  RW --> H[Add change to policy history]\n  H --> E([New policy in force])",
"reqs": [
"A4.1",
"A4.2",
"A4.3",
"A4.4",
"A4.5",
"A4.6",
"P1.5",
"A4.7",
"A4.8",
"A4.10"
],
"open": [
"D32"
]
},
{
"id": "A5",
"actor": "Admin",
"title": "Connections and knowledge",
"summary": "Admin sees whether data is in, fresh and permission-correct, and isolates a bad source.",
"mermaid": "flowchart TD\n  S([Admin opens connections]) --> L[Show health, last sync, freshness, errors]\n  L --> PS[Show permission sync status]\n  PS --> PF{Permission sync failing too long?}\n  PF -->|Yes| HO[Stop using the source]\n  HO --> AL[Alert admin and connector owner]\n  AL --> FX(Fix the connection)\n  FX --> PS\n  PF -->|No| W{Source or document suspect?}\n  W -->|Yes| Q(Quarantine the document or source)\n  Q --> U[Show runs and decisions that used it]\n  U --> E1([Source isolated, impact known])\n  W -->|No| LB(Open knowledge libraries)\n  LB --> OW(Assign owner and freshness target)\n  OW --> E2([Each library owned and tracked])",
"reqs": [
"A5.1",
"A5.2",
"A5.3",
"A5.4",
"A5.5",
"A5.6"
],
"open": []
},
{
"id": "A6",
"actor": "Admin",
"title": "Tools and models",
"summary": "Agents call only approved, versioned tools and allowed models in allowed regions.",
"mermaid": "flowchart TD\n  S([Admin opens tools and models]) --> W{Which area?}\n  W -->|Tools| T(Select a tool)\n  T --> TO(Set owner and fixed version)\n  TO --> TA{Approve the tool?}\n  TA -->|Yes| TC[Tool available to agents]\n  TA -->|No| TD[Tool stays unavailable]\n  W -->|Models| M(Choose allowed models and regions)\n  M --> MS[Save the model allow list]\n  W -->|Model changes| MC[Show upcoming model changes]\n  MC --> MT[Show test results for each]\n  TC --> E([Agents use approved items only])\n  TD --> E\n  MS --> E\n  MT --> E",
"reqs": [
"A6.1",
"A6.2",
"A6.3"
],
"open": []
},
{
"id": "A7",
"actor": "Admin",
"title": "Spend",
"summary": "Budgets with alerts and hard limits, and cost measured per verified decision.",
"mermaid": "flowchart TD\n  S([Admin opens spend]) --> B(Set budget for agent, owner or team)\n  B --> AL(Set alert level and hard limit)\n  AL --> TR[Track spend against budget]\n  TR --> R{Threshold reached?}\n  R -->|Alert level| N[Send a budget alert]\n  R -->|Hard limit| H[Block spend beyond the limit]\n  R -->|Neither| C\n  H --> PN[Pause runs, tell owner and team admin]\n  PN --> RZ{Raise the budget?}\n  RZ -->|Yes| RA(Give a one time increase)\n  RA --> RR[Paused runs resume]\n  RR --> C\n  RZ -->|No| C\n  N --> C[Show cost per verified decision]\n  C --> CM(Compare agents and teams)\n  CM --> E([Spend tied to outcomes])",
"reqs": [
"A7.1",
"A7.2",
"A7.3",
"A7.4"
],
"open": [
"D24"
]
},
{
"id": "A8",
"actor": "Admin, auditor",
"title": "Audit",
"summary": "Admins and auditors find any record and export evidence; admins set retention.",
"mermaid": "flowchart TD\n  S([Admin or auditor opens the ledger]) --> W{What is needed?}\n  W -->|Find records| Q(Search runs, decisions, releases, policies)\n  Q --> R[Show matching records]\n  R --> X{Evidence needed for a review?}\n  X -->|Yes| EX(Export evidence for the review)\n  EX --> PK[Produce the evidence pack]\n  PK --> E([Evidence ready for auditors])\n  X -->|No| E\n  W -->|Retention| RT(Admin sets how long records stay)\n  RT --> RS[Records kept for that period]\n  RS --> E",
"reqs": [
"A8.1",
"A8.2",
"A8.3"
],
"open": []
},
{
"id": "A9",
"actor": "Admin",
"title": "Incidents",
"summary": "Blocked and failed work is visible, and an incident pauses the agents involved.",
"mermaid": "flowchart TD\n  S([Admin opens incidents]) --> L[Show blocks, denials and failed runs]\n  L --> P(Open an event)\n  P --> D{Needs an incident?}\n  D -->|No| E1([Event reviewed])\n  D -->|Yes| O(Open an incident)\n  O --> PA(Pause the agents involved)\n  PA --> PS[Agents paused]\n  PS --> R(Record the outcome)\n  R --> E2([Incident closed with outcome])",
"reqs": [
"A9.1",
"A9.2",
"A9.3"
],
"open": []
},
{
"id": "A10",
"actor": "Admin",
"title": "Releases",
"summary": "Admin approves a release after seeing changes and tests, stages it and can roll back.",
"mermaid": "flowchart TD\n  S([Release waits for approval]) --> V[Show what changed and test results]\n  V --> OWN{Admin built this agent?}\n  OWN -->|Yes| OT([Another admin must approve])\n  OWN -->|No| D{Approve the release?}\n  D -->|No| DC([Release stays unpublished])\n  D -->|Yes| BC{Bundle unchanged since approval?}\n  BC -->|No| V\n  BC -->|Yes| ST{Release to one group first?}\n  ST -->|Yes| G(Pick the first group)\n  G --> GL[Release live for that group]\n  GL --> OK{Working as expected?}\n  OK -->|No| RB(Roll back the release)\n  RB --> RC{Earlier release still allowed?}\n  RC -->|No| BL[Show what blocks the rollback]\n  RC -->|Yes| RR[Previous release restored]\n  RR --> E2([Rollback outcome recorded])\n  BL --> E2\n  OK -->|Yes| ALL[Release live for everyone]\n  ST -->|No| ALL\n  ALL --> E([Release live])",
"reqs": [
"A10.1",
"A10.2",
"P1.5",
"A10.3",
"A10.4"
],
"open": [
"D19"
]
},
{
"id": "A11",
"actor": "Admin",
"title": "Organisation settings",
"summary": "Residency, default language and notification channels are set for the organisation.",
"mermaid": "flowchart TD\n  S([Admin opens organisation settings]) --> R(Set data residency)\n  R --> L(Set the default language)\n  L --> C(Connect Teams, Slack or email)\n  C --> T{Connection works?}\n  T -->|No| ER[Show the connection error]\n  ER --> C\n  T -->|Yes| SV[Save and record the change]\n  SV --> E([Organisation defaults in place])",
"reqs": [
"A11.1",
"A11.2"
],
"open": [
"D6"
]
},
{
"id": "A12",
"actor": "Admin",
"title": "Building rights",
"summary": "Each user or group gets exact rights to build, share and publish, and when approval is needed.",
"mermaid": "flowchart TD\n  S([Admin opens building rights]) --> P(Pick a user or group)\n  P --> B(Set build, share and publish rights)\n  B --> SH(Set who they may share with)\n  SH --> CH(Set channels they may publish to)\n  CH --> TY(Limit agent types and triggers)\n  TY --> AP(Set when publishing needs approval)\n  AP --> PV[Preview people and agents affected]\n  PV --> OK{Save the change?}\n  OK -->|No| B\n  OK -->|Yes| SV[Save and record the change]\n  SV --> E([Builders work within their rights])",
"reqs": [
"A12.1",
"A12.2",
"A12.3",
"P3.6"
],
"open": [
"D10",
"D21"
]
},
{
"id": "A13",
"actor": "Admin",
"title": "Builder defaults",
"summary": "Every new agent starts with the organisation's checks, models, guardrails and memory policy.",
"mermaid": "flowchart TD\n  S([Admin opens builder defaults]) --> PC(Set required publish checks)\n  PC --> EV(Set minimum eval pass rate)\n  EV --> DM(Set default model per step kind)\n  DM --> GR(Set starting guardrails)\n  GR --> MM{Allow memory at this risk level?}\n  MM -->|Yes| MS(Set memory scopes and retention)\n  MM -->|No| BP\n  MS --> BP(Choose blueprints per user or group)\n  BP --> SV[Save defaults for new agents]\n  SV --> E([New agents inherit the defaults])",
"reqs": [
"A13.1",
"A13.2",
"A13.3",
"A13.4"
],
"open": [
"D13",
"D14"
]
},
{
"id": "A14",
"actor": "Admin",
"title": "Lifecycle oversight",
"summary": "Admin sees stale drafts and unused agents, and restores an archived agent in time.",
"mermaid": "flowchart TD\n  S([Admin opens lifecycle view]) --> W{Review or restore?}\n  W -->|Review| D(Set the unused days threshold)\n  D --> L[Show unpublished drafts and unused agents]\n  L --> B[Show builder and owner for each]\n  B --> E1([Stale agents visible])\n  W -->|Restore| A(Open archived and deleted agents)\n  A --> R{Within retention period?}\n  R -->|Yes| RS(Restore the agent)\n  RS --> OK[Agent restored]\n  OK --> E2([Agent back in the registry])\n  R -->|No| NA([Restore not available])",
"reqs": [
"A14.1",
"A14.2"
],
"open": [
"D15"
]
},
{
"id": "A15",
"actor": "Admin",
"title": "Govern linking",
"summary": "Admin controls who links agents, which agents are callable, and the limits every linked run obeys.",
"mermaid": "flowchart TD\n  S([Admin opens linking settings]) --> WH(Set who may link agents)\n  WH --> PT(Choose allowed linking patterns)\n  PT --> LM(Set organisation run limits)\n  LM --> LW[Owners may lower limits only]\n  LW --> AG(Pick an agent)\n  AG --> CL(Set who may call it)\n  CL --> X{Cross-team calls need owner approval?}\n  X -->|Yes| XO[Called agent owner approves each]\n  X -->|No| MP\n  XO --> MP[Show map of agent calls]\n  MP --> RM{Remove a link?}\n  RM -->|Yes| RL(Remove the link)\n  RL --> MT\n  RM -->|No| MT[Show multi-agent cost, loops, blocks]\n  MT --> E([Linking governed organisation-wide])",
"reqs": [
"A15.1",
"A15.2",
"A15.3",
"A15.4",
"A15.5",
"A15.6",
"A15.7"
],
"open": [
"D16",
"D17",
"D18"
]
},
{
"id": "A16",
"actor": "Admin",
"title": "External and vendor agents",
"summary": "Outside agents are reached only through an allow list with set skills, limits and data classes.",
"mermaid": "flowchart TD\n  S([Admin opens external agents]) --> DR(Switch outgoing and incoming calls)\n  DR --> AL[Show allow list with agent cards]\n  AL --> W{What to do?}\n  W -->|Add| NW(Review the agent card)\n  NW --> D{Approve the agent?}\n  D -->|No| DC([Agent stays off the list])\n  D -->|Yes| SK(Set skills, mandate limits, owner)\n  SK --> DT(Set data classes it may receive)\n  DT --> ON[Agent added to allow list]\n  W -->|Suspend or revoke| SR(Suspend or revoke the agent)\n  SR --> SS[Calls to that agent stop]\n  W -->|Vendor agent| VA(Mark registered vendor agent linkable)\n  VA --> VO(Set its owner, scopes, limits)\n  ON --> E([Outside agents allowed by list only])\n  SS --> E\n  VO --> E",
"reqs": [
"A16.1",
"A16.2",
"A16.3",
"A16.4"
],
"open": [
"D20"
]
},
{
"id": "P1",
"actor": "Admin, team admin",
"title": "Roles and delegated admins",
"summary": "Roles go to people or groups, team admins stay inside their teams, and FDE access ends on a date.",
"mermaid": "flowchart TD\n  S([Admin or team admin opens roles]) --> TA{Signed in as team admin?}\n  TA -->|Yes| TP(Pick a person in own team)\n  TP --> TG(Grant or remove builder)\n  TG --> E\n  TA -->|No| P(Pick a person or group)\n  P --> PG[Show roles, groups, scopes, agents, exceptions]\n  PG --> R{Which role?}\n  R -->|Builder, admin or auditor| A(Assign the role)\n  R -->|Team admin| TM(Choose the teams they manage)\n  TM --> TL[Rights limited to those teams]\n  R -->|Auton FDE| FD(Grant builder for one engagement)\n  FD --> FE(Set the end date)\n  FE --> FN[No approval rights for the FDE]\n  A --> E([Role saved and shown on profile])\n  TL --> E\n  FN --> E",
"reqs": [
"P1.1",
"P1.2",
"P1.3",
"P1.4",
"P1.6"
],
"open": [
"D4",
"D10",
"D28"
]
},
{
"id": "P2",
"actor": "Admin",
"title": "Groups and people",
"summary": "Admin builds groups such as Finance, fills them, and sees everything a group holds.",
"mermaid": "flowchart TD\n  S([Admin opens people and groups]) --> L[List people with groups, roles, source]\n  L --> W{What to do?}\n  W -->|New group| C(Create a group such as Finance)\n  C --> AD(Add people singly or from file)\n  AD --> BF{Every row added?}\n  BF -->|No| FR(Fix and retry the failed rows)\n  FR --> BF\n  BF -->|Yes| OW(Name a group owner)\n  OW --> GV\n  W -->|Synced group| SY[Sync from provider, read only]\n  SY --> GV\n  W -->|Nest| N(Place a group inside another)\n  N --> CY{Cycle or too deep?}\n  CY -->|Yes| RF[Refuse the nesting]\n  RF --> GV\n  CY -->|No| GV[Show members, owners and assignments]\n  W -->|Rename or delete| RD(Rename or delete the group)\n  RD --> RR{Group still referenced?}\n  RR -->|Yes| MV(Move or remove each reference)\n  MV --> DL\n  RR -->|No| DL[Save and record the change]\n  DL --> E\n  GV --> E([Group ready for assignments])",
"reqs": [
"P2.1",
"P2.2",
"P2.3",
"P2.4",
"P2.5",
"P2.6",
"P2.7",
"P2.8",
"P2.10"
],
"open": [
"D25"
]
},
{
"id": "P3",
"actor": "Admin, team admin",
"title": "Assign to people and groups",
"summary": "Any item goes to people or groups with a preview of who gains or loses access, and can be undone.",
"mermaid": "flowchart TD\n  S([Admin opens an item to assign]) --> T(Choose one or many people or groups)\n  T --> K{Grant, block or override?}\n  K -->|Grant| G(Set grant with optional dates)\n  K -->|Block| B(Block the item)\n  K -->|Override| O(Set individual value and reason)\n  O --> CE{Within the parent ceiling?}\n  CE -->|No| RJ[Refuse and show the ceiling]\n  RJ --> O\n  CE -->|Yes| PV\n  G --> PV[Preview who gains or loses access]\n  B --> PV\n  PV --> PA[Show affected agents, runs, decisions]\n  PA --> SV{Save the change?}\n  SV -->|No| T\n  SV -->|Yes| AO{Every item can apply?}\n  AO -->|No| BK[Apply nothing, show the blockers]\n  BK --> T\n  AO -->|Yes| AP[Apply and record in history]\n  AP --> SR[Show effective value and its source]\n  SR --> U{Undo needed?}\n  U -->|Yes| UN(Undo from history)\n  UN --> E\n  U -->|No| E([Access matches intent])",
"reqs": [
"P3.1",
"P3.2",
"P3.3",
"P3.4",
"P3.5",
"P3.6",
"P3.7",
"P3.8",
"P3.9",
"P3.10"
],
"open": [
"D23"
]
},
{
"id": "P4",
"actor": "Admin",
"title": "Scopes",
"summary": "Admin builds a named, owned, versioned bundle of what agents in a group may touch.",
"mermaid": "flowchart TD\n  S([Admin creates a scope]) --> ST{Start from?}\n  ST -->|Template| TP(Pick a template)\n  ST -->|Copy| CP(Copy another scope)\n  ST -->|Blank| IT\n  TP --> IT(Add libraries, tools, models, data classes)\n  CP --> IT\n  IT --> AU(Set autonomy for each action)\n  AU --> AD(Set widest publish audience)\n  AD --> RL(Set run limits)\n  RL --> SI{Allow a service identity?}\n  SI -->|Yes| SA(Name who approves service identity)\n  SI -->|No| OW\n  SA --> OW(Add owner and bilingual description)\n  OW --> PV[Preview affected agents and people]\n  PV --> SV[Save as a new version]\n  SV --> E([Scope ready to assign])",
"reqs": [
"P4.1",
"P4.2",
"P4.3",
"P4.4",
"P4.5",
"P4.6",
"P4.7",
"P4.8",
"P6.1"
],
"open": [
"D22"
]
},
{
"id": "P5",
"actor": "Admin, team admin",
"title": "Scope layers",
"summary": "Organisation baseline caps every scope; teams only narrow it; exceptions widen within it and expire.",
"mermaid": "flowchart TD\n  S([Admin sets organisation baseline]) --> LK(Lock settings for lower scopes)\n  LK --> AS(Assign scopes to people and groups)\n  AS --> TA(Team admin edits a team scope)\n  TA --> N{Narrower and not locked?}\n  N -->|No| RF[Refuse and show parent limit]\n  RF --> TA\n  N -->|Yes| SV[Save the team scope]\n  SV --> EX{Someone needs more access?}\n  EX -->|No| E([Layers in place])\n  EX -->|Yes| GE(Admin grants an exception)\n  GE --> RS(Add reason and end date)\n  RS --> CE{Within the parent ceiling?}\n  CE -->|No| RX[Refuse the exception]\n  CE -->|Yes| SE[Exception active until end date]\n  SE --> E\n  RX --> E",
"reqs": [
"P5.1",
"P5.2",
"P5.3",
"P5.4",
"P5.5"
],
"open": []
},
{
"id": "P6",
"actor": "Admin",
"title": "Preview and simulate access",
"summary": "Admin sees the effect of a change, or why one action is allowed, before acting.",
"mermaid": "flowchart TD\n  S([Admin opens access preview]) --> W{What to check?}\n  W -->|Pending change| PC[Show affected agents, people, runs, decisions]\n  PC --> D{Change looks right?}\n  D -->|No| ED(Adjust the change)\n  ED --> PC\n  D -->|Yes| SV[Save the change]\n  W -->|One action| Q(Pick person, agent, action, data)\n  Q --> R[Show allowed or blocked]\n  R --> LY[Show the layer that decided]\n  W -->|Agent rights| AG(Pick an agent)\n  AG --> AR[Show who edits, uses, shares, approves]\n  W -->|Compare| CM(Pick two scopes or versions)\n  CM --> SD[Show them side by side]\n  SV --> E([Admin acts on a known effect])\n  LY --> E\n  AR --> E\n  SD --> E",
"reqs": [
"P6.1",
"P6.2",
"P6.3",
"P6.4"
],
"open": []
},
{
"id": "P7",
"actor": "Admin, team admin",
"title": "Scope requests",
"summary": "More scope is approved with an end date, narrowed or declined, never by the requester.",
"mermaid": "flowchart TD\n  S([Scope request arrives]) --> RT{Item owner reviews first?}\n  RT -->|Yes| IO(Item owner reviews the request)\n  RT -->|No| Q\n  IO --> Q[Request joins the approval queue]\n  Q --> WD{Withdrawn or requester gone?}\n  WD -->|Yes| CL[Close and tell the reviewer]\n  CL --> E\n  WD -->|No| WT{Reviewer acts in time?}\n  WT -->|No| ES[Send to the admins]\n  ES --> V\n  WT -->|Yes| V(Open requester, agent, item, reason, risk)\n  V --> SF{Reviewer made this request?}\n  SF -->|Yes| OA([Another approver must decide])\n  SF -->|No| D{Decision?}\n  D -->|Approve| AP(Set end date within maximum)\n  D -->|Approve less| AL(Narrow the item or duration)\n  D -->|Decline| DC(Give a reason)\n  AP --> G[Grant active until end date]\n  AL --> G\n  DC --> N[Decline recorded with reason]\n  G --> E([Request closed and recorded])\n  N --> E",
"reqs": [
"P7.1",
"P7.2",
"P7.3",
"P7.4",
"P1.5",
"P7.5",
"P7.6",
"P7.7",
"P7.8"
],
"open": []
},
{
"id": "P8",
"actor": "Admin",
"title": "Access review and clean-up",
"summary": "Access is confirmed on a cycle, unused grants are removed, and scope drift is visible.",
"mermaid": "flowchart TD\n  S([Admin starts an access review]) --> SC(Choose cycle and what is reviewed)\n  SC --> NR(Set the no-response rule)\n  NR --> SD[Send items to team admins and owners]\n  SD --> RV{Reviewer response?}\n  RV -->|Confirm| K[Access kept]\n  RV -->|Remove| RM[Access removed]\n  RV -->|None| RU[Keep, flag or remove by rule]\n  K --> UN[Show unused grants, tools, libraries]\n  RM --> UN\n  RU --> UN\n  UN --> BR(Select unused items to remove)\n  BR --> PV[Preview who loses access]\n  PV --> RB[Remove the items in bulk]\n  RB --> DR[Show agents exceeding owner access]\n  DR --> E([Access matches current need])",
"reqs": [
"P8.1",
"P8.2",
"P8.3",
"P8.4",
"P3.6"
],
"open": [
"D27"
]
},
{
"id": "P9",
"actor": "Admin",
"title": "Scope change and emergency revoke",
"summary": "Removing access takes effect at once, and the admin chooses whether affected agents keep running or pause.",
"mermaid": "flowchart TD\n  S([Admin needs to remove access]) --> W{What kind?}\n  W -->|Scope change| SC(Remove items from a scope)\n  SC --> PV[Preview affected agents and runs]\n  PV --> CH\n  W -->|Emergency| EM(Pick the item to revoke)\n  EM --> AL[Revoke it from every scope]\n  AL --> CF{In force at every gateway?}\n  CF -->|No| RT[Retry unconfirmed gateways]\n  RT --> CF\n  CF -->|Yes| CH{Affected agents keep running?}\n  CH -->|Keep running| KR[Agents run without removed items]\n  CH -->|Pause| PA[Agents pause until owner acts]\n  W -->|One person| PS(Suspend the person)\n  PS --> PR[Builder, owner, share rights suspended]\n  KR --> L[Record the change]\n  PA --> L\n  PR --> L\n  L --> RS{Restore needed later?}\n  RS -->|Yes| RE(Restore to former scopes with reason)\n  RE --> E\n  RS -->|No| E([Access removed with chosen effect])",
"reqs": [
"P9.1",
"P9.2",
"P9.3",
"P6.1",
"P9.4",
"P9.5"
],
"open": [
"D26"
]
},
{
"id": "P10",
"actor": "Admin",
"title": "Environments",
"summary": "Builders draft privately, and production tools and data need an approved release.",
"mermaid": "flowchart TD\n  S([Admin sets up environments]) --> DS(Turn on private draft spaces)\n  DS --> TD(Choose test data or no real effects)\n  TD --> DR[Drafts run only for their builder]\n  DR --> SC(Set a scope for each stage)\n  SC --> RA{Release approved?}\n  RA -->|Yes| LV[Agent uses production tools and data]\n  RA -->|No| ST[Agent stays on test scope]\n  LV --> E([Stages kept apart])\n  ST --> E",
"reqs": [
"P10.1",
"P10.2"
],
"open": [
"D30"
]
},
{
"id": "P11",
"actor": "Admin",
"title": "System settings",
"summary": "Admin controls providers, routes, quotas, guardrails, keys and what FDEs may change.",
"mermaid": "flowchart TD\n  S([Admin opens system settings]) --> W{Which area?}\n  W -->|Providers| PR(Manage providers, keys and regions)\n  W -->|Routes| RT(Edit model order and fallbacks)\n  RT --> RS{Fallback stays in residency?}\n  RS -->|No| RF[Refuse the route]\n  RF --> RT\n  RS -->|Yes| PV\n  W -->|Limits| Q(Set quotas and guardrail thresholds)\n  W -->|Data| SY(Set sync schedules and PII rules)\n  W -->|Platform| FT(Set features, branding, formats, tracing)\n  W -->|API access| K(Create, rotate or revoke keys)\n  K --> KO(Set owner, scope and end date)\n  W -->|FDE rights| FR(Set what FDEs may change)\n  FR --> FL[Direct, needs approval or blocked]\n  PR --> PV[Preview effect of the change]\n  Q --> PV\n  SY --> PV\n  FT --> PV\n  KO --> PV\n  FL --> PV\n  PV --> SV[Apply and record in history]\n  SV --> E([Settings in force])",
"reqs": [
"P11.1",
"P11.2",
"P11.3",
"P11.4",
"P11.5",
"P11.6",
"P11.7",
"P11.8",
"P11.9",
"P11.10",
"P12.1",
"P12.2"
],
"open": [
"D31"
]
},
{
"id": "P12",
"actor": "Admin",
"title": "Settings change control",
"summary": "Every setting change is previewed, approved where needed, recorded and reversible.",
"mermaid": "flowchart TD\n  S([A settings change starts]) --> WH{Where does it come from?}\n  WH -->|Auton FDE| FR[Show request with diff and effect]\n  FR --> AD{Admin approves?}\n  AD -->|No| DC([Request declined])\n  AD -->|Yes| PV\n  WH -->|Admin| PV[Preview and simulate on recent runs]\n  WH -->|Import| IM(Import bundle, fill site values)\n  IM --> PV\n  WH -->|Drift found| DR(Pick live or code version)\n  DR --> PV\n  PV --> CC{Changed by another admin meanwhile?}\n  CC -->|Yes| BV[Show both versions]\n  BV --> PV\n  CC -->|No| WN{Apply now?}\n  WN -->|Later| SC(Schedule for a set time)\n  SC --> AP\n  WN -->|Now| AP[Apply and record before and after]\n  AP --> AA{Applied on every service?}\n  AA -->|No| UR[Restore the earlier version]\n  UR --> E\n  AA -->|Yes| RB{Roll back later?}\n  RB -->|Yes| RL(Roll back to an earlier version)\n  RL --> E\n  RB -->|No| E([Configuration versioned and recorded])",
"reqs": [
"P12.1",
"P12.2",
"P12.3",
"P12.4",
"P12.5",
"P12.6",
"P12.7",
"P12.8",
"P12.9",
"P12.10"
],
"open": [
"D31"
]
}
];
