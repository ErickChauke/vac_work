/* eslint-disable @typescript-eslint/no-unused-vars */
import * as readline from "node:readline";
import prisma from "./config/prisma";
import fs from "node:fs";
import path from "node:path";

async function askForConfirmation(question: string): Promise<boolean> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === "yes" || answer.toLowerCase() === "y");
    });
  });
}

type SeedImageResult = { imageUrl: string; imagePublicId: string } | null;

const SEED_IMAGES_DIR =
  process.env.SEED_IMAGES_DIR || path.join(__dirname, "seed_images");

function hasCloudinaryEnv() {
  return !!(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
}

/**
 * Modes:
 *  - "overwrite" (default): upload using a stable public_id so re-seeding overwrites the same assets
 *  - "off": never upload images (items will have imageUrl/imagePublicId = null; frontend shows a local placeholder)
 *  - "once": upload only if missing (no overwrite). Useful when you want images to exist but avoid replacing them.
 */
const SEED_IMAGE_MODE = (process.env.SEED_IMAGE_MODE || "overwrite").toLowerCase();
const uploadedImageCache = new Map<string, SeedImageResult>();

function slugSegment(seg: string) {
  return seg
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_-]/g, "");
}

function makeSeedPublicId(normalizedPathNoExt: string) {
  // Use a seed-specific namespace so it won't clash with future "real" item uploads.
  // Example: "snack/Simba_Chips" -> "sms/seed/items/snack/simba_chips"
  const parts = normalizedPathNoExt
    .split(/[\\/]+/)
    .filter(Boolean)
    .map(slugSegment);

  return ["sms", "seed", "items", ...parts].join("/");
}

async function uploadSeedImage(imagePath: string): Promise<SeedImageResult> {
  if (!imagePath) return null;

  const cached = uploadedImageCache.get(imagePath);
  if (cached !== undefined) return cached;

  if (SEED_IMAGE_MODE === "off") {
    uploadedImageCache.set(imagePath, null);
    return null;
  }

  if (!hasCloudinaryEnv()) {
    console.warn("[seed] Cloudinary env vars missing - skipping image upload.");
    uploadedImageCache.set(imagePath, null);
    return null;
  }

  const normalized = path.normalize(imagePath).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.join(SEED_IMAGES_DIR, normalized);

  const resolvedBase = path.resolve(SEED_IMAGES_DIR);
  const resolvedFull = path.resolve(fullPath);
  if (!resolvedFull.startsWith(resolvedBase)) {
    throw new Error(`[seed] Invalid image path (outside seed_images): ${imagePath}`);
  }

  if (!fs.existsSync(fullPath)) {
    console.warn(`[seed] Image not found: ${fullPath} (skipping)`);
    uploadedImageCache.set(imagePath, null);
    return null;
  }

  const buffer = fs.readFileSync(fullPath);
  const { uploadToCloudinary } = await import("./utils/fileUpload");

  const normalizedNoExt = normalized.replace(/\.[^/.]+$/, "");
  const publicId = makeSeedPublicId(normalizedNoExt);

  const shouldOverwrite = SEED_IMAGE_MODE === "overwrite";

  // Guard against Cloudinary upload failures — do not abort the entire seed
  // if an image upload fails; instead log and continue with no image.
  let uploaded: any = null;
  try {
    uploaded = await uploadToCloudinary(buffer, {
      publicId,
      overwrite: shouldOverwrite,
    });
  } catch (err) {
    console.error(`[seed] Cloudinary upload failed for ${imagePath}:`, err);
    uploadedImageCache.set(imagePath, null);
    return null;
  }

  const result: SeedImageResult = {
    imageUrl: uploaded.secure_url,
    imagePublicId: uploaded.public_id,
  };

  uploadedImageCache.set(imagePath, result);
  return result;
}

async function createItemWithOptionalImage(args: {
  name: string;
  itemTypeId: number;
  stockCount: number;
  lowStockThreshold: number;
  officeId: number;
  createdBy: number;
  imagePath?: string;
  perishable?: boolean;
}) {
  const img = args.imagePath ? await uploadSeedImage(args.imagePath) : null;

  return prisma.item.create({
    data: {
      name: args.name,
      itemTypeId: args.itemTypeId,
      stockCount: args.stockCount,
      lowStockThreshold: args.lowStockThreshold,
      officeId: args.officeId,
      createdBy: args.createdBy,
      imageUrl: img?.imageUrl ?? null,
      imagePublicId: img?.imagePublicId ?? null,
      // keep default false if omitted; matches your item.ts create behavior
      perishable: args.perishable ?? false,
    },
  });
}

