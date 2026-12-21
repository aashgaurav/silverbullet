import { useGetDashboardSummary, useGetProfile, useGetRecentActivity, useGetWeeklyWorkoutStats } from "@workspace/api-client-react";
import { fromMetricWeight, getWeightUnit } from "@workspace/body-composition";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity, Flame, Dumbbell, Trophy } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { Link } from "wouter";

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary();
  const { data: recent, isLoading: loadingRecent } = useGetRecentActivity();
  const { data: weeklyStats, isLoading: loadingWeekly } = useGetWeeklyWorkoutStats();
  const { data: profile } = useGetProfile();
  const weightUnit = getWeightUnit(profile);
  const volumeStats = weeklyStats?.map((week) => ({
    ...week,
    totalVolume: fromMetricWeight(week.totalVolume, weightUnit),
  }));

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
          <CardHeader>
            <CardTitle className="uppercase tracking-tight font-black">Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingRecent ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
              </div>
            ) : recent && recent.length > 0 ? (
              <div className="space-y-4">
                {recent.map((item) => (
                  item.type === "workout" && typeof item.metadata?.workoutId === "number" ? (
                  <Link href={`/workouts/${item.metadata.workoutId}`} key={item.id} className="group flex items-center gap-4 rounded-xl bg-secondary/50 p-4 transition-colors hover:bg-primary/10" data-testid={`link-recent-workout-${item.metadata.workoutId}`}>
                    <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                      <Dumbbell className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{item.description}</p>
                      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mt-0.5">
                        {new Date(item.date).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="text-xs font-bold uppercase tracking-wider text-primary opacity-0 transition-opacity group-hover:opacity-100">View</span>
                  </Link>
                  ) : (
                  <div key={item.id} className="flex items-center gap-4 p-4 rounded-xl bg-secondary/50">
                    <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                      {item.type === "nutrition" ? <Activity className="h-5 w-5" /> : item.type === "workout" ? <Dumbbell className="h-5 w-5" /> : <Flame className="h-5 w-5" />}
                    </div>
                    <div>
                      <p className="font-semibold">{item.description}</p>
                      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mt-0.5">{new Date(item.date).toLocaleDateString()}</p>
                    </div>
                  </div>
                  )
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No recent activity. Get out there!
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
