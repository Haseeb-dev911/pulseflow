export interface NavLinkItem {
  label: string;
  href: string;
  description?: string;
}

export const MARKETING_NAV_LINKS: readonly NavLinkItem[] = [
  { label: "About Us", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Our Team", href: "/team" },
  { label: "Policy", href: "/policy" },
  { label: "Contact Us", href: "/contact" },
] as const;

export interface PreviewTask {
  id: string;
  title: string;
  list: string;
  status: "In Progress" | "In Review" | "To Do" | "Done";
  statusColor: string;
  priority: "Urgent" | "High" | "Normal";
  priorityColor: string;
  assignee: {
    name: string;
    initials: string;
    avatarBg: string;
  };
  dueDate: string;
  subtasks: string;
  tag: string;
}

export const HERO_PREVIEW_TASKS: readonly PreviewTask[] = [
  {
    id: "PF-104",
    title: "Ship role-based permission matrix for Workspace Admins",
    list: "Core Platform · Sprint 14",
    status: "In Progress",
    statusColor: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/25",
    priority: "Urgent",
    priorityColor: "text-rose-500",
    assignee: {
      name: "John Carter",
      initials: "JC",
      avatarBg: "bg-indigo-600",
    },
    dueDate: "Today",
    subtasks: "4/6",
    tag: "RBAC",
  },
  {
    id: "PF-108",
    title: "Design multi-view Kanban swimlanes & drag state polish",
    list: "Design System · UI v2",
    status: "In Review",
    statusColor: "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/25",
    priority: "High",
    priorityColor: "text-amber-500",
    assignee: {
      name: "Emily Brooks",
      initials: "EB",
      avatarBg: "bg-pink-600",
    },
    dueDate: "Tomorrow",
    subtasks: "3/3",
    tag: "Design",
  },
  {
    id: "PF-112",
    title: "Optimize sprint velocity chart & live time-tracking rollups",
    list: "Analytics · Q4 Release",
    status: "To Do",
    statusColor: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25",
    priority: "Normal",
    priorityColor: "text-sky-500",
    assignee: {
      name: "Tom Bennett",
      initials: "TB",
      avatarBg: "bg-emerald-600",
    },
    dueDate: "Dec 16",
    subtasks: "1/5",
    tag: "Analytics",
  },
  {
    id: "PF-115",
    title: "Publish enterprise onboarding checklist & SSO runbook",
    list: "Customer Success · Docs",
    status: "Done",
    statusColor: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/25",
    priority: "High",
    priorityColor: "text-amber-500",
    assignee: {
      name: "Harry Dawson",
      initials: "HD",
      avatarBg: "bg-violet-600",
    },
    dueDate: "Completed",
    subtasks: "5/5",
    tag: "Docs",
  },
] as const;

export interface HierarchyLevel {
  id: string;
  level: string;
  example: string;
  summary: string;
  details: readonly string[];
  accent: string;
}

export const HIERARCHY_LEVELS: readonly HierarchyLevel[] = [
  {
    id: "workspace",
    level: "Workspace",
    example: "Northstar Digital Group",
    summary: "Your organization's secure root tenant with global RBAC, billing, and shared templates.",
    details: ["5-tier Role Matrix (Owner to Guest)", "Unified SSO & audit trail", "Cross-team workspace pulse"],
    accent: "from-violet-600 to-indigo-600",
  },
  {
    id: "space",
    level: "Space",
    example: "Product & Core Engineering",
    summary: "Dedicated departments or product lines with custom statuses, fields, and member privacy.",
    details: ["Department-level permissions", "Custom workflow statuses", "Private or workspace-wide access"],
    accent: "from-indigo-600 to-sky-500",
  },
  {
    id: "folder",
    level: "Folder",
    example: "Q4 Platform Launch",
    summary: "Group related sprints, client deliverables, or releases cleanly inside any Space.",
    details: ["Roll-up progress bars", "Shared folder views", "Archive completed initiatives"],
    accent: "from-sky-500 to-cyan-500",
  },
  {
    id: "list",
    level: "List",
    example: "Sprint 14 — API & Auth",
    summary: "Actionable containers that power List, Kanban Board, Calendar, and Timeline views.",
    details: ["Flexible grouping & sorting", "Direct or nested under Folders", "Custom priority & effort tags"],
    accent: "from-emerald-500 to-teal-500",
  },
  {
    id: "task",
    level: "Task & Subtask",
    example: "Verify JWT refresh token flow",
    summary: "Granular deliverables with assignees, dependencies, checklists, comments, and live timers.",
    details: ["Nested subtasks & checklists", "Inline @mentions & attachments", "Built-in live time tracking"],
    accent: "from-fuchsia-500 to-pink-500",
  },
] as const;

export interface DepartmentUseCase {
  id: string;
  name: string;
  headline: string;
  description: string;
  lead: string;
  leadRole: string;
  metrics: readonly { label: string; value: string }[];
  bullets: readonly string[];
}

export const DEPARTMENT_USE_CASES: readonly DepartmentUseCase[] = [
  {
    id: "engineering",
    name: "Engineering",
    headline: "Ship sprints faster with zero status meetings.",
    description:
      "Connect product roadmaps, sprint backlogs, bug triage, and code-review queues inside one structured hierarchy.",
    lead: "Tom Bennett",
    leadRole: "VP of Engineering",
    metrics: [
      { label: "Sprint velocity lift", value: "+38%" },
      { label: "Triage cycle time", value: "1.4 hrs" },
      { label: "Review bottlenecks", value: "-52%" },
    ],
    bullets: [
      "Automated sprint rollovers and WIP limits per column",
      "Granular subtasks & Definition-of-Done checklists",
      "Manager review gates from In Review to Done",
    ],
  },
  {
    id: "product",
    name: "Product",
    headline: "Turn customer insight into clear quarterly roadmaps.",
    description:
      "Link OKR goals directly to feature Lists so every stakeholder sees real-time progress without manual slide decks.",
    lead: "Sarah Mitchell",
    leadRole: "Head of Product",
    metrics: [
      { label: "On-time releases", value: "94%" },
      { label: "Stakeholder clarity", value: "4.9/5" },
      { label: "Alignment score", value: "+61%" },
    ],
    bullets: [
      "Live Goals & Key Results tied to task completion",
      "Intake Forms that convert requests directly into backlog tasks",
      "Collaborative Docs pinned alongside active sprints",
    ],
  },
  {
    id: "design",
    name: "Design",
    headline: "Visual briefs, whiteboards, and review cycles in sync.",
    description:
      "Keep creative direction, component specs, and stakeholder sign-offs right beside engineering implementation.",
    lead: "Emily Brooks",
    leadRole: "Design Director",
    metrics: [
      { label: "Feedback turnaround", value: "3.2x" },
      { label: "Revision rounds", value: "-40%" },
      { label: "Asset reuse", value: "88%" },
    ],
    bullets: [
      "Spatial Whiteboards for early wireframing & flows",
      "Clear visual approvals with threaded comments",
      "Shared component & handoff checklists",
    ],
  },
  {
    id: "operations",
    name: "Operations",
    headline: "Predictable client delivery with role-safe governance.",
    description:
      "Manage client onboarding, billable hours, and cross-functional SLAs with Guest-safe permissions.",
    lead: "Harry Dawson",
    leadRole: "Director of Operations",
    metrics: [
      { label: "Billable capture", value: "+27%" },
      { label: "Onboarding speed", value: "2 days" },
      { label: "SLA compliance", value: "99.4%" },
    ],
    bullets: [
      "Built-in live timer & exportable timesheet summaries",
      "Scoped Guest access for external clients & partners",
      "Executive dashboards for workload and capacity",
    ],
  },
] as const;

export interface TestimonialItem {
  quote: string;
  author: string;
  role: string;
  company: string;
  initials: string;
  accent: string;
}

export const TESTIMONIALS: readonly TestimonialItem[] = [
  {
    quote:
      "PulseFlow replaced three separate tools for our engineering and client delivery teams within two weeks. The Space-to-Subtask hierarchy feels effortless.",
    author: "John Carter",
    role: "Chief Technology Officer",
    company: "Northstar Labs",
    initials: "JC",
    accent: "bg-indigo-600",
  },
  {
    quote:
      "Our Team Leads finally have clear visibility into In Review queues without pinging developers on chat every hour. Sprint handoffs are night and day.",
    author: "Sarah Mitchell",
    role: "Director of Product",
    company: "Oakridge Systems",
    initials: "SM",
    accent: "bg-pink-600",
  },
  {
    quote:
      "Role-based access control out of the box meant we could invite external clients as Guests on day one without worrying about internal roadmap leaks.",
    author: "Harry Dawson",
    role: "VP of Operations",
    company: "Brightline Studio",
    initials: "HD",
    accent: "bg-emerald-600",
  },
] as const;

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  department: "Leadership" | "Engineering" | "Product & Design" | "Customer Success";
  location: string;
  initials: string;
  gradient: string;
  bio: string;
  focus: string;
}