async function main() {
  const nodeEnv = process.env.NODE_ENV || "development";

  if (nodeEnv === "production") {
    console.error(
      "SAFETY CHECK FAILED: Cannot run seed script in production environment!",
    );
    console.error('\tSet NODE_ENV to "development" to run this script.');
    process.exit(1);
  }

  console.log(`Running seed script in ${nodeEnv} environment...`);
  console.log("\nWARNING: This will DELETE ALL existing data in the database!\n");

  const confirmed = await askForConfirmation(
    "Are you sure you want to proceed? (yes/no): ",
  );

  if (!confirmed) {
    console.log("Seed cancelled by user.");
    process.exit(0);
  }

  console.log("\nStarting seed...");

  console.log("Cleaning up existing data...");
  await prisma.deliveryContent.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.task.deleteMany();
  await prisma.itemAttribute.deleteMany();
  await prisma.itemTypeAttributeValue.deleteMany();
  await prisma.itemTypeAttribute.deleteMany();
  await prisma.item.deleteMany();
  await prisma.itemType.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.user.deleteMany();
  await prisma.office.deleteMany();
  await prisma.userTypeEnum.deleteMany();
  await prisma.taskPriorityEnum.deleteMany();
  await prisma.taskTypeEnum.deleteMany();
  await prisma.movementTypeEnum.deleteMany();
  await prisma.attributeDataTypeEnum.deleteMany();

  // Create enum tables
  console.log("Creating enum tables...");

  const userTypePending = await prisma.userTypeEnum.create({
    data: { name: "PENDING", description: "User pending approval" },
  });

  const userTypeProcurer = await prisma.userTypeEnum.create({
    data: { name: "PROCURER", description: "User who procures items" },
  });

  const userTypePacker = await prisma.userTypeEnum.create({
    data: { name: "PACKER", description: "User who packs items" },
  });

  const userTypeManager = await prisma.userTypeEnum.create({
    data: { name: "USER_MANAGER", description: "User who manages other users" },
  });

  const priorityNormal = await prisma.taskPriorityEnum.create({
    data: { name: "NORMAL", description: "Normal priority task" },
  });

  const priorityUrgent = await prisma.taskPriorityEnum.create({
    data: { name: "URGENT", description: "Urgent priority task" },
  });

  console.log("Creating task types...");
  const typeDelivery = await prisma.taskTypeEnum.create({
    data: { name: "DELIVERY", description: "Delivery task" },
  });

  const typeReturnItems = await prisma.taskTypeEnum.create({
    data: { name: "RETURN_ITEMS", description: "Return items task" },
  });

  const typeUseItems = await prisma.taskTypeEnum.create({
    data: { name: "USE_ITEMS", description: "Use items task" },
  });

  const typeStockTaking = await prisma.taskTypeEnum.create({
    data: { name: "STOCK_TAKING", description: "Stock taking task" },
  });

  const movementWithdrawal = await prisma.movementTypeEnum.create({
    data: { name: "WITHDRAWAL", description: "Stock withdrawn from inventory" },
  });

  const movementReturn = await prisma.movementTypeEnum.create({
    data: { name: "RETURN", description: "Stock returned to inventory" },
  });

  const movementReplenishment = await prisma.movementTypeEnum.create({
    data: { name: "REPLENISHMENT", description: "Stock replenished" },
  });

  const movementNewItem = await prisma.movementTypeEnum.create({
    data: { name: "NEW_ITEM", description: "New item added to inventory" },
  });

  const movementStockTakeAdjustment = await prisma.movementTypeEnum.create({
    data: {
      name: "STOCK_TAKE_ADJUSTMENT",
      description: "Stock take adjustment",
    },
  });

  const dataTypeText = await prisma.attributeDataTypeEnum.create({
    data: { name: "TEXT" },
  });

  const dataTypeNumber = await prisma.attributeDataTypeEnum.create({
    data: { name: "NUMBER" },
  });

  const dataTypeDate = await prisma.attributeDataTypeEnum.create({
    data: { name: "DATE" },
  });

  const dataTypeBoolean = await prisma.attributeDataTypeEnum.create({
    data: { name: "BOOLEAN" },
  });

  const dataTypeLookup = await prisma.attributeDataTypeEnum.create({
    data: { name: "LOOKUP" },
  });

  console.log("Creating offices...");
  const pretoria = await prisma.office.create({ data: { name: "Pretoria" } });
  const johannesburg = await prisma.office.create({ data: { name: "Johannesburg" } });
  const capeTown = await prisma.office.create({ data: { name: "Cape Town" } });

  console.log("Creating users...");
  const seedUser = await prisma.user.create({
    data: {
      microsoftId: "00000000-0000-0000-1dd3-53fa2ecad0be",
      officeId: pretoria.id,
    },
  });
  // Give seed user all necessary roles for testing
  await prisma.userRole.createMany({
    data: [
      { userId: seedUser.id, userTypeId: userTypeProcurer.id },
      { userId: seedUser.id, userTypeId: userTypePacker.id },
      { userId: seedUser.id, userTypeId: userTypeManager.id },
    ],
  });

  console.log("Creating suppliers...");
  const supplier1 = await prisma.supplier.create({
    data: {
      name: "Fresh Produce Suppliers",
      contactEmail: "contact@freshproduce.co.za",
      contactPhone: "+27 12 345 6789",
      notes: "Delivers fresh fruits and vegetables weekly",
      officeId: pretoria.id,
      createdBy: seedUser.id,
    },
  });

  const supplier2 = await prisma.supplier.create({
    data: {
      name: "Office Supplies Co",
      contactEmail: "orders@officesupplies.co.za",
      contactPhone: "+27 11 987 6543",
      notes: "Stationery and office equipment supplier",
      officeId: johannesburg.id,
      createdBy: seedUser.id,
    },
  });

  const supplier3 = await prisma.supplier.create({
    data: {
      name: "Tech Solutions SA",
      contactEmail: "info@techsolutions.co.za",
      contactPhone: "+27 21 555 1234",
      notes: "IT equipment and accessories",
      officeId: capeTown.id,
      createdBy: seedUser.id,
    },
  });

  // Create item types
  console.log("Creating item types...");
  const snackType = await prisma.itemType.create({ data: { name: "Snack" } });
  const beverageType = await prisma.itemType.create({ data: { name: "Beverage" } });
  const perishableType = await prisma.itemType.create({ data: { name: "Perishable Food" } });
  const foodSupplyType = await prisma.itemType.create({ data: { name: "Food Supply" } });
  const candyType = await prisma.itemType.create({ data: { name: "Candy & Chocolate" } });

  // Create item type attributes
  console.log("Creating item type attributes...");

  // Snack attributes
  const snackBrandAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: snackType.id, name: "Brand", dataTypeId: dataTypeText.id },
  });
  const snackWeightAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: snackType.id, name: "Weight (g)", dataTypeId: dataTypeNumber.id },
  });
  const snackIsPerishableAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: snackType.id, name: "Is Perishable", dataTypeId: dataTypeBoolean.id },
  });

  // Beverage attributes
  const beverageBrandAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: beverageType.id, name: "Brand", dataTypeId: dataTypeText.id },
  });
  const beverageVolumeAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: beverageType.id, name: "Volume (ml)", dataTypeId: dataTypeNumber.id },
  });

  // Perishable Food attributes
  const perishableBrandAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: perishableType.id, name: "Brand", dataTypeId: dataTypeText.id },
  });
  const perishableExpiryAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: perishableType.id, name: "Expiry Date", dataTypeId: dataTypeDate.id },
  });
  const perishableWeightAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: perishableType.id, name: "Weight (g)", dataTypeId: dataTypeNumber.id },
  });

  // Food Supply attributes
  const foodSupplyBrandAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: foodSupplyType.id, name: "Brand", dataTypeId: dataTypeText.id },
  });
  const foodSupplyQuantityAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: foodSupplyType.id, name: "Quantity per Pack", dataTypeId: dataTypeNumber.id },
  });
  const foodSupplyMaterialAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: foodSupplyType.id, name: "Material", dataTypeId: dataTypeText.id },
  });

  // Candy attributes
  const candyBrandAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: candyType.id, name: "Brand", dataTypeId: dataTypeText.id },
  });
  const candyWeightAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: candyType.id, name: "Weight (g)", dataTypeId: dataTypeNumber.id },
  });
  const candyFlavorAttr = await prisma.itemTypeAttribute.create({
    data: { itemTypeId: candyType.id, name: "Flavor", dataTypeId: dataTypeText.id },
  });

  console.log("Skipping lookup values (not using LOOKUP type attributes for now)...");

  const ITEM_IMAGES: Record<string, string> = {
    // Snacks
    "Biltong": "snack/Biltong.jpg",
    "Doritos Nacho Cheese": "snack/Doritos_Nacho_Cheese.jpg",
    "Instant Noodles": "snack/Instant_Noodles.jpg",
    "Popcorn": "snack/Popcorn.jpg",
    "Salted Peanuts": "snack/Salted_Peanuts.jpg",
    "Simba Chips": "snack/Simba_Chips.jpg",

    // Beverages
    "Apple Juice": "beverages/Apple_Juice.jpg",
    "Coca Cola": "beverages/CocaCola.jpg",
    "Coke Zero": "beverages/CokeZero.jpg",
    "Fanta Orange": "beverages/Fanta_Orange.jpg",
    "Lipton Ice Tea": "beverages/Lipton_Ice_Tea.jpg",
    "Orange Juice": "beverages/Orange_Juice.jpeg",
    "Red Bull": "beverages/Red_Bull.jpg",
    "Sparkling Water": "beverages/Sparkling_Water.jpg",
    "Sprite": "beverages/Sprite.jpg",
    "Still Water 500ml": "beverages/Still_Water_500ml.png",

    // Candy & Chocolate
    "Gummy Bears": "candy_and_chocolate/Gummy_Bears.jpg",
    "KitKat": "candy_and_chocolate/KitKat.jpg",
    "M&M's": "candy_and_chocolate/M&Ms.jpg",
    "Mars Bar": "candy_and_chocolate/Mars_Bar.jpg",
    "Skittles": "candy_and_chocolate/Skittles.png",
    "Snickers": "candy_and_chocolate/Snickers.jpg",
    "Twix": "candy_and_chocolate/Twix.jpg",

    // Perishables
    "Blueberry Muffin": "perishable_food/Blueberry_Muffin.jpg",
    "Butter Croissant": "perishable_food/Butter_Croissant.jpg",
    "Chicken Mayo Sandwich": "perishable_food/Chicken_Mayo_Sandwich.jpg",
    "Garden Salad Box": "perishable_food/Garden_Salad_Box.jpg",
    "Greek Yogurt": "perishable_food/Greek_Yogurt.jpg",
    "Ham & Cheese Sandwich": "perishable_food/Ham_and_Cheese_Sandwich.jpg",
    "Mixed Fruit Cup": "perishable_food/Mixed_Fruit_Cup.jpg",
    "Veggie Wrap": "perishable_food/Veggie_Wrap.jpg",

    // Food supplies
    "Paper Plates": "food_supply/Paper_Plates.jpg",
    "Plastic Cups": "food_supply/Plastic_Cups.jpg",
    "Plastic Forks": "food_supply/Plastic_Forks.jpg",
    "Serviettes (Napkins)": "food_supply/Serviettes.jpg",
  };

  console.log("Creating items for Pretoria...");

  // Snacks
  const laysChipsPreto = await createItemWithOptionalImage({
    name: "Lay's Potato Chips",
    itemTypeId: snackType.id,
    stockCount: 85,
    lowStockThreshold: 20,
    officeId: pretoria.id,
    createdBy: seedUser.id,
  });

  const simbaChipsPreto = await createItemWithOptionalImage({
    name: "Simba Chips",
    itemTypeId: snackType.id,
    stockCount: 90,
    lowStockThreshold: 20,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Simba Chips"],
  });

  const peanutsPreto = await createItemWithOptionalImage({
    name: "Salted Peanuts",
    itemTypeId: snackType.id,
    stockCount: 100,
    lowStockThreshold: 25,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Salted Peanuts"],
  });

  const astrosPreto = await createItemWithOptionalImage({
    name: "Astros",
    itemTypeId: snackType.id,
    stockCount: 80,
    lowStockThreshold: 15,
    officeId: pretoria.id,
    createdBy: seedUser.id,
  });

  const noodlesPreto = await createItemWithOptionalImage({
    name: "Instant Noodles",
    itemTypeId: snackType.id,
    stockCount: 120,
    lowStockThreshold: 30,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Instant Noodles"],
  });

  const bitesPreto = await createItemWithOptionalImage({
    name: "Cheese Bites",
    itemTypeId: snackType.id,
    stockCount: 65,
    lowStockThreshold: 15,
    officeId: pretoria.id,
    createdBy: seedUser.id,
  });

  const pretzelsPreto = await createItemWithOptionalImage({
    name: "Pretzels",
    itemTypeId: snackType.id,
    stockCount: 55,
    lowStockThreshold: 15,
    officeId: pretoria.id,
    createdBy: seedUser.id,
  });

  const crackersPreto = await createItemWithOptionalImage({
    name: "Cream Crackers",
    itemTypeId: snackType.id,
    stockCount: 70,
    lowStockThreshold: 20,
    officeId: pretoria.id,
    createdBy: seedUser.id,
  });

  // Beverages
  const cokePreto = await createItemWithOptionalImage({
    name: "Coca-Cola",
    itemTypeId: beverageType.id,
    stockCount: 150,
    lowStockThreshold: 40,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Coca Cola"],
  });

  const cokeZeroPreto = await createItemWithOptionalImage({
    name: "Coke Zero",
    itemTypeId: beverageType.id,
    stockCount: 120,
    lowStockThreshold: 30,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Coke Zero"],
  });

  const spritePreto = await createItemWithOptionalImage({
    name: "Sprite",
    itemTypeId: beverageType.id,
    stockCount: 100,
    lowStockThreshold: 25,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Sprite"],
  });

  const fantaPreto = await createItemWithOptionalImage({
    name: "Fanta Orange",
    itemTypeId: beverageType.id,
    stockCount: 95,
    lowStockThreshold: 25,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Fanta Orange"],
  });

  const waterPreto = await createItemWithOptionalImage({
    name: "Still Water 500ml",
    itemTypeId: beverageType.id,
    stockCount: 200,
    lowStockThreshold: 50,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Still Water 500ml"],
  });

  const sparklingWaterPreto = await createItemWithOptionalImage({
    name: "Sparkling Water",
    itemTypeId: beverageType.id,
    stockCount: 80,
    lowStockThreshold: 20,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Sparkling Water"],
  });

  const iceTeaPreto = await createItemWithOptionalImage({
    name: "Lipton Ice Tea",
    itemTypeId: beverageType.id,
    stockCount: 110,
    lowStockThreshold: 30,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Lipton Ice Tea"],
  });

  const appleJuicePreto = await createItemWithOptionalImage({
    name: "Apple Juice",
    itemTypeId: beverageType.id,
    stockCount: 75,
    lowStockThreshold: 20,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Apple Juice"],
  });

  const orangeJuicePreto = await createItemWithOptionalImage({
    name: "Orange Juice",
    itemTypeId: beverageType.id,
    stockCount: 80,
    lowStockThreshold: 20,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Orange Juice"],
  });

  const energyDrinkPreto = await createItemWithOptionalImage({
    name: "Red Bull",
    itemTypeId: beverageType.id,
    stockCount: 60,
    lowStockThreshold: 15,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Red Bull"],
  });

  // Candy & Chocolate
  const kitkatPreto = await createItemWithOptionalImage({
    name: "KitKat",
    itemTypeId: candyType.id,
    stockCount: 90,
    lowStockThreshold: 20,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["KitKat"],
  });

  const snickersPreto = await createItemWithOptionalImage({
    name: "Snickers",
    itemTypeId: candyType.id,
    stockCount: 85,
    lowStockThreshold: 20,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Snickers"],
  });

  const marsBarPreto = await createItemWithOptionalImage({
    name: "Mars Bar",
    itemTypeId: candyType.id,
    stockCount: 75,
    lowStockThreshold: 18,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Mars Bar"],
  });

  const twixPreto = await createItemWithOptionalImage({
    name: "Twix",
    itemTypeId: candyType.id,
    stockCount: 70,
    lowStockThreshold: 18,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Twix"],
  });

  const mmsPreto = await createItemWithOptionalImage({
    name: "M&M's",
    itemTypeId: candyType.id,
    stockCount: 80,
    lowStockThreshold: 20,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["M&M's"],
  });

  const skittlesPreto = await createItemWithOptionalImage({
    name: "Skittles",
    itemTypeId: candyType.id,
    stockCount: 65,
    lowStockThreshold: 15,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Skittles"],
  });

  const gummyBearsPreto = await createItemWithOptionalImage({
    name: "Gummy Bears",
    itemTypeId: candyType.id,
    stockCount: 55,
    lowStockThreshold: 15,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Gummy Bears"],
  });

  // Perishables
  const sandwichChickenPreto = await createItemWithOptionalImage({
    name: "Chicken Mayo Sandwich",
    itemTypeId: perishableType.id,
    stockCount: 25,
    lowStockThreshold: 10,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Chicken Mayo Sandwich"],
  });

  const sandwichHamPreto = await createItemWithOptionalImage({
    name: "Ham & Cheese Sandwich",
    itemTypeId: perishableType.id,
    stockCount: 30,
    lowStockThreshold: 10,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Ham & Cheese Sandwich"],
  });

  const wrapVeggiePreto = await createItemWithOptionalImage({
    name: "Veggie Wrap",
    itemTypeId: perishableType.id,
    stockCount: 20,
    lowStockThreshold: 8,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Veggie Wrap"],
  });

  const saladBoxPreto = await createItemWithOptionalImage({
    name: "Garden Salad Box",
    itemTypeId: perishableType.id,
    stockCount: 15,
    lowStockThreshold: 5,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Garden Salad Box"],
  });

  const yogurtPreto = await createItemWithOptionalImage({
    name: "Greek Yogurt",
    itemTypeId: perishableType.id,
    stockCount: 40,
    lowStockThreshold: 12,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Greek Yogurt"],
  });

  const fruitCupPreto = await createItemWithOptionalImage({
    name: "Mixed Fruit Cup",
    itemTypeId: perishableType.id,
    stockCount: 35,
    lowStockThreshold: 10,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Mixed Fruit Cup"],
  });

  const muffinBlueberryPreto = await createItemWithOptionalImage({
    name: "Blueberry Muffin",
    itemTypeId: perishableType.id,
    stockCount: 45,
    lowStockThreshold: 12,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Blueberry Muffin"],
  });

  const croissantPreto = await createItemWithOptionalImage({
    name: "Butter Croissant",
    itemTypeId: perishableType.id,
    stockCount: 38,
    lowStockThreshold: 10,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Butter Croissant"],
  });

  // Food Supplies
  const serviettePreto = await createItemWithOptionalImage({
    name: "Serviettes (Napkins)",
    itemTypeId: foodSupplyType.id,
    stockCount: 500,
    lowStockThreshold: 100,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Serviettes (Napkins)"],
  });

  const paperPlatesPreto = await createItemWithOptionalImage({
    name: "Paper Plates",
    itemTypeId: foodSupplyType.id,
    stockCount: 300,
    lowStockThreshold: 75,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Paper Plates"],
  });

  const plasticCupsPreto = await createItemWithOptionalImage({
    name: "Plastic Cups",
    itemTypeId: foodSupplyType.id,
    stockCount: 400,
    lowStockThreshold: 100,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Plastic Cups"],
  });

  const plasticForkPreto = await createItemWithOptionalImage({
    name: "Plastic Forks",
    itemTypeId: foodSupplyType.id,
    stockCount: 350,
    lowStockThreshold: 80,
    officeId: pretoria.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Plastic Forks"],
  });

  const plasticKnifePreto = await createItemWithOptionalImage({
    name: "Plastic Knives",
    itemTypeId: foodSupplyType.id,
    stockCount: 320,
    lowStockThreshold: 80,
    officeId: pretoria.id,
    createdBy: seedUser.id,
  });

  const plasticSpoonPreto = await createItemWithOptionalImage({
    name: "Plastic Spoons",
    itemTypeId: foodSupplyType.id,
    stockCount: 380,
    lowStockThreshold: 90,
    officeId: pretoria.id,
    createdBy: seedUser.id,
  });

  const paperTowelsPreto = await createItemWithOptionalImage({
    name: "Paper Towels",
    itemTypeId: foodSupplyType.id,
    stockCount: 150,
    lowStockThreshold: 40,
    officeId: pretoria.id,
    createdBy: seedUser.id,
  });

  const stirrersPreto = await createItemWithOptionalImage({
    name: "Coffee Stirrers",
    itemTypeId: foodSupplyType.id,
    stockCount: 600,
    lowStockThreshold: 150,
    officeId: pretoria.id,
    createdBy: seedUser.id,
  });

  console.log("Creating items for Johannesburg...");

  await createItemWithOptionalImage({
    name: "Doritos Nacho Cheese",
    itemTypeId: snackType.id,
    stockCount: 95,
    lowStockThreshold: 22,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Doritos Nacho Cheese"],
  });

  await createItemWithOptionalImage({
    name: "Simba Chips",
    itemTypeId: snackType.id,
    stockCount: 110,
    lowStockThreshold: 25,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Simba Chips"],
  });

  await createItemWithOptionalImage({
    name: "Salted Peanuts",
    itemTypeId: snackType.id,
    stockCount: 85,
    lowStockThreshold: 20,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Salted Peanuts"],
  });

  await createItemWithOptionalImage({
    name: "Popcorn",
    itemTypeId: snackType.id,
    stockCount: 70,
    lowStockThreshold: 18,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Popcorn"],
  });

  await createItemWithOptionalImage({
    name: "Instant Noodles",
    itemTypeId: snackType.id,
    stockCount: 130,
    lowStockThreshold: 35,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Instant Noodles"],
  });

  await createItemWithOptionalImage({
    name: "Biltong",
    itemTypeId: snackType.id,
    stockCount: 60,
    lowStockThreshold: 15,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Biltong"],
  });

  // Beverages (Johannesburg)
  await createItemWithOptionalImage({
    name: "Coca-Cola",
    itemTypeId: beverageType.id,
    stockCount: 180,
    lowStockThreshold: 45,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Coca Cola"],
  });

  await createItemWithOptionalImage({
    name: "Coke Zero",
    itemTypeId: beverageType.id,
    stockCount: 140,
    lowStockThreshold: 35,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Coke Zero"],
  });

  await createItemWithOptionalImage({
    name: "Sprite",
    itemTypeId: beverageType.id,
    stockCount: 110,
    lowStockThreshold: 28,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Sprite"],
  });

  await createItemWithOptionalImage({
    name: "Still Water 500ml",
    itemTypeId: beverageType.id,
    stockCount: 220,
    lowStockThreshold: 55,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Still Water 500ml"],
  });

  await createItemWithOptionalImage({
    name: "Lipton Ice Tea",
    itemTypeId: beverageType.id,
    stockCount: 125,
    lowStockThreshold: 32,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Lipton Ice Tea"],
  });

  await createItemWithOptionalImage({
    name: "Red Bull",
    itemTypeId: beverageType.id,
    stockCount: 70,
    lowStockThreshold: 18,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Red Bull"],
  });

  // Candy (Johannesburg)
  await createItemWithOptionalImage({
    name: "KitKat",
    itemTypeId: candyType.id,
    stockCount: 100,
    lowStockThreshold: 22,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["KitKat"],
  });

  await createItemWithOptionalImage({
    name: "Snickers",
    itemTypeId: candyType.id,
    stockCount: 95,
    lowStockThreshold: 22,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Snickers"],
  });

  await createItemWithOptionalImage({
    name: "M&M's",
    itemTypeId: candyType.id,
    stockCount: 88,
    lowStockThreshold: 20,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["M&M's"],
  });

  // Perishables (Johannesburg)
  await createItemWithOptionalImage({
    name: "Chicken Mayo Sandwich",
    itemTypeId: perishableType.id,
    stockCount: 30,
    lowStockThreshold: 12,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Chicken Mayo Sandwich"],
  });

  await createItemWithOptionalImage({
    name: "Greek Yogurt",
    itemTypeId: perishableType.id,
    stockCount: 45,
    lowStockThreshold: 15,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Greek Yogurt"],
  });

  await createItemWithOptionalImage({
    name: "Blueberry Muffin",
    itemTypeId: perishableType.id,
    stockCount: 50,
    lowStockThreshold: 15,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Blueberry Muffin"],
  });

  // Food Supplies (Johannesburg)
  await createItemWithOptionalImage({
    name: "Serviettes (Napkins)",
    itemTypeId: foodSupplyType.id,
    stockCount: 600,
    lowStockThreshold: 120,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Serviettes (Napkins)"],
  });

  await createItemWithOptionalImage({
    name: "Paper Plates",
    itemTypeId: foodSupplyType.id,
    stockCount: 350,
    lowStockThreshold: 85,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Paper Plates"],
  });

  await createItemWithOptionalImage({
    name: "Plastic Cups",
    itemTypeId: foodSupplyType.id,
    stockCount: 450,
    lowStockThreshold: 110,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Plastic Cups"],
  });

  await createItemWithOptionalImage({
    name: "Plastic Forks",
    itemTypeId: foodSupplyType.id,
    stockCount: 380,
    lowStockThreshold: 90,
    officeId: johannesburg.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Plastic Forks"],
  });

  console.log("Creating items for Cape Town...");

  // Cape Town variations
  await createItemWithOptionalImage({
    name: "Lay's Potato Chips",
    itemTypeId: snackType.id,
    stockCount: 78,
    lowStockThreshold: 18,
    officeId: capeTown.id,
    createdBy: seedUser.id,
  });

  await createItemWithOptionalImage({
    name: "Salted Peanuts",
    itemTypeId: snackType.id,
    stockCount: 92,
    lowStockThreshold: 22,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Salted Peanuts"],
  });

  await createItemWithOptionalImage({
    name: "Astros",
    itemTypeId: snackType.id,
    stockCount: 88,
    lowStockThreshold: 20,
    officeId: capeTown.id,
    createdBy: seedUser.id,
  });

  await createItemWithOptionalImage({
    name: "Instant Noodles",
    itemTypeId: snackType.id,
    stockCount: 125,
    lowStockThreshold: 30,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Instant Noodles"],
  });

  await createItemWithOptionalImage({
    name: "Biltong",
    itemTypeId: snackType.id,
    stockCount: 55,
    lowStockThreshold: 12,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Biltong"],
  });

  await createItemWithOptionalImage({
    name: "Cashew Nuts",
    itemTypeId: snackType.id,
    stockCount: 65,
    lowStockThreshold: 15,
    officeId: capeTown.id,
    createdBy: seedUser.id,
  });

  // Beverages (Cape Town)
  await createItemWithOptionalImage({
    name: "Coca-Cola",
    itemTypeId: beverageType.id,
    stockCount: 165,
    lowStockThreshold: 42,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Coca Cola"],
  });

  await createItemWithOptionalImage({
    name: "Sprite",
    itemTypeId: beverageType.id,
    stockCount: 105,
    lowStockThreshold: 26,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Sprite"],
  });

  await createItemWithOptionalImage({
    name: "Fanta Orange",
    itemTypeId: beverageType.id,
    stockCount: 98,
    lowStockThreshold: 24,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Fanta Orange"],
  });

  await createItemWithOptionalImage({
    name: "Still Water 500ml",
    itemTypeId: beverageType.id,
    stockCount: 190,
    lowStockThreshold: 48,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Still Water 500ml"],
  });

  await createItemWithOptionalImage({
    name: "Apple Juice",
    itemTypeId: beverageType.id,
    stockCount: 82,
    lowStockThreshold: 20,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Apple Juice"],
  });

  await createItemWithOptionalImage({
    name: "Orange Juice",
    itemTypeId: beverageType.id,
    stockCount: 88,
    lowStockThreshold: 22,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Orange Juice"],
  });

  // Candy (Cape Town)
  await createItemWithOptionalImage({
    name: "KitKat",
    itemTypeId: candyType.id,
    stockCount: 82,
    lowStockThreshold: 18,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["KitKat"],
  });

  await createItemWithOptionalImage({
    name: "Mars Bar",
    itemTypeId: candyType.id,
    stockCount: 78,
    lowStockThreshold: 18,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Mars Bar"],
  });

  await createItemWithOptionalImage({
    name: "Twix",
    itemTypeId: candyType.id,
    stockCount: 72,
    lowStockThreshold: 16,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Twix"],
  });

  await createItemWithOptionalImage({
    name: "Skittles",
    itemTypeId: candyType.id,
    stockCount: 68,
    lowStockThreshold: 15,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Skittles"],
  });

  // Perishables (Cape Town)
  await createItemWithOptionalImage({
    name: "Ham & Cheese Sandwich",
    itemTypeId: perishableType.id,
    stockCount: 28,
    lowStockThreshold: 10,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Ham & Cheese Sandwich"],
  });

  await createItemWithOptionalImage({
    name: "Veggie Wrap",
    itemTypeId: perishableType.id,
    stockCount: 22,
    lowStockThreshold: 8,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Veggie Wrap"],
  });

  await createItemWithOptionalImage({
    name: "Greek Yogurt",
    itemTypeId: perishableType.id,
    stockCount: 42,
    lowStockThreshold: 12,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Greek Yogurt"],
  });

  await createItemWithOptionalImage({
    name: "Mixed Fruit Cup",
    itemTypeId: perishableType.id,
    stockCount: 38,
    lowStockThreshold: 10,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Mixed Fruit Cup"],
  });

  // Food Supplies (Cape Town)
  await createItemWithOptionalImage({
    name: "Serviettes (Napkins)",
    itemTypeId: foodSupplyType.id,
    stockCount: 550,
    lowStockThreshold: 110,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Serviettes (Napkins)"],
  });

  await createItemWithOptionalImage({
    name: "Paper Plates",
    itemTypeId: foodSupplyType.id,
    stockCount: 320,
    lowStockThreshold: 80,
    officeId: capeTown.id,
    createdBy: seedUser.id,
    imagePath: ITEM_IMAGES["Paper Plates"],
  });

  await createItemWithOptionalImage({
    name: "Plastic Cups",
    itemTypeId: foodSupplyType.id,
    stockCount: 420,
    lowStockThreshold: 105,
    officeId: capeTown.id,
    createdBy: seedUser.id,
  });

  await createItemWithOptionalImage({
    name: "Paper Towels",
    itemTypeId: foodSupplyType.id,
    stockCount: 160,
    lowStockThreshold: 42,
    officeId: capeTown.id,
    createdBy: seedUser.id,
  });

  console.log("Creating item attributes...");

  // Snack attributes (Pretoria examples)
  await prisma.itemAttribute.create({
    data: { itemId: peanutsPreto.id, itemTypeAttributeId: snackBrandAttr.id, value: "Simba" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: peanutsPreto.id, itemTypeAttributeId: snackWeightAttr.id, value: "100" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: peanutsPreto.id, itemTypeAttributeId: snackIsPerishableAttr.id, value: "false" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: astrosPreto.id, itemTypeAttributeId: snackBrandAttr.id, value: "Nestle" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: astrosPreto.id, itemTypeAttributeId: snackWeightAttr.id, value: "30" },
  });

  // Beverage attributes (Pretoria examples)
  await prisma.itemAttribute.create({
    data: { itemId: cokePreto.id, itemTypeAttributeId: beverageBrandAttr.id, value: "Coca-Cola" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: cokePreto.id, itemTypeAttributeId: beverageVolumeAttr.id, value: "330" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: waterPreto.id, itemTypeAttributeId: beverageBrandAttr.id, value: "Bonaqua" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: waterPreto.id, itemTypeAttributeId: beverageVolumeAttr.id, value: "500" },
  });

  // Candy attributes (Pretoria examples)
  await prisma.itemAttribute.create({
    data: { itemId: kitkatPreto.id, itemTypeAttributeId: candyBrandAttr.id, value: "Nestle" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: kitkatPreto.id, itemTypeAttributeId: candyWeightAttr.id, value: "45" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: kitkatPreto.id, itemTypeAttributeId: candyFlavorAttr.id, value: "Milk Chocolate" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: snickersPreto.id, itemTypeAttributeId: candyBrandAttr.id, value: "Mars" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: snickersPreto.id, itemTypeAttributeId: candyWeightAttr.id, value: "50" },
  });

  // Perishable attributes (Pretoria examples)
  await prisma.itemAttribute.create({
    data: { itemId: sandwichChickenPreto.id, itemTypeAttributeId: perishableBrandAttr.id, value: "Woolworths" },
  });
  await prisma.itemAttribute.create({
    data: {
      itemId: sandwichChickenPreto.id,
      itemTypeAttributeId: perishableExpiryAttr.id,
      value: new Date("2026-01-12").toISOString(),
    },
  });
  await prisma.itemAttribute.create({
    data: { itemId: sandwichChickenPreto.id, itemTypeAttributeId: perishableWeightAttr.id, value: "250" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: yogurtPreto.id, itemTypeAttributeId: perishableBrandAttr.id, value: "Danone" },
  });
  await prisma.itemAttribute.create({
    data: {
      itemId: yogurtPreto.id,
      itemTypeAttributeId: perishableExpiryAttr.id,
      value: new Date("2026-01-20").toISOString(),
    },
  });

  // Food Supply attributes (Pretoria examples)
  await prisma.itemAttribute.create({
    data: { itemId: serviettePreto.id, itemTypeAttributeId: foodSupplyBrandAttr.id, value: "Royale" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: serviettePreto.id, itemTypeAttributeId: foodSupplyQuantityAttr.id, value: "100" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: serviettePreto.id, itemTypeAttributeId: foodSupplyMaterialAttr.id, value: "Paper" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: paperPlatesPreto.id, itemTypeAttributeId: foodSupplyBrandAttr.id, value: "Lifestyle" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: paperPlatesPreto.id, itemTypeAttributeId: foodSupplyQuantityAttr.id, value: "50" },
  });
  await prisma.itemAttribute.create({
    data: { itemId: plasticCupsPreto.id, itemTypeAttributeId: foodSupplyMaterialAttr.id, value: "Plastic" },
  });

  console.log("Creating tasks...");
  
  // Delivery Task 1: Fresh Produce Delivery
  const freshProduceDelivery = await prisma.task.create({
    data: {
      name: "Fresh Produce Delivery from Fresh Produce Suppliers",
      description: "Weekly delivery of fresh fruits and vegetables for staff meals",
      priorityId: priorityNormal.id,
      typeId: typeDelivery.id,
      startDate: new Date("2026-01-15T08:00:00Z"),
      supplierId: supplier1.id,
      createdBy: seedUser.id,
      officeId: pretoria.id,
    },
  });

  // Delivery Task 2: Office Supplies Delivery
  const officeSuppliesDelivery = await prisma.task.create({
    data: {
      name: "Office Supplies Delivery from Office Supplies Co",
      description: "Monthly replenishment of stationery and office equipment",
      priorityId: priorityNormal.id,
      typeId: typeDelivery.id,
      startDate: new Date("2026-01-16T10:00:00Z"),
      supplierId: supplier2.id,
      createdBy: seedUser.id,
      officeId: johannesburg.id,
    },
  });

  // Delivery Task 3: Urgent Tech Equipment
  const techEquipmentDelivery = await prisma.task.create({
    data: {
      name: "Urgent: Tech Equipment Delivery from Tech Solutions SA",
      description: "Emergency delivery of IT equipment and accessories",
      priorityId: priorityUrgent.id,
      typeId: typeDelivery.id,
      startDate: new Date("2026-01-14T14:00:00Z"),
      supplierId: supplier3.id,
      createdBy: seedUser.id,
      officeId: capeTown.id,
    },
  });

  console.log("Creating delivery contents...");

  await prisma.deliveryContent.createMany({
    data: [
      { taskId: freshProduceDelivery.id, itemId: sandwichChickenPreto.id, plannedQuantity: 15, createdBy: seedUser.id, status: "PENDING" },
      { taskId: freshProduceDelivery.id, itemId: yogurtPreto.id, plannedQuantity: 20, createdBy: seedUser.id, status: "PENDING" },
      { taskId: freshProduceDelivery.id, itemId: fruitCupPreto.id, plannedQuantity: 18, createdBy: seedUser.id, status: "PENDING" },
      { taskId: freshProduceDelivery.id, itemId: muffinBlueberryPreto.id, plannedQuantity: 25, createdBy: seedUser.id, status: "PENDING" },
      { taskId: officeSuppliesDelivery.id, itemId: serviettePreto.id, plannedQuantity: 200, createdBy: seedUser.id, status: "PENDING" },
      { taskId: officeSuppliesDelivery.id, itemId: paperPlatesPreto.id, plannedQuantity: 150, createdBy: seedUser.id, status: "PENDING" },
      { taskId: officeSuppliesDelivery.id, itemId: plasticCupsPreto.id, plannedQuantity: 300, createdBy: seedUser.id, status: "PENDING" },
      { taskId: officeSuppliesDelivery.id, itemId: paperTowelsPreto.id, plannedQuantity: 100, createdBy: seedUser.id, status: "PENDING" },
      { taskId: techEquipmentDelivery.id, itemId: cokePreto.id, plannedQuantity: 80, createdBy: seedUser.id, status: "PENDING" },
      { taskId: techEquipmentDelivery.id, itemId: spritePreto.id, plannedQuantity: 60, createdBy: seedUser.id, status: "PENDING" },
      { taskId: techEquipmentDelivery.id, itemId: waterPreto.id, plannedQuantity: 120, createdBy: seedUser.id, status: "PENDING" },
    ],
  });

  console.log("Creating stock movements...");
  await prisma.stockMovement.create({
    data: {
      itemId: peanutsPreto.id,
      movementTypeId: movementNewItem.id,
      quantity: 100,
      userId: seedUser.id,
      createdBy: seedUser.id,
      officeId: pretoria.id,
    },
  });

  await prisma.stockMovement.create({
    data: {
      itemId: cokePreto.id,
      movementTypeId: movementReplenishment.id,
      quantity: 50,
      notes: "Weekly replenishment",
      userId: seedUser.id,
      createdBy: seedUser.id,
      officeId: pretoria.id,
    },
  });

  await prisma.stockMovement.create({
    data: {
      itemId: astrosPreto.id,
      movementTypeId: movementWithdrawal.id,
      quantity: 20,
      userId: seedUser.id,
      createdBy: seedUser.id,
      officeId: pretoria.id,
    },
  });

  await prisma.stockMovement.create({
    data: {
      itemId: noodlesPreto.id,
      movementTypeId: movementReturn.id,
      quantity: 5,
      notes: "Damaged items returned",
      userId: seedUser.id,
      createdBy: seedUser.id,
      officeId: pretoria.id,
    },
  });

  console.log("\n\tSeed completed successfully!");
  console.log("\nSummary:");
  console.log("\tOffices: 3 (Pretoria, Johannesburg, Cape Town)");
  console.log("\tItems: ~100+ total across all offices");
  console.log("\t  - Pretoria: ~40 items (snacks, beverages, candy, perishables, food supplies)");
  console.log("\t  - Johannesburg: ~25 items");
  console.log("\t  - Cape Town: ~24 items");
  console.log("\tUsers: 1 (Procurer)");
  console.log("\tUser Types: 4 (PENDING, PROCURER, PACKER, USER_MANAGER)");
  console.log("\tTask Priorities: 2 (NORMAL, URGENT)");
  console.log("\tMovement Types: 4 (WITHDRAWAL, RETURN, REPLENISHMENT, NEW_ITEM)");
  console.log("\tAttribute Data Types: 5 (TEXT, NUMBER, DATE, BOOLEAN, LOOKUP)");
  console.log("\tItem Types: 5 (Snack, Beverage, Candy & Chocolate, Perishable Food, Food Supply)");
  console.log("\tItem Type Attributes: 14 (various attributes for each item type)");
  console.log("\tItem Attributes: 20+ (sample attributes for Pretoria items)");
  console.log("\tTasks: 3 (Fresh Produce Delivery, Office Supplies Delivery, Tech Equipment Delivery)");
  console.log("\tDelivery Contents: 11 (4 items in Fresh Produce, 4 in Office Supplies, 3 in Tech Equipment)");
  console.log("\tStock Movements: 4");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });