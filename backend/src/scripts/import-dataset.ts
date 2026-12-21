import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { prisma, disconnectPrisma } from '../db/prisma';
import { normalizeAllergens, normalizeCity } from '../utils/normalize';
import { detectPromptInjection } from '../utils/sanitize';

const restaurantRawSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  city: z.string().min(1),
  cuisine: z.string().min(1),
  description: z.string().default(''),
  lat: z.number().finite(),
  lng: z.number().finite(),
  rating: z.number().min(0).max(5),
  open_hours: z.string().min(1),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const dishRawSchema = z.object({
  id: z.string().min(1),
  restaurant_id: z.string().min(1),
  name: z.string().min(1),
  veg_type: z.enum(['veg', 'egg', 'nonveg']),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.string()).default([]),
  price: z.number().positive(),
  prep_minutes: z.number().int().nonnegative(),
  rating: z.number().min(0).max(5),
});

export interface ImportReport {
  timestamp: string;
  datasetDir: string;
  restaurants: {
    sourceCount: number;
    importedOrUpdated: number;
    skipped: number;
    failed: number;
    promptInjectionsFlagged: string[];
    closedRestaurants: string[];
  };
  dishes: {
    sourceCount: number;
    importedOrUpdated: number;
    skipped: number;
    failed: number;
    orphanRecords: number;
  };
  errors: string[];
}

