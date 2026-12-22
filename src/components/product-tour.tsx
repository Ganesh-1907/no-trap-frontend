import { useEffect, useState, type ReactNode } from "react";
import {
  Check,
  ChevronRight,
  CreditCard,
  FileSignature,
  FileText,
  FolderOpen,
  LayoutDashboard,
  ListChecks,
  MailPlus,
  MessageSquare,
  MousePointer2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { appBtnGhost, appBtnPrimary } from "@/components/app-shell";
import { useSessionUser } from "@/lib/agreements";

const SEEN_PREFIX = "notrap_tour_seen:";
const PENDING_PREFIX = "notrap_tour_pending:";

type DemoScreen =
  | "projects"
  | "newProject"
  | "wizardDocs"
  | "workspace"
  | "documents"
  | "team"
  | "draftEdit"
  | "approved";

type TourStep = {
  title: string;
  body: string;
  screen: DemoScreen;
  points: string[];
};

const STEPS: TourStep[] = [
  {
    title: "Start on your Projects page",
    body: "Every project you are part of lives here. To begin, click New project — or open an existing row to go straight into its workspace.",
    screen: "projects",
    points: [
      "Status and “Action needed” show whose turn it is",
      "Search by project, client or provider",
      "Use the role and status filters to narrow the list",
    ],
  },
  {
    title: "Create a project from one email",
    body: "Choose whether you are the service provider or the client, then enter only the other person's email and a project title.",
    screen: "newProject",
    points: [
      "No client list to maintain — just type the email",
      "New to NoTrap? They get a sign-up link",
      "Already have an account? They get a sign-in link",
    ],
  },
  {
    title: "Upload documents while you set it up",
    body: "The wizard then walks through Commercial terms, Documents, Scope of Work and Team. In Documents, click the upload box to add files straight away.",
    screen: "wizardDocs",
    points: [
      "PDFs, images, spreadsheets, audio and video are accepted",
      "Voice notes and call recordings go here too",
      "You can also skip this and upload later from the Documents tab",
    ],
  },
  {
    title: "Inside a project, everything has a tab",
    body: "Open a project and use the tabs to move between Agreement, Scope of Work, Documents, Commercials, Payments, Team and Chat.",
    screen: "workspace",
    points: [
      "Documents and Team are separate tabs, not hidden in a menu",
      "Commercials and Payments are only for the client and provider",
      "Chat keeps the whole team in one place",
    ],
  },
  {
    title: "Add files from the Documents tab",
    body: "After the project exists, open Documents and use the upload area any time. Every file row has View and Download.",
    screen: "documents",
    points: [
      "Drag files onto the box or click to choose them",
      "View opens a file in a new tab",
      "There is no separate Voice Records tab — audio belongs here",
    ],
  },
  {
    title: "Add developers after the project exists",
    body: "A developer or viewer needs a project first. Open the project, go to Team, then click Add member and enter their email.",
    screen: "team",
    points: [
      "You cannot add a developer from the Projects list",
      "Choose Developer or Viewer when adding them",
      "Developers and viewers can see scope, documents and chat — not money",
    ],
  },
  {
    title: "Edit until the client signs off",
    body: "While the project is a draft or waiting for the client, click Edit at the top of any project page. All changes happen on that edit page.",
    screen: "draftEdit",
    points: [
      "If the client rejects items, they are marked Needs changes",
      "You can then edit and send the agreement again",
      "Once the client approves, the Edit button disappears",
    ],
  },
  {
    title: "After approval, raise a change request",
    body: "When the client has approved, direct editing is closed. Open Agreement, expand Change Requests and click New change request.",
    screen: "approved",
    points: [
      "This is the only way to change an approved project",
      "The other side reviews and approves the request",
      "Every request and decision stays in the history",
    ],
  },
  {
    title: "You're ready",
    body: "Create your first project when you are ready. You can replay this walkthrough any time from your profile menu or the empty Projects page.",
    screen: "workspace",
    points: [
      "Start with the other person's email",
      "Add documents, scope and your team",
      "Send it when you want the client to review",
    ],
  },
];

function storageKey(prefix: string, email: string) {
  return `${prefix}${email.trim().toLowerCase()}`;
}

function readSeen(email: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(storageKey(SEEN_PREFIX, email)) === "1";
  } catch {
    return false;
  }
}

