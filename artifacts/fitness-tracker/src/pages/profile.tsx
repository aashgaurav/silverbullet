import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { useGetProfile, useUpdateProfile } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { User, Target, SunMoon } from "lucide-react";

export default function Profile() { 
  const { theme, setTheme } = useTheme();
  const { data: profile, isLoading } = useGetProfile();
  const updateProfile = useUpdateProfile();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState({
    name: "",
    age: "",
    weightGoal: "",
    dailyCalorieGoal: "",
    proteinGoal: "",
    carbsGoal: "",
    fatGoal: "",
    defaultSets: "3",
    defaultReps: "10",
    defaultRestSeconds: "90",
  });

  useEffect(() => {
    if (profile) {
      setFormData({
        name: profile.name || "",
        age: profile.age?.toString() || "",
        weightGoal: profile.weightGoal?.toString() || "",
        dailyCalorieGoal: profile.dailyCalorieGoal?.toString() || "",
        proteinGoal: profile.proteinGoal?.toString() || "",
        carbsGoal: profile.carbsGoal?.toString() || "",
        fatGoal: profile.fatGoal?.toString() || "",
        defaultSets: profile.defaultSets?.toString() || "3",
        defaultReps: profile.defaultReps?.toString() || "10",
        defaultRestSeconds: profile.defaultRestSeconds?.toString() || "90",
      });
    }
  }, [profile]);

  const handleSave = () => {
    updateProfile.mutate({
      data: {
        name: formData.name,
        age: parseInt(formData.age) || undefined,
        weightGoal: parseFloat(formData.weightGoal) || undefined,
        dailyCalorieGoal: parseInt(formData.dailyCalorieGoal) || undefined,
        proteinGoal: parseInt(formData.proteinGoal) || undefined,
        carbsGoal: parseInt(formData.carbsGoal) || undefined,
        fatGoal: parseInt(formData.fatGoal) || undefined,
        defaultSets: Math.max(1, Math.min(20, parseInt(formData.defaultSets) || 3)),
        defaultReps: Math.max(1, Math.min(100, parseInt(formData.defaultReps) || 10)),
        defaultRestSeconds: Math.max(15, Math.min(900, parseInt(formData.defaultRestSeconds) || 90)),
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/profile"] });
      }
    });
  };

  if (isLoading) {
    return <div className="p-8 animate-pulse space-y-8 max-w-3xl mx-auto">
      <div className="h-12 w-64 bg-card rounded-lg mb-8"></div>
      <div className="h-64 bg-card rounded-xl"></div>
      <div className="h-64 bg-card rounded-xl"></div>
    </div>;
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-3xl mx-auto">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-black uppercase tracking-tight">Profile</h1>
          <p className="text-muted-foreground mt-1">Manage your identity and goals.</p>
        </div>
        <Button onClick={handleSave} disabled={updateProfile.isPending} className="font-bold uppercase tracking-wider rounded-full px-8 shadow-lg shadow-primary/20">
          {updateProfile.isPending ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      <div className="grid gap-8">
        <Card className="border-border/50 shadow-sm">
          <CardHeader className="border-b border-border/50 bg-secondary/20">
            <CardTitle className="flex items-center gap-2 uppercase tracking-tight font-black">
              <User className="h-5 w-5 text-primary" /> Personal Info
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Name</label>
                <Input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="bg-secondary/50 border-0" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Age</label>
                <Input type="number" value={formData.age} onChange={e => setFormData({...formData, age: e.target.value})} className="bg-secondary/50 border-0" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50 shadow-sm">
          <CardHeader className="border-b border-border/50 bg-secondary/20">
            <CardTitle className="flex items-center gap-2 uppercase tracking-tight font-black">
              <Target className="h-5 w-5 text-primary" /> Workout Defaults
            </CardTitle>
            <CardDescription>
              New exercises start with these values. Adjust the rest timer in 15-second steps during a workout.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Default Sets</label>
                <Input type="number" min="1" max="20" value={formData.defaultSets} onChange={e => setFormData({...formData, defaultSets: e.target.value})} className="bg-secondary/50 border-0" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Default Reps</label>
                <Input type="number" min="1" max="100" value={formData.defaultReps} onChange={e => setFormData({...formData, defaultReps: e.target.value})} className="bg-secondary/50 border-0" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Rest Timer (seconds)</label>
                <Input type="number" min="15" max="900" step="15" value={formData.defaultRestSeconds} onChange={e => setFormData({...formData, defaultRestSeconds: e.target.value})} className="bg-secondary/50 border-0" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50 shadow-sm">
          <CardHeader className="border-b border-border/50 bg-secondary/20">
            <CardTitle className="flex items-center gap-2 uppercase tracking-tight font-black">
              <Target className="h-5 w-5 text-primary" /> Nutrition & Body Goals
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Target Weight (kg)</label>
                <Input type="number" value={formData.weightGoal} onChange={e => setFormData({...formData, weightGoal: e.target.value})} className="bg-secondary/50 border-0" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Daily Calories (kcal)</label>
                <Input type="number" value={formData.dailyCalorieGoal} onChange={e => setFormData({...formData, dailyCalorieGoal: e.target.value})} className="bg-secondary/50 border-0 border-primary/50 focus-visible:ring-primary" />
              </div>
            </div>

            <div className="pt-4 border-t border-border/50">
              <h3 className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-4">Macro Split (grams)</h3>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-blue-500">Protein</label>
                  <Input type="number" value={formData.proteinGoal} onChange={e => setFormData({...formData, proteinGoal: e.target.value})} className="bg-secondary/50 border-0" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-green-500">Carbs</label>
                  <Input type="number" value={formData.carbsGoal} onChange={e => setFormData({...formData, carbsGoal: e.target.value})} className="bg-secondary/50 border-0" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-yellow-500">Fat</label>
                  <Input type="number" value={formData.fatGoal} onChange={e => setFormData({...formData, fatGoal: e.target.value})} className="bg-secondary/50 border-0" />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50 shadow-sm">
          <CardHeader className="border-b border-border/50 bg-secondary/20">
            <CardTitle className="flex items-center gap-2 uppercase tracking-tight font-black">
              <SunMoon className="h-5 w-5 text-primary" /> Appearance
            </CardTitle>
            <CardDescription>Customize how the app looks.</CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <div className="flex gap-4">
              <Button 
                variant={theme === 'light' ? 'default' : 'secondary'} 
                onClick={() => setTheme('light')}
                className={`flex-1 font-bold uppercase tracking-wider ${theme === 'light' ? 'shadow-md shadow-primary/20' : ''}`}
              >
                Light
              </Button>
              <Button 
                variant={theme === 'dark' ? 'default' : 'secondary'} 
                onClick={() => setTheme('dark')}
                className={`flex-1 font-bold uppercase tracking-wider ${theme === 'dark' ? 'shadow-md shadow-primary/20' : ''}`}
              >
                Dark
              </Button>
              <Button 
                variant={theme === 'system' ? 'default' : 'secondary'} 
                onClick={() => setTheme('system')}
                className={`flex-1 font-bold uppercase tracking-wider ${theme === 'system' ? 'shadow-md shadow-primary/20' : ''}`}
              >
                System
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  ); 
}