export const TEAM_MEMBERS: readonly TeamMember[] = [
  {
    id: "john-carter",
    name: "John Carter",
    role: "Co-Founder & Chief Executive Officer",
    department: "Leadership",
    location: "San Francisco, CA",
    initials: "JC",
    gradient: "from-violet-600 to-indigo-600",
    bio: "Previously led distributed platform engineering teams for 12 years before founding PulseFlow to eliminate tool sprawl.",
    focus: "Product strategy & enterprise trust",
  },
  {
    id: "sarah-mitchell",
    name: "Sarah Mitchell",
    role: "Co-Founder & Head of Product",
    department: "Leadership",
    location: "London, UK",
    initials: "SM",
    gradient: "from-pink-600 to-rose-500",
    bio: "Obsessed with hierarchical clarity, keyboard-first workflows, and making complex multi-team planning feel lightweight.",
    focus: "Workspace hierarchy & customer workflows",
  },
  {
    id: "tom-bennett",
    name: "Tom Bennett",
    role: "VP of Engineering",
    department: "Engineering",
    location: "New York, NY",
    initials: "TB",
    gradient: "from-indigo-600 to-sky-500",
    bio: "Architects PulseFlow's real-time state engine, sub-50ms view switching, and strict tenant-level RBAC enforcement.",
    focus: "Platform architecture & performance",
  },
  {
    id: "emily-brooks",
    name: "Emily Brooks",
    role: "Principal Product Designer",
    department: "Product & Design",
    location: "Toronto, Canada",
    initials: "EB",
    gradient: "from-fuchsia-600 to-violet-600",
    bio: "Shapes the visual craft, typography, and motion language across PulseFlow's List, Board, Docs, and Dashboard views.",
    focus: "Design system & interaction craft",
  },
  {
    id: "harry-dawson",
    name: "Harry Dawson",
    role: "Director of Solutions & Operations",
    department: "Customer Success",
    location: "Chicago, IL",
    initials: "HD",
    gradient: "from-emerald-600 to-teal-500",
    bio: "Guides scaling organizations through workspace migrations, custom permission modeling, and agile sprint adoption.",
    focus: "Enterprise onboarding & SLA excellence",
  },
  {
    id: "david-clarke",
    name: "David Clarke",
    role: "Staff Frontend Engineer",
    department: "Engineering",
    location: "Austin, TX",
    initials: "DC",
    gradient: "from-sky-600 to-cyan-500",
    bio: "Leads accessibility, optimistic UI mutations, and keyboard shortcuts across tasks, checklists, and live timers.",
    focus: "Interactive views & accessibility",
  },
  {
    id: "rachel-foster",
    name: "Rachel Foster",
    role: "Lead UX Researcher",
    department: "Product & Design",
    location: "Seattle, WA",
    initials: "RF",
    gradient: "from-amber-500 to-orange-500",
    bio: "Partners weekly with engineering managers and agency leads to refine PulseFlow's onboarding and reporting workflows.",
    focus: "Workflow research & usability",
  },
  {
    id: "oliver-grant",
    name: "Oliver Grant",
    role: "Enterprise Security & Compliance Lead",
    department: "Customer Success",
    location: "Boston, MA",
    initials: "OG",
    gradient: "from-slate-700 to-indigo-600",
    bio: "Oversees encryption standards, audit logging, and SOC 2 compliance so every customer workspace stays audit-ready.",
    focus: "Data governance & RBAC security",
  },
] as const;

export interface ServiceOffering {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  deliverables: readonly string[];
  badge: string;
  accent: string;
}

export const SERVICE_OFFERINGS: readonly ServiceOffering[] = [
  {
    id: "workspace-architecture",
    title: "Workspace & Hierarchy Engine",
    subtitle: "Core SaaS Platform",
    description:
      "Organize unlimited Spaces, Folders, Lists, Tasks, and Subtasks with custom statuses, priority flags, and multi-view switching.",
    deliverables: [
      "List, Kanban Board, Calendar & Timeline views",
      "Custom fields & reusable Space templates",
      "Instant Global Search (Ctrl+K) & Quick Create",
    ],
    badge: "Included in all plans",
    accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-500/10",
  },
  {
    id: "rbac-governance",
    title: "Role-Based Access & Governance",
    subtitle: "Enterprise Security",
    description:
      "Enforce crisp operational boundaries across Owners, Admins, Team Leads, Developers, and external Guests out of the box.",
    deliverables: [
      "5-tier permission matrix with Space-level overrides",
      "Invite flows & Guest-scoped sharing links",
      "Complete workspace activity & audit trails",
    ],
    badge: "Zero-trust ready",
    accent: "text-violet-600 dark:text-violet-400 bg-violet-500/10",
  },
  {
    id: "time-analytics",
    title: "Time Tracking & Executive Analytics",
    subtitle: "Visibility & Reporting",
    description:
      "Capture live billable and sprint hours directly on tasks, then roll everything into real-time velocity and workload dashboards.",
    deliverables: [
      "One-click live task timer & manual timesheets",
      "Burndown, velocity & capacity widgets",
      "CSV & executive summary exports",
    ],
    badge: "Real-time rollups",
    accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
  },
  {
    id: "docs-whiteboards",
    title: "Connected Docs, Goals & Whiteboards",
    subtitle: "Knowledge & Strategy",
    description:
      "Keep product specs, OKRs, intake forms, and spatial brainstorming boards permanently linked to execution tasks.",
    deliverables: [
      "Collaborative team wikis & sprint runbooks",
      "Goal trees tied automatically to List progress",
      "Client-ready intake forms that create tasks",
    ],
    badge: "All-in-one suite",
    accent: "text-pink-600 dark:text-pink-400 bg-pink-500/10",
  },
  {
    id: "migration-onboarding",
    title: "Guided Migration & Team Onboarding",
    subtitle: "Professional Services",
    description:
      "Move cleanly from legacy spreadsheets, Jira, or Trello with dedicated workspace architects led by our Customer Success team.",
    deliverables: [
      "Custom hierarchy mapping workshop",
      "Historical task & status import assistance",
      "Role-specific training sessions for Leads & Members",
    ],
    badge: "White-glove",
    accent: "text-sky-600 dark:text-sky-400 bg-sky-500/10",
  },
  {
    id: "dedicated-sla",
    title: "Dedicated Solutions & 99.9% SLA",
    subtitle: "Enterprise Support",
    description:
      "Get priority engineering support, custom security reviews, and quarterly workflow health checks for growing organizations.",
    deliverables: [
      "Dedicated Slack & priority ticket channel",
      "Custom SSO / SAML rollout support",
      "Quarterly workspace optimization reviews",
    ],
    badge: "Enterprise SLA",
    accent: "text-amber-600 dark:text-amber-400 bg-amber-500/10",
  },
] as const;

