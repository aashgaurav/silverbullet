import { useState } from "react";
import { useGetBodyProgress, useCreateBodyMetric, useListBodyMetrics, useDeleteBodyMetric } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, Scale, TrendingDown, TrendingUp } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { LineChart, Line, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function Body() {
  const { data: progress, isLoading: loadingProgress } = useGetBodyProgress();
  const { data: metrics, isLoading: loadingMetrics } = useListBodyMetrics({ limit: 10 });
  const createMetric = useCreateBodyMetric();
  const deleteMetric = useDeleteBodyMetric();
  const queryClient = useQueryClient();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newMetric, setNewMetric] = useState({ 
    date: new Date().toISOString().split('T')[0],
    weight: "", 
    bodyFat: "" 
  });

  const handleCreate = () => {
    if (!newMetric.weight) return;
    createMetric.mutate({
      data: {
        date: new Date(newMetric.date).toISOString(),
        weight: parseFloat(newMetric.weight),
        bodyFat: newMetric.bodyFat ? parseFloat(newMetric.bodyFat) : undefined
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/body-metrics"] });
        queryClient.invalidateQueries({ queryKey: ["/api/body-progress"] });
        setIsDialogOpen(false);
        setNewMetric({ date: new Date().toISOString().split('T')[0], weight: "", bodyFat: "" });
      }
    });
  };

  const handleDelete = (id: number) => {
    if (confirm("Delete this entry?")) {
      deleteMetric.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/body-metrics"] });
          queryClient.invalidateQueries({ queryKey: ["/api/body-progress"] });
        }
      });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight uppercase">Body Metrics</h2>
          <p className="text-muted-foreground mt-1">Track your physical transformation.</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="rounded-full px-6 font-bold uppercase tracking-wider">
              <Plus className="mr-2 h-4 w-4" /> Log Measurement
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="uppercase font-black tracking-tight">Log Body Metrics</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Date</label>
                <Input type="date" value={newMetric.date} onChange={e => setNewMetric({...newMetric, date: e.target.value})} />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Weight (kg)</label>
                <Input type="number" step="0.1" value={newMetric.weight} onChange={e => setNewMetric({...newMetric, weight: e.target.value})} placeholder="75.5" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Body Fat % (Optional)</label>
                <Input type="number" step="0.1" value={newMetric.bodyFat} onChange={e => setNewMetric({...newMetric, bodyFat: e.target.value})} placeholder="15.0" />
              </div>
              <Button onClick={handleCreate} className="w-full font-bold uppercase tracking-widest" disabled={createMetric.isPending || !newMetric.weight}>
                {createMetric.isPending ? "Saving..." : "Save Entry"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <Card className="md:col-span-2 border-border/50 shadow-sm">
          <CardHeader>
            <CardTitle className="uppercase font-black tracking-tight">Weight Trend</CardTitle>
          </CardHeader>
          <CardContent className="h-80">
            {loadingProgress ? (
              <div className="h-full w-full bg-secondary/20 animate-pulse rounded-lg"></div>
            ) : progress?.weightHistory && progress.weightHistory.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={progress.weightHistory}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                  <XAxis 
                    dataKey="date" 
                    tickFormatter={(val) => new Date(val).toLocaleDateString(undefined, {month:'short', day:'numeric'})}
                    stroke="#888888" 
                    fontSize={12} 
                    tickLine={false} 
                    axisLine={false} 
                  />
                  <YAxis 
                    domain={['auto', 'auto']} 
                    stroke="#888888" 
                    fontSize={12} 
                    tickLine={false} 
                    axisLine={false} 
                    width={40}
                  />
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: '8px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-card)' }}
                    labelFormatter={(val) => new Date(val).toLocaleDateString()}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="value" 
                    stroke="var(--color-primary)" 
                    strokeWidth={3} 
                    dot={{ r: 4, strokeWidth: 2, fill: "var(--color-card)" }} 
                    activeDot={{ r: 6, strokeWidth: 0, fill: "var(--color-primary)" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground">
                <Scale className="h-10 w-10 mb-4 opacity-20" />
                <p className="font-medium">No weight data available to chart.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/50 shadow-sm">
          <CardHeader>
            <CardTitle className="uppercase font-black tracking-tight">Recent Logs</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingMetrics ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => <div key={i} className="h-14 bg-secondary/20 animate-pulse rounded-lg"></div>)}
              </div>
            ) : metrics && metrics.length > 0 ? (
              <div className="space-y-3">
                {metrics.map((metric, i) => {
                  const prevWeight = i < metrics.length - 1 ? metrics[i+1].weight : null;
                  const diff = prevWeight && metric.weight ? metric.weight - prevWeight : 0;
                  
                  return (
                    <div key={metric.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/30 border border-border/50 hover:bg-secondary/50 transition-colors">
                      <div>
                        <p className="font-bold text-lg">{metric.weight} <span className="text-xs text-muted-foreground font-normal">kg</span></p>
                        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{new Date(metric.date).toLocaleDateString()}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {diff !== 0 && (
                          <div className={`flex items-center text-xs font-bold ${diff > 0 ? 'text-blue-500' : 'text-primary'}`}>
                            {diff > 0 ? <TrendingUp className="h-3 w-3 mr-1" /> : <TrendingDown className="h-3 w-3 mr-1" />}
                            {Math.abs(diff).toFixed(1)}
                          </div>
                        )}
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive/70 hover:text-destructive hover:bg-destructive/10" onClick={() => handleDelete(metric.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="text-center py-10 text-muted-foreground">
                <p>No entries yet.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
