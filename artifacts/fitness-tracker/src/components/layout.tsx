import { Link, useLocation } from "wouter";
import {
  Activity,
  Dumbbell,
  Apple,
  CalendarDays,
  User,
  List,
  Scale,
  ShieldCheck,
  LogOut,
  ArrowLeftRight,
  UserRound
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useClerk } from "@clerk/react";
import { useGetCurrentAccount, getGetCurrentAccountQueryKey, useGetProfile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const navItems = [
  { name: "Dashboard", href: "/", icon: Activity },
  { name: "Workouts", href: "/workouts", icon: Dumbbell },
  { name: "Nutrition", href: "/nutrition", icon: Apple },
  { name: "Programs", href: "/programs", icon: CalendarDays },
  { name: "Body", href: "/body", icon: Scale },
  { name: "Exercises", href: "/exercises", icon: List },
  { name: "Data", href: "/data", icon: ArrowLeftRight },
  { name: "Profile", href: "/profile", icon: User },
  { name: "Gym profiles", href: "/gym-profiles", icon: Dumbbell },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { signOut } = useClerk();
  const account = useGetCurrentAccount({ query: { queryKey: getGetCurrentAccountQueryKey() } });
  const profile = useGetProfile();
  const items = account.data?.role === "admin"
    ? [...navItems, { name: "Accounts", href: "/admin/users", icon: ShieldCheck }]
    : navItems;

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col md:flex-row w-full">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 border-r border-sidebar-border bg-sidebar h-screen sticky top-0">
        <div className="p-6">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Activity className="h-5 w-5"/></span>
            <span><span className="block font-serif text-xl font-bold tracking-tight">SilverBullet</span><span className="text-[10px] font-bold uppercase tracking-[.18em] text-muted-foreground">Personal record</span></span>
          </Link>
        </div>
        <nav className="flex-1 px-4 space-y-2">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all duration-200",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                    : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )}
              >
                <Icon className="w-5 h-5" />
                {item.name}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-4">
          <p className="truncate px-3 text-xs text-muted-foreground" data-testid="text-account-email">{account.data?.email ?? "Your private account"}</p>
          <Button variant="ghost" className="mt-2 w-full justify-start text-muted-foreground" onClick={() => signOut({ redirectUrl: import.meta.env.BASE_URL })} data-testid="button-sign-out"><LogOut className="mr-3 h-4 w-4"/>Sign out</Button>
        </div>
      </aside>
      {/* Main Content */}
      <main className="flex-1 w-full pb-20 md:pb-0 min-h-[100dvh]">
        <div className="max-w-5xl mx-auto p-4 md:p-8 w-full">
          <div className="mb-7 flex items-center justify-between border-b border-border/70 pb-4 md:hidden">
            <Link href="/" className="flex items-center gap-2 font-serif text-lg font-bold"><span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground"><Activity size={17}/></span>SilverBullet</Link>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Open account menu"
                  className="h-10 w-10 overflow-hidden rounded-full border border-border bg-secondary"
                  data-testid="button-account-menu-mobile"
                >
                  {profile.data?.profileImageUrl
                    ? <img src={profile.data.profileImageUrl} alt="" className="h-full w-full object-cover" data-testid="img-account-avatar-mobile"/>
                    : <UserRound size={19} aria-hidden="true"/>}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild data-testid="link-mobile-profile">
                  <Link href="/profile"><UserRound className="mr-2 h-4 w-4"/>Profile</Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => signOut({ redirectUrl: import.meta.env.BASE_URL })}
                  data-testid="button-sign-out-mobile"
                >
                  <LogOut className="mr-2 h-4 w-4"/>Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {children}
        </div>
      </main>
      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 border-t border-border bg-card/90 backdrop-blur-xl z-50 px-2 pb-safe">
        <div className="flex items-center justify-around h-16">
          {items.slice(0, account.data?.role === "admin" ? 6 : 5).map((item) => {
            const Icon = item.icon;
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center min-w-0 flex-1 h-full gap-1",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="truncate text-[10px] font-medium">{item.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