function readPending(email: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(storageKey(PENDING_PREFIX, email)) === "1";
  } catch {
    return false;
  }
}

function markSeen(email: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(SEEN_PREFIX, email), "1");
    window.localStorage.removeItem(storageKey(PENDING_PREFIX, email));
  } catch {
    // Storage blocked: the tour simply is not remembered.
  }
}

/** Set by sign-up so the tour opens once after a new account lands on its projects. */
export function markTourPending(email: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(PENDING_PREFIX, email), "1");
  } catch {
    // Storage blocked: no automatic tour, but the profile menu can still start one.
  }
}

/* -------------------------------------------------------------------------- */
/* A small, non-interactive sample of the real screens. It is aria-hidden and  */
/* has no buttons or links, so it cannot be tabbed into or submitted.         */
/* -------------------------------------------------------------------------- */

const demoText = "text-[11px] leading-snug";
const demoMuted = "text-app-muted";
const demoCard = "rounded-lg border border-app-line bg-app-surface";
const demoBtn =
  "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-[11px] font-semibold";
const demoBtnPrimary = `${demoBtn} bg-app-accent text-white`;
const demoBtnGhost = `${demoBtn} border border-app-line bg-app-surface text-app-ink`;
const demoPill =
  "rounded-full border border-app-line bg-app-canvas px-2 py-0.5 text-[10px] font-semibold text-app-muted";

/** Ring the one control the step is talking about, with a small pointer. */
function Focus({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`relative rounded-md ring-2 ring-app-accent ring-offset-2 ring-offset-app-surface ${className}`}
    >
      {children}
      <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-app-accent text-white shadow">
        <MousePointer2 className="h-3 w-3" aria-hidden="true" />
      </span>
    </div>
  );
}

function DemoInput({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <div>
      <p className={`${demoText} mb-1 font-semibold text-app-ink`}>{label}</p>
      <div
        className={`${demoText} flex min-h-8 items-center gap-2 rounded-md border border-app-line bg-app-surface px-2.5 text-app-ink`}
      >
        {icon}
        <span className="truncate">{value}</span>
      </div>
    </div>
  );
}

function ProjectsScreen() {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-base font-bold text-app-ink">Projects</p>
          <p className={`${demoText} ${demoMuted}`}>Every agreement you are part of.</p>
        </div>
        <Focus>
          <span className={demoBtnPrimary}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New project
          </span>
        </Focus>
      </div>
      <div className="flex gap-1.5">
        <div
          className={`${demoText} flex min-h-8 flex-1 items-center gap-1.5 rounded-md border border-app-line bg-app-surface px-2.5 ${demoMuted}`}
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" /> Search projects
        </div>
        <span
          className={`${demoText} flex min-h-8 items-center rounded-md border border-app-line bg-app-surface px-2.5 ${demoMuted}`}
        >
          My role
        </span>
        <span
          className={`${demoText} flex min-h-8 items-center rounded-md border border-app-line bg-app-surface px-2.5 ${demoMuted}`}
        >
          Status
        </span>
      </div>
      <div className={`${demoCard} overflow-hidden`}>
        <div
          className={`${demoText} grid grid-cols-[1.4fr_0.8fr_0.8fr] gap-2 border-b border-app-line bg-app-canvas px-3 py-2 font-semibold ${demoMuted}`}
        >
          <span>Project</span>
          <span>Status</span>
          <span>Your role</span>
        </div>
        {[
          {
            name: "Website redesign",
            status: "Waiting for client",
            role: "Service provider",
            tone: "bg-amber-100 text-amber-900",
          },
          {
            name: "Brand identity",
            status: "Approved",
            role: "Service provider",
            tone: "bg-emerald-100 text-emerald-900",
          },
          {
            name: "Mobile app",
            status: "Draft",
            role: "Client",
            tone: "bg-slate-100 text-slate-700",
          },
        ].map((p) => (
          <div
            key={p.name}
            className={`${demoText} grid grid-cols-[1.4fr_0.8fr_0.8fr] items-center gap-2 border-b border-app-line px-3 py-2 last:border-0`}
          >
            <span className="truncate font-medium text-app-ink">{p.name}</span>
            <span>
              <span className={`${demoPill} ${p.tone}`}>{p.status}</span>
            </span>
            <span className="truncate text-app-ink">{p.role}</span>
          </div>
        ))}
      </div>
      <p className={`${demoText} ${demoMuted}`}>Tip: click any row to open that project.</p>
    </div>
  );
}

