import { useState } from "react";
import { getListWorkoutsQueryKey, useGetDashboardSummary, useGetProfile, useGetWeeklyWorkoutStats, useListWorkouts } from "@workspace/api-client-react";
import { fromMetricWeight, getWeightUnit } from "@workspace/body-composition";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity, ChevronLeft, ChevronRight, Dumbbell, Flame, Trophy } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary();
  const { data: weeklyStats, isLoading: loadingWeekly } = useGetWeeklyWorkoutStats();
  const { data: profile } = useGetProfile();
  const weightUnit = getWeightUnit(profile);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyPage, setHistoryPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const previewQuery = useListWorkouts({ limit: 6, offset: 0 });
  const historyParams = { limit: pageSize + 1, offset: historyPage * pageSize };
  const historyQuery = useListWorkouts(historyParams, {
    query: {
      enabled: historyOpen,
      queryKey: getListWorkoutsQueryKey(historyParams),
    },
  });
  const volumeStats = weeklyStats?.map((week) => ({
    ...week,
    totalVolume: fromMetricWeight(week.totalVolume, weightUnit),
  }));
  const previewWorkouts = previewQuery.data?.slice(0, 5) ?? [];
  const historyWorkouts = historyQuery.data?.slice(0, pageSize) ?? [];
  const hasOlderWorkouts = (historyQuery.data?.length ?? 0) > pageSize;

  const openHistory = () => {
    setHistoryPage(0);
    setHistoryOpen(true);
  };

  const renderWorkout = (workout: NonNullable<typeof previewQuery.data>[number], history = false) => (
    <Link
      href={`/workouts/${workout.id}`}
      key={workout.id}
      className="group flex items-center gap-4 rounded-xl bg-secondary/50 p-4 transition-colors hover:bg-primary/10"
      data-testid={`link-${history ? "history" : "recent"}-workout-${workout.id}`}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary">
        <Dumbbell className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{workout.routineName || "Workout session"}</p>
        <p className="mt-0.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {new Date(workout.date).toLocaleDateString()}
          {workout.durationMinutes != null ? ` · ${workout.durationMinutes} min` : ""}
        </p>
      </div>
      <span className="text-xs font-bold uppercase tracking-wider text-primary opacity-0 transition-opacity group-hover:opacity-100">View</span>
    </Link>
  );

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h2 className="text-3xl font-black tracking-tight uppercase">Dashboard</h2>
        <p className="text-muted-foreground mt-1">Welcome back. Here's your progress.</p>
      </div>

      {loadingSummary ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32 w-full rounded-xl" />)}
        </div>
      ) : summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="border-border/50 shadow-sm bg-card hover:border-primary/50 transition-colors">
            <CardContent className="p-6">
              <div className="flex items-center justify-between space-x-2">
                <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Streak</p>
                <Flame className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-4xl font-black">{summary.streakDays}</span>
                <span className="text-sm text-muted-foreground font-medium">Days</span>
              </div>
            </CardContent>
          </Card>
          
          <Card className="border-border/50 shadow-sm bg-card hover:border-primary/50 transition-colors">
            <CardContent className="p-6">
              <div className="flex items-center justify-between space-x-2">
                <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Workouts</p>
                <Dumbbell className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-4xl font-black">{summary.workoutsThisWeek}</span>
                <span className="text-sm text-muted-foreground font-medium">This Week</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/50 shadow-sm bg-card hover:border-primary/50 transition-colors">
            <CardContent className="p-6">
              <div className="flex items-center justify-between space-x-2">
                <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Calories</p>
                <Activity className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-4 flex flex-col">
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-black">{summary.caloriesConsumedToday}</span>
                  <span className="text-sm text-muted-foreground font-medium">/ {summary.dailyCalorieGoal}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/50 shadow-sm bg-card hover:border-primary/50 transition-colors">
            <CardContent className="p-6">
              <div className="flex items-center justify-between space-x-2">
                <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Total</p>
                <Trophy className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-4xl font-black">{summary.totalWorkouts}</span>
                <span className="text-sm text-muted-foreground font-medium">Sessions</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-8">
        <Card className="border-border/50 shadow-sm">
          <CardHeader>
            <CardTitle className="uppercase tracking-tight font-black">Weekly Volume · {weightUnit}</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {loadingWeekly ? (
              <Skeleton className="h-full w-full" />
            ) : volumeStats && volumeStats.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeStats}>
                  <XAxis dataKey="week" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip 
                    cursor={{fill: 'var(--color-secondary)'}}
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Bar dataKey="totalVolume" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-muted-foreground">
                No data available
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/50 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="uppercase tracking-tight font-black">Recent Workouts</CardTitle>
            {(previewQuery.data?.length ?? 0) > 5 && (
              <Button variant="ghost" size="sm" onClick={openHistory} data-testid="button-view-more-workouts">
                View more
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {previewQuery.isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-16 w-full" />)}
              </div>
            ) : previewQuery.isError ? (
              <div className="py-8 text-center text-muted-foreground">
                <p>Workouts could not load.</p>
                <Button variant="link" onClick={() => previewQuery.refetch()} data-testid="button-retry-recent-workouts">Try again</Button>
              </div>
            ) : previewWorkouts.length > 0 ? (
              <div className="space-y-4">
                {previewWorkouts.map((workout) => renderWorkout(workout))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No workouts logged yet. Your completed sessions will appear here.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="flex max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden p-4 sm:p-6">
          <DialogHeader className="pr-8 text-left">
            <DialogTitle className="font-black uppercase tracking-tight">Workout history</DialogTitle>
            <DialogDescription>Browse your completed workout sessions, newest first.</DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">Entries per page</span>
              <Select value={String(pageSize)} onValueChange={(value) => { setPageSize(Number(value)); setHistoryPage(0); }}>
                <SelectTrigger className="w-24" aria-label="Workouts per page" data-testid="select-workout-page-size"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[10, 25, 50].map((size) => <SelectItem key={size} value={String(size)}>{size}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
              {historyQuery.isLoading ? (
                <div className="space-y-3">{Array.from({ length: Math.min(pageSize, 5) }, (_, index) => <Skeleton key={index} className="h-16 w-full" />)}</div>
              ) : historyQuery.isError ? (
                <div className="py-8 text-center text-muted-foreground">
                  <p>Workout history could not load.</p>
                  <Button variant="link" onClick={() => historyQuery.refetch()} data-testid="button-retry-workout-history">Try again</Button>
                </div>
              ) : historyWorkouts.length ? historyWorkouts.map((workout) => renderWorkout(workout, true)) : (
                <p className="py-8 text-center text-muted-foreground">No workouts to show on this page.</p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <span className="text-sm text-muted-foreground">Page {historyPage + 1}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={historyPage === 0 || historyQuery.isLoading} onClick={() => setHistoryPage((page) => Math.max(0, page - 1))} data-testid="button-newer-workouts">
                  <ChevronLeft className="h-4 w-4" /> Newer
                </Button>
                <Button variant="outline" size="sm" disabled={!hasOlderWorkouts || historyQuery.isLoading} onClick={() => setHistoryPage((page) => page + 1)} data-testid="button-older-workouts">
                  Older <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