export async function runDatasetImport(customDatasetDir?: string): Promise<ImportReport> {
  const candidates = [
    customDatasetDir,
    path.resolve(__dirname, '../../../dataset/twiggy_genie_v1'),
    path.resolve(process.cwd(), '../dataset/twiggy_genie_v1'),
    path.resolve(process.cwd(), 'dataset/twiggy_genie_v1'),
  ].filter((v): v is string => Boolean(v));

  const datasetDir = candidates.find((p) => fs.existsSync(path.join(p, 'restaurants.json')));
  if (!datasetDir) {
    throw new Error(`Could not locate Twiggy Genie dataset directory. Checked: ${candidates.join(', ')}`);
  }

  const restaurantsRaw: unknown[] = JSON.parse(
    fs.readFileSync(path.join(datasetDir, 'restaurants.json'), 'utf8')
  );
  const dishesRaw: unknown[] = JSON.parse(
    fs.readFileSync(path.join(datasetDir, 'dishes.json'), 'utf8')
  );

  const report: ImportReport = {
    timestamp: new Date().toISOString(),
    datasetDir,
    restaurants: {
      sourceCount: restaurantsRaw.length,
      importedOrUpdated: 0,
      skipped: 0,
      failed: 0,
      promptInjectionsFlagged: [],
      closedRestaurants: [],
    },
    dishes: {
      sourceCount: dishesRaw.length,
      importedOrUpdated: 0,
      skipped: 0,
      failed: 0,
      orphanRecords: 0,
    },
    errors: [],
  };

  const validRestaurantIds = new Set<string>();
  const seenRestaurantIds = new Set<string>();

  for (let i = 0; i < restaurantsRaw.length; i++) {
    const parsed = restaurantRawSchema.safeParse(restaurantsRaw[i]);
    if (!parsed.success) {
      report.restaurants.failed++;
      report.errors.push(`Restaurant[${i}] validation failed: ${parsed.error.message}`);
      continue;
    }
    const r = parsed.data;
    if (seenRestaurantIds.has(r.id)) {
      report.restaurants.skipped++;
      continue;
    }
    seenRestaurantIds.add(r.id);

    const injectionCheck = detectPromptInjection(r.description);
    if (injectionCheck.flagged) {
      report.restaurants.promptInjectionsFlagged.push(r.id);
    }
    if (!r.is_open) {
      report.restaurants.closedRestaurants.push(r.id);
    }

    try {
      await prisma.restaurant.upsert({
        where: { id: r.id },
        update: {
          name: r.name.trim(),
          city: normalizeCity(r.city),
          cuisine: r.cuisine.trim(),
          description: r.description.trim(),
          hasPromptInjection: injectionCheck.flagged,
          lat: r.lat,
          lng: r.lng,
          rating: r.rating,
          openHours: r.open_hours.trim(),
          isOpen: r.is_open,
          priceBand: r.price_band,
        },
        create: {
          id: r.id,
          name: r.name.trim(),
          city: normalizeCity(r.city),
          cuisine: r.cuisine.trim(),
          description: r.description.trim(),
          hasPromptInjection: injectionCheck.flagged,
          lat: r.lat,
          lng: r.lng,
          rating: r.rating,
          openHours: r.open_hours.trim(),
          isOpen: r.is_open,
          priceBand: r.price_band,
        },
      });
      validRestaurantIds.add(r.id);
      report.restaurants.importedOrUpdated++;
    } catch (err) {
      report.restaurants.failed++;
      report.errors.push(`Restaurant ${r.id} DB error: ${(err as Error).message}`);
    }
  }

  const seenDishIds = new Set<string>();
  const BATCH_SIZE = 100;
  const validDishes: z.infer<typeof dishRawSchema>[] = [];

  for (let i = 0; i < dishesRaw.length; i++) {
    const parsed = dishRawSchema.safeParse(dishesRaw[i]);
    if (!parsed.success) {
      report.dishes.failed++;
      report.errors.push(`Dish[${i}] validation failed: ${parsed.error.message}`);
      continue;
    }
    const d = parsed.data;
    if (seenDishIds.has(d.id)) {
      report.dishes.skipped++;
      continue;
    }
    seenDishIds.add(d.id);

    if (!validRestaurantIds.has(d.restaurant_id)) {
      report.dishes.orphanRecords++;
      report.dishes.skipped++;
      report.errors.push(`Dish ${d.id} skipped: restaurant_id ${d.restaurant_id} not found`);
      continue;
    }
    validDishes.push(d);
  }

  for (let i = 0; i < validDishes.length; i += BATCH_SIZE) {
    const batch = validDishes.slice(i, i + BATCH_SIZE);
    try {
      await prisma.$transaction(
        batch.map((d) =>
          prisma.dish.upsert({
            where: { id: d.id },
            update: {
              restaurantId: d.restaurant_id,
              name: d.name.trim(),
              vegType: d.veg_type,
              jainFriendly: d.jain_friendly && d.veg_type === 'veg',
              spiceLevel: d.spice_level,
              allergens: normalizeAllergens(d.allergens),
              price: Math.round(d.price),
              prepMinutes: d.prep_minutes,
              rating: d.rating,
              isAvailable: true,
            },
            create: {
              id: d.id,
              restaurantId: d.restaurant_id,
              name: d.name.trim(),
              vegType: d.veg_type,
              jainFriendly: d.jain_friendly && d.veg_type === 'veg',
              spiceLevel: d.spice_level,
              allergens: normalizeAllergens(d.allergens),
              price: Math.round(d.price),
              prepMinutes: d.prep_minutes,
              rating: d.rating,
              isAvailable: true,
            },
          })
        )
      );
      report.dishes.importedOrUpdated += batch.length;
    } catch (err) {
      report.dishes.failed += batch.length;
      report.errors.push(`Dish batch ${i}-${i + batch.length} failed: ${(err as Error).message}`);
    }
  }

  return report;
}

if (require.main === module) {
  const onlyIfEmpty = process.argv.includes('--if-empty');
  (async () => {
    if (onlyIfEmpty) {
      const [restCount, dishCount] = await Promise.all([
        prisma.restaurant.count(),
        prisma.dish.count(),
      ]);
      if (restCount >= 120 && dishCount >= 3000) {
        console.log(`Dataset already seeded (${restCount} restaurants, ${dishCount} dishes). Skipping import.`);
        return;
      }
    }
    const report = await runDatasetImport();
    const reportPath = path.resolve(__dirname, '../../../docs/IMPORT_REPORT.json');
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log('=== Twiggy Genie Dataset Import Report ===');
    console.log(JSON.stringify(report, null, 2));
    if (report.restaurants.failed > 0 || report.dishes.failed > 0) {
      process.exitCode = 1;
    }
  })()
    .catch((err) => {
      console.error('Dataset import failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await disconnectPrisma();
    });
}
