import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Switch, Route, Redirect, Router as WouterRouter, useLocation } from "wouter";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import { Layout } from "@/components/layout";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import Workouts from "@/pages/workouts";
import WorkoutDetail from "@/pages/workout-detail";
import NewWorkout from "@/pages/new-workout";
import Nutrition from "@/pages/nutrition";
import Programs from "@/pages/programs";
import Body from "@/pages/body";
import Exercises from "@/pages/exercises";
import Profile from "@/pages/profile";
import DataPortability from "@/pages/data-portability";
import AdminUsers from "@/pages/admin-users";
import { PendingAccess, PublicHome } from "@/pages/access-pages";
import BodyHeatmapPreview from "@/pages/body-heatmap-preview";
import GymProfiles from "@/pages/gym-profiles";
import { getGetCurrentAccountQueryKey, useGetCurrentAccount } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";

const queryClient = new QueryClient();

// Canonical host-aware key and unconditional proxy URL from Clerk's web setup.
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#386f56",
    colorForeground: "#26342e",
    colorMutedForeground: "#68736d",
    colorDanger: "#ae4c43",
    colorBackground: "#fbf9f4",
    colorInput: "#fffdf8",
    colorInputForeground: "#26342e",
    colorNeutral: "#26342e",
    fontFamily: "'DM Sans', sans-serif",
    borderRadius: "1rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#fbf9f4] rounded-[28px] w-[440px] max-w-full overflow-hidden border border-[#e5dfd4]",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "font-bold tracking-tight text-[#26342e]",
    headerSubtitle: "text-[#68736d]",
    socialButtonsBlockButtonText: "font-semibold text-[#26342e]",
    formFieldLabel: "font-semibold text-[#39473f]",
    footerActionLink: "font-bold text-[#386f56]",
    footerActionText: "text-[#68736d]",
    dividerText: "text-[#68736d]",
    identityPreviewEditButton: "font-semibold text-[#386f56]",
    formFieldSuccessText: "font-medium text-[#386f56]",
    alertText: "font-medium text-[#773c37]",
    logoBox: "mb-3",
    logoImage: "max-h-10",
    socialButtonsBlockButton: "rounded-xl border-[#e5dfd4] bg-[#fffdf8] hover:bg-[#f2eee5]",
    formButtonPrimary: "rounded-xl bg-[#386f56] font-bold hover:bg-[#2c5d46]",
    formFieldInput: "rounded-xl border-[#ddd6ca] bg-[#fffdf8] text-[#26342e]",
    footerAction: "text-sm",
    dividerLine: "bg-[#e5dfd4]",
    alert: "rounded-xl",
    otpCodeFieldInput: "rounded-xl border-[#ddd6ca] bg-[#fffdf8]",
    formFieldRow: "gap-1.5",
    main: "gap-5",
  },
};

function SignInPage() {
  return <main className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-10"><div className="w-full max-w-[440px]"><div className="mb-5 text-center font-serif text-sm font-bold uppercase tracking-[.18em] text-primary">SilverBullet · Personal training record</div><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} oauthFlow="redirect"/></div></main>;
}

function SignUpPage() {
  return <main className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-10"><div className="w-full max-w-[440px]"><div className="mb-5 text-center font-serif text-sm font-bold uppercase tracking-[.18em] text-primary">SilverBullet · Start your record</div><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} oauthFlow="redirect"/></div></main>;
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const client = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) client.clear();
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, client]);
  return null;
}

function AccountLoading() {
  return <main className="grid min-h-[100dvh] place-items-center p-6"><div className="w-full max-w-3xl space-y-4"><div className="h-10 w-48 animate-pulse rounded-xl bg-muted"/><div className="h-64 animate-pulse rounded-3xl bg-muted"/><div className="h-36 animate-pulse rounded-3xl bg-muted"/></div></main>;
}