function NewProjectScreen() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="font-display text-base font-bold text-app-ink">New project</p>
        <span className={demoPill}>Step 1 of 5 · Basic details</span>
      </div>
      <div className={`${demoCard} space-y-3 p-3`}>
        <div>
          <p className={`${demoText} mb-1 font-semibold text-app-ink`}>Your role in this project</p>
          <div className="grid grid-cols-2 gap-2">
            <span
              className={`${demoText} rounded-md border border-app-accent bg-app-accent/5 px-2 py-2 text-center font-semibold text-app-accent-ink`}
            >
              I am the service provider
            </span>
            <span
              className={`${demoText} rounded-md border border-app-line px-2 py-2 text-center text-app-ink`}
            >
              I am the client
            </span>
          </div>
        </div>
        <Focus>
          <DemoInput
            label="Client email"
            value="client@example.com"
            icon={<MailPlus className="h-3.5 w-3.5" aria-hidden="true" />}
          />
        </Focus>
        <DemoInput label="Project title" value="Website redesign" />
        <div className="flex justify-end gap-2">
          <span className={demoBtnGhost}>Cancel</span>
          <span className={demoBtnPrimary}>
            Next <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
      <p className={`${demoText} ${demoMuted}`}>
        No client list: enter the email and they are linked when you save.
      </p>
    </div>
  );
}

const WIZARD_STEPS = [
  { label: "Basic details", icon: LayoutDashboard },
  { label: "Commercial terms", icon: Wallet },
  { label: "Documents", icon: FolderOpen },
  { label: "Scope of Work", icon: ListChecks },
  { label: "Team", icon: Users },
];

function WizardDocsScreen() {
  return (
    <div className="grid grid-cols-[108px_1fr] gap-2">
      <div className={`${demoCard} overflow-hidden`}>
        {WIZARD_STEPS.map(({ label, icon: Icon }, i) => (
          <div
            key={label}
            className={`${demoText} flex items-center gap-1.5 border-b border-app-line px-2 py-2 last:border-0 ${
              i === 2 ? "bg-app-accent-soft font-semibold text-app-accent-ink" : demoMuted
            }`}
          >
            <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </div>
        ))}
      </div>
      <div className={`${demoCard} space-y-2 p-3`}>
        <p className="text-sm font-semibold text-app-ink">Documents</p>
        <p className={`${demoText} ${demoMuted}`}>
          Upload PDFs, images, spreadsheets, or audio and video here. Voice notes go here too.
        </p>
        <Focus>
          <div
            className={`${demoText} flex min-h-16 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-app-line bg-app-canvas px-3 text-center ${demoMuted}`}
          >
            <Upload className="h-4 w-4 text-app-accent" aria-hidden="true" />
            <span className="font-semibold text-app-ink">Click to choose files</span>
            <span>or drag and drop</span>
          </div>
        </Focus>
        <div
          className={`${demoText} flex items-center justify-between rounded-md border border-app-line px-2 py-1.5`}
        >
          <span className="flex items-center gap-1.5 text-app-ink">
            <FileText className="h-3 w-3" aria-hidden="true" /> brief.pdf
          </span>
          <span className={demoMuted}>View · Download</span>
        </div>
      </div>
    </div>
  );
}

const WORKSPACE_TABS = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Agreement", icon: FileSignature },
  { label: "Scope of Work", icon: ListChecks },
  { label: "Documents", icon: FolderOpen },
  { label: "Commercials", icon: Wallet },
  { label: "Payments", icon: CreditCard },
  { label: "Team", icon: Users },
  { label: "Chat", icon: MessageSquare },
];

function DemoTabs({ active = "Documents" }: { active?: string }) {
  return (
    <div className="flex flex-wrap gap-1 border-b border-app-line pb-2">
      {WORKSPACE_TABS.map(({ label, icon: Icon }) => (
        <span
          key={label}
          className={`${demoText} inline-flex items-center gap-1 rounded px-1.5 py-1 ${
            label === active ? "bg-app-accent-soft font-semibold text-app-accent-ink" : demoMuted
          }`}
        >
          <Icon className="h-3 w-3" aria-hidden="true" /> {label}
        </span>
      ))}
    </div>
  );
}