export interface PricingTier {
  name: string;
  tagline: string;
  monthlyPrice: string;
  annualPrice: string;
  unit: string;
  popular?: boolean;
  ctaLabel: string;
  ctaHref: string;
  features: readonly string[];
}

export const PRICING_TIERS: readonly PricingTier[] = [
  {
    name: "Free Forever",
    tagline: "Best for personal workflows and small side projects.",
    monthlyPrice: "$0",
    annualPrice: "$0",
    unit: "forever",
    ctaLabel: "Get Started Free",
    ctaHref: "/signup",
    features: [
      "Unlimited tasks & checklists",
      "Up to 3 Spaces & List/Board views",
      "Collaborative Docs & Whiteboards",
      "2-factor security & theme customization",
    ],
  },
  {
    name: "Unlimited",
    tagline: "Ideal for fast-moving teams needing full workspace scale.",
    monthlyPrice: "$9",
    annualPrice: "$7",
    unit: "per member / mo",
    popular: true,
    ctaLabel: "Start Free Trial",
    ctaHref: "/signup",
    features: [
      "Unlimited Spaces, Folders & Dashboards",
      "Live Time Tracking & Goal OKRs",
      "Custom statuses & Guest permissions",
      "Priority email & chat support",
    ],
  },
  {
    name: "Business",
    tagline: "Advanced sprint controls, workload, and RBAC governance.",
    monthlyPrice: "$16",
    annualPrice: "$12",
    unit: "per member / mo",
    ctaLabel: "Start Business Trial",
    ctaHref: "/signup",
    features: [
      "Full 5-role RBAC & private Space locks",
      "Timeline, Workload & Sprint velocity",
      "Intake Forms & custom field formulas",
      "Guided team onboarding session",
    ],
  },
  {
    name: "Enterprise",
    tagline: "Custom security, dedicated architect, and 99.9% SLA.",
    monthlyPrice: "Custom",
    annualPrice: "Custom",
    unit: "annual billing",
    ctaLabel: "Contact Sales",
    ctaHref: "/contact",
    features: [
      "SAML SSO & custom audit retention",
      "Dedicated Solutions Architect",
      "White-glove data migration",
      "99.9% uptime SLA & legal review",
    ],
  },
] as const;
