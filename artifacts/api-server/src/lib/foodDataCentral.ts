const FOOD_DATA_CENTRAL_API = "https://api.nal.usda.gov/fdc/v1";
const FOOD_DATA_SOURCE = "USDA FoodData Central";
const FOOD_DATA_TYPES = ["Foundation", "SR Legacy", "Survey (FNDDS)"];
type SupportedFoodDataType = (typeof FOOD_DATA_TYPES)[number];

export type FoodCatalogItem = {
  fdcId: number;
  name: string;
  sourceDataType: string;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
};

export class FoodCatalogProviderError extends Error {
  readonly statusCode?: number;

  constructor(statusCode?: number) {
    super("USDA FoodData Central is unavailable");
    this.name = "FoodCatalogProviderError";
    this.statusCode = statusCode;
  }
}

function getApiKey(): string {
  return process.env.USDA_FDC_API_KEY?.trim() || "DEMO_KEY";
}

async function requestFoodDataCentral<T>(
  endpoint: string,
  body?: Record<string, unknown>,
): Promise<T> {
  const url = new URL(`${FOOD_DATA_CENTRAL_API}/${endpoint}`);
  url.searchParams.set("api_key", getApiKey());

  let response: Response;
  try {
    response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new FoodCatalogProviderError();
  }

  if (!response.ok) {
    throw new FoodCatalogProviderError(response.status);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new FoodCatalogProviderError(response.status);
  }
}

type FdcNutrient = {
  nutrientId?: number;
  nutrient?: { id?: number };
  value?: number;
  amount?: number;
};

type FdcFood = {
  fdcId?: number;
  description?: string;
  dataType?: string;
  foodNutrients?: FdcNutrient[];
};

type FdcSearchResponse = { foods?: FdcFood[] };

function nutrientValue(nutrients: FdcNutrient[] | undefined, nutrientId: number): number | null {
  const nutrient = nutrients?.find(
    (item) => item.nutrientId === nutrientId || item.nutrient?.id === nutrientId,
  );
  const value = nutrient?.value ?? nutrient?.amount;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function toCatalogItem(food: FdcFood): FoodCatalogItem | null {
  if (
    typeof food.fdcId !== "number" ||
    typeof food.description !== "string" ||
    !food.description.trim() ||
    !isSupportedFoodType(food.dataType)
  ) {
    return null;
  }

  const calories = nutrientValue(food.foodNutrients, 1008);
  const protein = nutrientValue(food.foodNutrients, 1003);
  const fat = nutrientValue(food.foodNutrients, 1004);
  const carbs = nutrientValue(food.foodNutrients, 1005);
  if (calories === null || protein === null || fat === null || carbs === null) {
    return null;
  }

  return {
    fdcId: food.fdcId,
    name: food.description.trim(),
    sourceDataType: food.dataType,
    servingSize: 100,
    servingUnit: "g",
    calories,
    protein,
    carbs,
    fat,
    fiber: nutrientValue(food.foodNutrients, 1079),
  };
}

function isSupportedFoodType(dataType: string | undefined): dataType is SupportedFoodDataType {
  return dataType !== undefined && FOOD_DATA_TYPES.includes(dataType);
}

export async function searchFoodDataCentral(query: string): Promise<FoodCatalogItem[]> {
  const response = await requestFoodDataCentral<FdcSearchResponse>("foods/search", {
    query,
    dataType: FOOD_DATA_TYPES,
    pageSize: 20,
    pageNumber: 1,
  });

  return (response.foods ?? [])
    .filter((food) => isSupportedFoodType(food.dataType))
    .map(toCatalogItem)
    .filter((food): food is FoodCatalogItem => food !== null);
}

export async function getFoodDataCentralItem(fdcId: number): Promise<FoodCatalogItem | null> {
  const food = await requestFoodDataCentral<FdcFood>(`food/${fdcId}`);
  if (!isSupportedFoodType(food.dataType)) return null;
  return toCatalogItem(food);
}

export const foodDataCentralAttribution = {
  source: FOOD_DATA_SOURCE,
  sourceUrl: "https://fdc.nal.usda.gov/",
  license: "CC0 1.0 public domain",
  licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  citation:
    "U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.",
};

export { FOOD_DATA_SOURCE };