function AccountError({ retry }: { retry: () => void }) {
  return <main className="grid min-h-[100dvh] place-items-center px-5"><section className="max-w-md rounded-3xl border bg-card p-8 text-center"><h1 className="font-serif text-2xl font-bold">Account status unavailable</h1><p className="mt-2 text-sm text-muted-foreground">We couldn’t confirm SilverBullet access. Your records remain private; retry the access check.</p><Button className="mt-5 rounded-full" onClick={retry}>Retry access check</Button></section></main>;
}

function ProtectedContent({ children, administrator = false }: { children: React.ReactNode; administrator?: boolean }) {
  const auth = useAuth();
  const client = useQueryClient();
  const account = useGetCurrentAccount({
    query: {
      enabled: auth.isLoaded && !!auth.isSignedIn,
      queryKey: getGetCurrentAccountQueryKey(),
      refetchInterval: 30_000,
    },
  });
  useEffect(() => {
    if (account.data?.allowed !== false) return;
    client.removeQueries({
      predicate: (query) => query.queryKey[0] !== getGetCurrentAccountQueryKey()[0],
    });
  }, [account.data?.allowed, client]);
  if (!auth.isLoaded) return <AccountLoading/>;
  if (!auth.isSignedIn) return <Redirect to="/"/>;
  if (account.isLoading || !account.data && !account.isError) return <AccountLoading/>;
  if (account.isError) return <AccountError retry={() => account.refetch()}/>;
  if (!account.data?.allowed) return <PendingAccess/>;
  if (administrator && account.data.role !== "admin") return <Redirect to="/"/>;
  return <Layout>{children}</Layout>;
}

function ProtectedRoute({ children, administrator = false }: { children: React.ReactNode; administrator?: boolean }) {
  return <ProtectedContent administrator={administrator}>{children}</ProtectedContent>;
}

function HomeRoute() {
  const auth = useAuth();
  if (!auth.isLoaded) return <AccountLoading/>;
  if (!auth.isSignedIn) return <PublicHome/>;
  return <ProtectedRoute><Dashboard/></ProtectedRoute>;
}

function AppRoutes() {
  return (
    <Switch>
      {import.meta.env.DEV && <Route path="/heatmap-preview" component={BodyHeatmapPreview}/>}
      <Route path="/" component={HomeRoute}/>
      <Route path="/sign-in/*?" component={SignInPage}/>
      <Route path="/sign-up/*?" component={SignUpPage}/>
      <Route path="/workouts"><ProtectedRoute><Workouts/></ProtectedRoute></Route>
      <Route path="/workouts/new"><ProtectedRoute><NewWorkout/></ProtectedRoute></Route>
       <Route path="/workouts/:id"><ProtectedRoute><WorkoutDetail/></ProtectedRoute></Route>
      <Route path="/nutrition"><ProtectedRoute><Nutrition/></ProtectedRoute></Route>
      <Route path="/programs"><ProtectedRoute><Programs/></ProtectedRoute></Route>
      <Route path="/body"><ProtectedRoute><Body/></ProtectedRoute></Route>
      <Route path="/exercises"><ProtectedRoute><Exercises/></ProtectedRoute></Route>
      <Route path="/data"><ProtectedRoute><DataPortability/></ProtectedRoute></Route>
      <Route path="/profile"><ProtectedRoute><Profile/></ProtectedRoute></Route>
      <Route path="/gym-profiles"><ProtectedRoute><GymProfiles/></ProtectedRoute></Route>
      <Route path="/admin/users"><ProtectedRoute administrator><AdminUsers/></ProtectedRoute></Route>
      <Route component={NotFound}/>
    </Switch>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: "Welcome back", subtitle: "Pick up where your training left off." } },
        signUp: { start: { title: "Create your account", subtitle: "Start a private record of your progress." } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator/>
        <AppRoutes/>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <ThemeProvider defaultTheme="light" storageKey="fittrack-theme">
      <TooltipProvider>
        <WouterRouter base={basePath}>
          <ClerkProviderWithRoutes/>
        </WouterRouter>
        <Toaster/>
      </TooltipProvider>
    </ThemeProvider>
  );
}

export default App;