function WorkspaceScreen() {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-base font-bold text-app-ink">Website redesign</p>
          <div className="mt-1 flex items-center gap-1.5">
            <span className={`${demoPill} bg-slate-100 text-slate-700`}>Draft</span>
            <span className={`${demoText} ${demoMuted}`}>NT0000001</span>
          </div>
        </div>
        <span className={`${demoPill} bg-app-canvas`}>You are: Service provider</span>
      </div>
      <Focus>
        <div className="rounded-md bg-app-surface p-1">
          <DemoTabs />
        </div>
      </Focus>
      <div className="grid grid-cols-2 gap-2">
        <div className={`${demoCard} p-2.5`}>
          <p className={`${demoText} font-semibold text-app-ink`}>Scope of Work</p>
          <p className={`${demoText} ${demoMuted} mt-1`}>4 items · 2 approved</p>
        </div>
        <div className={`${demoCard} p-2.5`}>
          <p className={`${demoText} font-semibold text-app-ink`}>Documents</p>
          <p className={`${demoText} ${demoMuted} mt-1`}>3 files</p>
        </div>
      </div>
      <p className={`${demoText} ${demoMuted}`}>
        Each tab is a full page — click the tab name to switch.
      </p>
    </div>
  );
}

function DocumentsScreen() {
  return (
    <div className={`${demoCard} space-y-2 p-3`}>
      <div className="flex items-center justify-between">
        <p className="font-display text-sm font-bold text-app-ink">Documents</p>
        <span className={`${demoText} ${demoMuted}`}>3 files</span>
      </div>
      <p className={`${demoText} ${demoMuted}`}>
        Project files, images, audio and video. Use View to open a file or Download to save it.
      </p>
      <Focus>
        <div
          className={`${demoText} flex min-h-20 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-app-line bg-app-canvas px-3 text-center ${demoMuted}`}
        >
          <Upload className="h-5 w-5 text-app-accent" aria-hidden="true" />
          <span className="font-semibold text-app-ink">Upload files or drag and drop</span>
          <span>PDF, Word, Excel, images, audio, video</span>
        </div>
      </Focus>
      {[
        { name: "brief.pdf", kind: "PDF" },
        { name: "homepage.png", kind: "Image" },
        { name: "client-call.mp3", kind: "Audio" },
      ].map((f) => (
        <div
          key={f.name}
          className={`${demoText} flex items-center justify-between gap-2 rounded-md border border-app-line px-2 py-1.5`}
        >
          <span className="flex min-w-0 items-center gap-1.5 text-app-ink">
            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{f.name}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className={demoPill}>{f.kind}</span>
            <span className="font-semibold text-app-accent-ink">View</span>
            <span className="font-semibold text-app-accent-ink">Download</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function TeamScreen() {
  const people = [
    {
      name: "You (service provider)",
      role: "Owner",
      tone: "bg-app-accent-soft text-app-accent-ink",
    },
    { name: "Cleo Client", role: "Client", tone: "bg-slate-100 text-slate-700" },
    { name: "Dan Developer", role: "Developer", tone: "bg-sky-100 text-sky-900" },
    { name: "Vic Viewer", role: "Viewer", tone: "bg-slate-100 text-slate-700" },
  ];
  return (
    <div className={`${demoCard} space-y-2 p-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-sm font-bold text-app-ink">Team</p>
        <Focus>
          <span className={demoBtnPrimary}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" /> Add member
          </span>
        </Focus>
      </div>
      <div className="space-y-1.5">
        {people.map((p) => (
          <div
            key={p.name}
            className={`${demoText} flex items-center justify-between gap-2 rounded-md border border-app-line px-2 py-1.5`}
          >
            <span className="truncate text-app-ink">{p.name}</span>
            <span className={`${demoPill} ${p.tone}`}>{p.role}</span>
          </div>
        ))}
      </div>
      <p className={`${demoText} ${demoMuted}`}>
        Developers and viewers can see scope, documents and chat, but not Commercials or Payments.
      </p>
    </div>
  );
}

function DraftEditScreen() {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-base font-bold text-app-ink">Website redesign</p>
          <div className="mt-1 flex items-center gap-1.5">
            <span className={`${demoPill} bg-amber-100 text-amber-900`}>Waiting for client</span>
            <span className={`${demoText} ${demoMuted}`}>NT0000001</span>
          </div>
        </div>
        <Focus>
          <span className={demoBtnPrimary}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
          </span>
        </Focus>
      </div>
      <div className="rounded-md bg-app-surface p-1">
        <DemoTabs active="Agreement" />
      </div>
      <div className={`${demoCard} space-y-1.5 p-3`}>
        <p className={`${demoText} font-semibold text-app-ink`}>Edit is available now</p>
        <p className={`${demoText} ${demoMuted}`}>
          Change the details, documents, scope and commercial terms on the edit page. Send it again
          when it is ready.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className={`${demoCard} p-2`}>
          <p className={`${demoText} font-semibold text-app-ink`}>Client rejects an item</p>
          <p className={`${demoText} ${demoMuted} mt-0.5`}>
            It is marked Needs changes. Edit, fix it and resend.
          </p>
        </div>
        <div className={`${demoCard} p-2`}>
          <p className={`${demoText} font-semibold text-app-ink`}>Client approves</p>
          <p className={`${demoText} ${demoMuted} mt-0.5`}>
            The Edit button disappears. Use a change request instead.
          </p>
        </div>
      </div>
    </div>
  );
}

function ApprovedScreen() {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-base font-bold text-app-ink">Website redesign</p>
          <div className="mt-1 flex items-center gap-1.5">
            <span className={`${demoPill} bg-emerald-100 text-emerald-900`}>Approved</span>
            <span className={`${demoText} ${demoMuted}`}>NT0000001</span>
          </div>
        </div>
        <span
          className={`${demoText} rounded-full border border-dashed border-app-line px-2 py-1 ${demoMuted}`}
        >
          No Edit button
        </span>
      </div>
      <div className="rounded-md bg-app-surface p-1">
        <DemoTabs active="Agreement" />
      </div>
      <div className={`${demoCard} overflow-hidden`}>
        <div
          className={`${demoText} flex items-center justify-between gap-2 border-b border-app-line px-3 py-2`}
        >
          <span className="flex items-center gap-1.5 font-semibold text-app-ink">
            <ShieldCheck className="h-3.5 w-3.5 text-app-accent" aria-hidden="true" />
            Change Requests (0 open)
          </span>
          <span className={demoMuted}>Agreement → Change Requests</span>
        </div>
        <div className="p-3">
          <Focus>
            <span className={demoBtnPrimary}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New change request
            </span>
          </Focus>
          <p className={`${demoText} ${demoMuted} mt-2`}>
            Describe the change, send it to the other side, and wait for approval. Nothing is edited
            directly after sign-off.
          </p>
        </div>
      </div>
    </div>
  );
}

function DemoScreen({ screen }: { screen: DemoScreen }) {
  return (
    <div className="min-h-[250px] p-3 sm:p-4">
      {screen === "projects" ? <ProjectsScreen /> : null}
      {screen === "newProject" ? <NewProjectScreen /> : null}
      {screen === "wizardDocs" ? <WizardDocsScreen /> : null}
      {screen === "workspace" ? <WorkspaceScreen /> : null}
      {screen === "documents" ? <DocumentsScreen /> : null}
      {screen === "team" ? <TeamScreen /> : null}
      {screen === "draftEdit" ? <DraftEditScreen /> : null}
      {screen === "approved" ? <ApprovedScreen /> : null}
    </div>
  );
}

/**
 * First-run guided tour. It shows a compact sample workspace and spotlights the control each step is talking about,
 * so a new account can see the whole flow before creating anything. Opens once for a new account and can be replayed
 * from the profile menu.
 */
export function ProductTour() {
  const { user, ready } = useSessionUser();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  // Open once for a newly created account. Existing accounts are not interrupted.
  useEffect(() => {
    if (!ready || !user) return;
    if (readSeen(user.email)) {
      if (readPending(user.email)) markSeen(user.email);
      return;
    }
    if (readPending(user.email)) setOpen(true);
  }, [ready, user]);

  // "Take the tour" in the profile menu (and anywhere else that dispatches this event).
  useEffect(() => {
    if (!user) return;
    const start = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener("notrap:start-tour", start);
    return () => window.removeEventListener("notrap:start-tour", start);
  }, [user]);

  const close = () => {
    if (user) markSeen(user.email);
    setOpen(false);
    setStep(0);
  };

  if (!user) return null;

  const current = STEPS[step]!;
  const last = step === STEPS.length - 1;
  const path =
    current.screen === "projects"
      ? "/projects"
      : current.screen === "newProject"
        ? "/projects/new"
        : current.screen === "wizardDocs"
          ? "/projects/new · Documents"
          : current.screen === "documents"
            ? "/projects/NT0000001/documents"
            : current.screen === "team"
              ? "/projects/NT0000001/team"
              : current.screen === "draftEdit" || current.screen === "approved"
                ? "/projects/NT0000001/agreement"
                : "/projects/NT0000001";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setOpen(true);
        else close();
      }}
    >
      <DialogContent className="max-h-[92vh] max-w-5xl gap-0 overflow-y-auto border-app-line bg-app-surface p-0">
        <div className="grid lg:grid-cols-[1.35fr_1fr]">
          {/* Sample screen */}
          <div
            className="border-b border-app-line bg-app-canvas p-3 sm:p-5 lg:border-b-0 lg:border-r"
            aria-hidden="true"
          >
            <div className={`${demoCard} overflow-hidden shadow-sm`}>
              <div className="flex items-center gap-1.5 border-b border-app-line bg-app-canvas px-3 py-2">
                <span className="h-2 w-2 rounded-full bg-rose-400" />
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span
                  className={`${demoText} ml-2 truncate rounded bg-app-surface px-2 py-0.5 font-mono ${demoMuted}`}
                >
                  notrap.in{path}
                </span>
                <span
                  className={`${demoText} ml-auto rounded-full bg-app-accent-soft px-2 py-0.5 font-semibold text-app-accent-ink`}
                >
                  Sample
                </span>
              </div>
              <DemoScreen screen={current.screen} />
            </div>
            <p className={`${demoText} ${demoMuted} mt-2 text-center`}>
              Sample screens — try the real thing from your Projects page.
            </p>
          </div>

          {/* Instructions */}
          <div className="flex min-w-0 flex-col">
            <div className="border-b border-app-line bg-app-accent-soft/60 px-4 py-3 sm:px-6">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-app-accent-ink">
                  Guided tour
                </span>
                <span className="text-xs font-medium text-app-muted" aria-live="polite">
                  Step {step + 1} of {STEPS.length}
                </span>
              </div>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-app-line"
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={STEPS.length}
                aria-valuenow={step + 1}
                aria-label="Tour progress"
              >
                <div
                  className="h-full rounded-full bg-app-accent transition-[width] duration-300"
                  style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
                />
              </div>
            </div>

            <div className="flex-1 px-4 py-4 sm:px-6 sm:py-5">
              <DialogTitle className="font-display text-xl font-bold text-app-ink sm:text-2xl">
                {current.title}
              </DialogTitle>
              <DialogDescription className="mt-2 text-sm leading-relaxed text-app-ink">
                {current.body}
              </DialogDescription>
              <ul className="mt-4 space-y-2">
                {current.points.map((point) => (
                  <li key={point} className="flex items-start gap-2 text-sm text-app-ink">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-app-accent-soft text-app-accent-ink">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-app-line px-4 py-3 sm:px-6">
              <button type="button" className={appBtnGhost} onClick={close}>
                {last ? "Close" : "Skip tour"}
              </button>
              <div className="flex items-center gap-2">
                {step > 0 ? (
                  <button
                    type="button"
                    className={appBtnGhost}
                    onClick={() => setStep((s) => s - 1)}
                  >
                    Back
                  </button>
                ) : null}
                {last ? (
                  <button type="button" className={appBtnPrimary} onClick={close}>
                    Start using NoTrap
                  </button>
                ) : (
                  <button
                    type="button"
                    className={appBtnPrimary}
                    onClick={() => setStep((s) => s + 1)}
                  >
                    Next
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
