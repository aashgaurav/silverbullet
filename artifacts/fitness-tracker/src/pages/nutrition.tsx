import { useState } from "react";
import {
  useGetDailyNutritionSummary,
  useListFoods,
  useSearchFoodCatalog,
  useImportCatalogFood,
  useCreateNutritionLog,
  useDeleteNutritionLog,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, Search } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { NutritionLogInputMeal, NutritionLogMeal } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function Nutrition() {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [search, setSearch] = useState("");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogActionError, setCatalogActionError] = useState("");
  const [selectedMeal, setSelectedMeal] = useState<NutritionLogInputMeal>("breakfast");
  const [servings, setServings] = useState("1");
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const { data: summary, isLoading } = useGetDailyNutritionSummary({ date });
  const {
    data: foods,
    isLoading: foodsLoading,
    isError: foodsError,
  } = useListFoods({ search: search.trim().length > 2 ? search.trim() : undefined });
  const {
    data: catalog,
    isLoading: catalogLoading,
    isError: catalogError,
  } = useSearchFoodCatalog(
    { query: catalogSearch || "bread" },
    { query: { enabled: catalogSearch.length >= 2 } },
  );
  
  const createLog = useCreateNutritionLog();
  const importCatalogFood = useImportCatalogFood();
  const deleteLog = useDeleteNutritionLog();
  const queryClient = useQueryClient();

  const resetAddFoodDialog = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/nutrition/foods"] });
    queryClient.invalidateQueries({ queryKey: ["/api/nutrition/daily-summary"] });
    setIsDialogOpen(false);
    setSearch("");
    setCatalogSearch("");
    setServings("1");
    setCatalogActionError("");
  };

  const addFoodToLog = (foodId: number) => {
    createLog.mutate({
      data: {
        date,
        foodId,
        meal: selectedMeal,
        servings: parseFloat(servings) || 1,
      },
    }, {
      onSuccess: resetAddFoodDialog,
      onError: () => setCatalogActionError("The food could not be added. Please try again."),
    });
  };

  const handleAddLog = (foodId: number) => {
    setCatalogActionError("");
    addFoodToLog(foodId);
  };

  const handleAddCatalogFood = (fdcId: number) => {
    setCatalogActionError("");
    importCatalogFood.mutate({ data: { fdcId } }, {
      onSuccess: (food) => addFoodToLog(food.id),
      onError: () => setCatalogActionError(
        "The USDA food could not be loaded right now. Please try again.",
      ),
    });
  };

  const handleDelete = (id: number) => {
    deleteLog.mutate({ id }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/nutrition/daily-summary"] })
    });
  };

  const getPercentage = (current: number, goal: number) => Math.min(Math.round((current / goal) * 100), 100);
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const round0 = (n: number) => Math.round(n);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight uppercase">Nutrition</h2>
          <p className="text-muted-foreground mt-1">Fuel your performance.</p>
        </div>
        <div className="flex items-center gap-4">
          <Input 
            type="date" 
            value={date} 
            onChange={(e) => setDate(e.target.value)} 
            className="w-auto bg-card border-border/50"
          />
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="rounded-full px-6 font-bold uppercase tracking-wider">
                <Plus className="mr-2 h-4 w-4" /> Add Food
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="uppercase font-black tracking-tight">Log Food</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="flex gap-2">
                  {(["breakfast", "lunch", "dinner", "snack"] as const).map(meal => (
                    <Button 
                      key={meal} 
                      variant={selectedMeal === meal ? "default" : "outline"}
                      className="flex-1 capitalize text-xs font-bold"
                      onClick={() => setSelectedMeal(meal)}
                    >
                      {meal}
                    </Button>
                  ))}
                </div>
                <form
                  className="flex items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const query = search.trim();
                    if (query.length >= 2) {
                      setCatalogActionError("");
                      setCatalogSearch(query);
                    }
                  }}
                >
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search common foods..."
                      aria-label="Search foods"
                      className="pl-9"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setCatalogActionError("");
                      }}
                    />
                  </div>
                  <div className="w-28 space-y-1">
                    <label htmlFor="food-serving-count" className="block text-xs font-semibold text-muted-foreground">Number of servings</label>
                    <Input
                      id="food-serving-count"
                      type="number"
                      value={servings}
                      onChange={(e) => setServings(e.target.value)}
                      className="w-full"
                    />
                  </div>
                  <Button type="submit" variant="outline" size="sm" disabled={search.trim().length < 2}>
                    Search
                  </Button>
                </form>
                {catalogActionError && (
                  <div role="alert" className="text-sm text-destructive">
                    {catalogActionError}
                  </div>
                )}
                <div className="h-64 overflow-y-auto space-y-2 pr-2">
                  {foodsError ? (
                    <div role="alert" className="py-8 text-center text-sm text-destructive">
                      Food search could not load. Please try again.
                    </div>
                  ) : foodsLoading ? (
                    <div role="status" className="py-8 text-center text-sm text-muted-foreground">
                      Loading foods…
                    </div>
                  ) : null}
                  {foods?.map(food => (
                    <div key={food.id} className="flex items-center justify-between p-3 rounded-lg border border-border/50 bg-secondary/30 hover:bg-secondary/50 transition-colors">
                      <div>
                        <p className="font-bold">{food.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {food.servingSize} {food.servingUnit} • {food.calories} kcal
                          {food.dataSource ? ` • ${food.dataSource}` : ""}
                        </p>
                      </div>
                      <Button size="sm" onClick={() => handleAddLog(food.id)} disabled={createLog.isPending}>
                        Add
                      </Button>
                    </div>
                  ))}
                  {!foodsError && !foodsLoading && foods?.length === 0 && (
                    <div role="status" className="text-center py-8 text-muted-foreground">
                      {search.trim().length > 2
                        ? `No foods match “${search.trim()}”.`
                        : "No foods are available yet."}
                    </div>
                  )}
                  {catalogSearch.length >= 2 && catalogSearch === search.trim() && (
                    <>
                      <div className="border-t border-border/50 pt-3 mt-3">
                        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                          USDA FoodData Central
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Public-domain CC0 data. {catalog?.citation ?? "Source: USDA Agricultural Research Service, FoodData Central."}
                          {" "}
                          <a
                            className="underline underline-offset-2"
                            href={catalog?.licenseUrl ?? "https://creativecommons.org/publicdomain/zero/1.0/"}
                            target="_blank"
                            rel="noreferrer"
                          >
                            License
                          </a>
                        </p>
                      </div>
                      {catalogError ? (
                        <div role="alert" className="py-4 text-center text-sm text-destructive">
                          The USDA food catalog is temporarily unavailable. Your saved foods are still available; try the catalog again later.
                        </div>
                      ) : catalogLoading ? (
                        <div role="status" className="py-4 text-center text-sm text-muted-foreground">
                          Searching common foods…
                        </div>
                      ) : catalog?.foods.length ? (
                        catalog.foods
                          .filter((item) => !foods?.some((food) => food.name === item.name))
                          .map((food) => (
                            <div key={food.fdcId} className="flex items-center justify-between p-3 rounded-lg border border-border/50 bg-secondary/30 hover:bg-secondary/50 transition-colors">
                              <div className="min-w-0 pr-3">
                                <p className="font-bold">{food.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {food.servingSize} {food.servingUnit} • {food.calories} kcal
                                  {" · "}
                                  {food.protein}g protein, {food.carbs}g carbs, {food.fat}g fat
                                </p>
                              </div>
                              <Button
                                size="sm"
                                onClick={() => handleAddCatalogFood(food.fdcId)}
                                disabled={importCatalogFood.isPending || createLog.isPending}
                              >
                                Add
                              </Button>
                            </div>
                          ))
                      ) : (
                        <div role="status" className="py-4 text-center text-sm text-muted-foreground">
                          No USDA foods match “{catalogSearch}”.
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {isLoading ? (
        <div className="animate-pulse space-y-4">
          <div className="h-40 bg-card rounded-xl"></div>
          <div className="h-64 bg-card rounded-xl"></div>
        </div>
      ) : summary ? (
        <>
          <Card className="border-border/50 shadow-sm overflow-hidden">
            <CardContent className="p-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Calories</h3>
                  <div className="text-4xl font-black text-primary">{round0(summary.calories)}</div>
                  <div className="text-xs font-medium text-muted-foreground">/ {summary.calorieGoal} kcal</div>
                  <div className="w-full bg-secondary rounded-full h-1.5 mt-2">
                    <div className="bg-primary h-1.5 rounded-full" style={{ width: `${getPercentage(summary.calories, summary.calorieGoal)}%` }}></div>
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Protein</h3>
                  <div className="text-3xl font-black">{round1(summary.protein)}g</div>
                  <div className="text-xs font-medium text-muted-foreground">/ {summary.proteinGoal}g</div>
                  <div className="w-full bg-secondary rounded-full h-1.5 mt-2">
                    <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${getPercentage(summary.protein, summary.proteinGoal)}%` }}></div>
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Carbs</h3>
                  <div className="text-3xl font-black">{round1(summary.carbs)}g</div>
                  <div className="text-xs font-medium text-muted-foreground">/ {summary.carbsGoal}g</div>
                  <div className="w-full bg-secondary rounded-full h-1.5 mt-2">
                    <div className="bg-green-500 h-1.5 rounded-full" style={{ width: `${getPercentage(summary.carbs, summary.carbsGoal)}%` }}></div>
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Fat</h3>
                  <div className="text-3xl font-black">{round1(summary.fat)}g</div>
                  <div className="text-xs font-medium text-muted-foreground">/ {summary.fatGoal}g</div>
                  <div className="w-full bg-secondary rounded-full h-1.5 mt-2">
                    <div className="bg-yellow-500 h-1.5 rounded-full" style={{ width: `${getPercentage(summary.fat, summary.fatGoal)}%` }}></div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-6">
            {(["breakfast", "lunch", "dinner", "snack"] as NutritionLogMeal[]).map((meal) => {
              const mealLogs = summary.logs.filter(log => log.meal === meal);
              if (mealLogs.length === 0) return null;
              
              const mealCalories = mealLogs.reduce((sum, log) => sum + log.calories, 0);

              return (
                <Card key={meal} className="border-border/50 shadow-sm">
                  <CardHeader className="py-4 border-b border-border/50 bg-secondary/20">
                    <div className="flex items-center justify-between">
                      <CardTitle className="capitalize text-lg font-black tracking-tight">{meal}</CardTitle>
                      <span className="font-bold text-primary">{round0(mealCalories)} kcal</span>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="divide-y divide-border/50">
                      {mealLogs.map(log => (
                        <div key={log.id} className="flex items-center justify-between p-4 bg-card">
                          <div>
                            <p className="font-bold">{log.foodName}</p>
                            <div className="flex items-center gap-3 mt-1 text-xs font-medium text-muted-foreground">
                              <span>{log.servings} serving{log.servings !== 1 ? 's' : ''}</span>
                              <span>•</span>
                              <span className="text-blue-500">{round1(log.protein)}g P</span>
                              <span className="text-green-500">{round1(log.carbs)}g C</span>
                              <span className="text-yellow-500">{round1(log.fat)}g F</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="font-bold">{round0(log.calories)} kcal</span>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive/70 hover:text-destructive hover:bg-destructive/10" onClick={() => handleDelete(log.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
