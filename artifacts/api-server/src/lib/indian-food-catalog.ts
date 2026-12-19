import { db, foodsTable } from "@workspace/db";

/**
 * USDA FoodData Central records are public domain and released under CC0 1.0.
 * Nutrients use a consistent 100 g serving; source IDs and links identify the
 * exact FNDDS 2021–2023 or SR Legacy record used for each catalog item.
 */
const INDIAN_FOOD_ROWS = [
  {
    name: "Chapati / Roti, plain",
    aliases: ["chapati", "chapathi", "roti", "plain roti", "phulka", "whole wheat roti"],
    sourceDataType: "SR Legacy",
    sourceId: "171844",
    calories: 297, protein: 11.2, carbs: 46.4, fat: 7.45, fiber: 4.9,
  },
  {
    name: "Idli, steamed",
    aliases: ["idli", "idly", "steamed idli", "steamed rice cake"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2708346",
    calories: 128, protein: 6.36, carbs: 24.98, fat: 0.35, fiber: 5.8,
  },
  {
    name: "Dosa, plain",
    aliases: ["dosa", "dosai", "plain dosa", "fermented rice crepe"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2708347",
    calories: 210, protein: 5.7, carbs: 37.04, fat: 4.05, fiber: 1.8,
  },
  {
    name: "Dal",
    aliases: ["dal", "daal", "dhal", "lentil dal", "indian lentil stew"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2707427",
    calories: 145, protein: 8.6, carbs: 19.17, fat: 4.31, fiber: 7.5,
  },
  {
    name: "Samosa",
    aliases: ["samosa", "samosas", "aloo samosa", "potato samosa"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2708730",
    calories: 310, protein: 5.14, carbs: 33.16, fat: 17.47, fiber: 1.8,
  },
  {
    name: "Vegetable biryani",
    aliases: ["vegetable biryani", "veg biryani", "vegetable biriyani", "veg biriyani"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2708985",
    calories: 109, protein: 1.93, carbs: 17.91, fat: 3.2, fiber: 1.2,
  },
  {
    name: "Chicken biryani",
    aliases: ["chicken biryani", "chicken biriyani", "murgh biryani"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2706538",
    calories: 104, protein: 7.15, carbs: 13.55, fat: 2.38, fiber: 1.1,
  },
  {
    name: "Meat biryani",
    aliases: ["meat biryani", "meat biriyani", "mutton biryani"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2706490",
    calories: 145, protein: 8.5, carbs: 12.19, fat: 6.79, fiber: 1,
  },
  {
    name: "Paratha",
    aliases: ["paratha", "parantha", "parantha bread"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2707715",
    calories: 326, protein: 6.36, carbs: 45.35, fat: 13.2, fiber: 9.6,
  },
  {
    name: "Naan",
    aliases: ["naan", "plain naan", "naan bread"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2707613",
    calories: 311, protein: 11.09, carbs: 50.23, fat: 7.28, fiber: 5.2,
  },
  {
    name: "Cooked rice (chawal)",
    aliases: ["chawal", "cooked rice", "plain rice", "steamed rice"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2708402",
    calories: 129, protein: 2.67, carbs: 27.99, fat: 0.28, fiber: 0.4,
  },
  {
    name: "Lentil curry",
    aliases: ["lentil curry", "masoor dal", "masoor daal", "lentil stew"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2707431",
    calories: 111, protein: 3.68, carbs: 12.33, fat: 5.65, fiber: 3.4,
  },
  {
    name: "Chicken curry",
    aliases: ["chicken curry", "curry chicken", "murgh curry"],
    sourceDataType: "FNDDS 2021–2023",
    sourceId: "2706437",
    calories: 107, protein: 6.48, carbs: 6.54, fat: 6.48, fiber: 1.4,
  },
] satisfies Array<{
  name: string;
  aliases: string[];
  sourceDataType: string;
  sourceId: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}>;

const rows = INDIAN_FOOD_ROWS.map((food) => ({
  userId: null,
  name: food.name,
  brand: null,
  servingSize: 100,
  servingUnit: "g",
  aliases: food.aliases,
  dataSource: "USDA FoodData Central",
  sourceDataType: food.sourceDataType,
  sourceId: food.sourceId,
  sourceUrl: `https://fdc.nal.usda.gov/food-details/${food.sourceId}/nutrients`,
  calories: food.calories,
  protein: food.protein,
  carbs: food.carbs,
  fat: food.fat,
  fiber: food.fiber,
  isCustom: false,
})) satisfies Array<typeof foodsTable.$inferInsert>;

let seedPromise: Promise<void> | undefined;

export function ensureIndianFoodCatalog(): Promise<void> {
  if (!seedPromise) {
    seedPromise = db
      .insert(foodsTable)
      .values(rows)
      .onConflictDoNothing({ target: foodsTable.sourceId })
      .then(() => undefined)
      .catch((error: unknown) => {
        seedPromise = undefined;
        throw error;
      });
  }
  return seedPromise;
}
