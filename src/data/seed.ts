import type { Db } from "mongodb";
import type { BatchRecord } from "../features/batch/batch.model.ts";
import { Batch } from "../features/batch/batch.model.ts";
import type { CropRecord } from "../features/crop/crop.model.ts";
import { Crop } from "../features/crop/crop.model.ts";
import { Order } from "../features/order/order.model.ts";
import { Payment } from "../features/payment/payment.model.ts";

function relativeDate(offsetDays: number) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date;
}

export const sampleOperators = [
  {
    name: "Rahim Uddin",
    email: "sonar-bangla@example.test",
    farmName: "Sonar Bangla Growers",
    district: "Chapainawabganj",
    isVerified: true,
  },
  {
    name: "Nasima Begum",
    email: "padma-orchard@example.test",
    farmName: "Padma Orchard Collective",
    district: "Rajshahi",
    isVerified: true,
  },
];

const cropImages = {
  himsagar: "https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=1200&q=80",
  gopalbhog: "https://images.unsplash.com/photo-1601493700631-2b16ec4b4716?auto=format&fit=crop&w=1200&q=80",
  lychee: "https://images.unsplash.com/photo-1628258334105-2a0b3d6efee1?auto=format&fit=crop&w=1200&q=80",
  rice: "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=1200&q=80",
  honey: "https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=1200&q=80",
  fish: "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=1200&q=80",
  papaya: "https://images.unsplash.com/photo-1517282009859-f000ec3b26fe?auto=format&fit=crop&w=1200&q=80",
  turmeric: "https://images.unsplash.com/photo-1615485500704-8e990f9900f7?auto=format&fit=crop&w=1200&q=80",
};

export const sampleCrops: CropRecord[] = [
  { name: "Himsagar Mango", category: "Fruit", image: cropImages.himsagar, season: "May to June", description: "Sweet, fibreless mango grown in the orchards of north-west Bangladesh.", isActive: true },
  { name: "Gopalbhog Mango", category: "Fruit", image: cropImages.gopalbhog, season: "May", description: "Fragrant early-season mango from family-run orchards.", isActive: true },
  { name: "Bombai Lychee", category: "Fruit", image: cropImages.lychee, season: "June", description: "Juicy lychees grown in the orchards of Dinajpur.", isActive: true },
  { name: "Chinigura Aromatic Rice", category: "Rice & Grain", image: cropImages.rice, season: "January", description: "Small-grain aromatic rice, harvested and naturally sun-dried.", isActive: true },
  { name: "Sundarbans Wildflower Honey", category: "Honey & Dairy", image: cropImages.honey, season: "February", description: "Raw, floral honey gathered by a local beekeeping cooperative.", isActive: true },
  { name: "Rupchanda River Fish", category: "Fish", image: cropImages.fish, season: "January", description: "Responsibly caught from the Meghna, delivered fresh to order.", isActive: true },
  { name: "Green Papaya", category: "Vegetable", image: cropImages.papaya, season: "Year-round", description: "Tender green papaya grown by smallholder vegetable farmers.", isActive: true },
  { name: "Deshi Turmeric", category: "Spice", image: cropImages.turmeric, season: "December to January", description: "Sun-cured local turmeric with a rich colour and aroma.", isActive: true },
];

export const sampleBatches: Array<Omit<BatchRecord, "cropId"> & { seedCropName: string }> = [
  {
    seedCropName: "Himsagar Mango",
    cropName: "Himsagar Mango",
    title: "Rajshahi Himsagar Mango, early harvest",
    category: "Fruit",
    image: cropImages.himsagar,
    district: "Chapainawabganj",
    harvestDate: relativeDate(150),
    pricePerKg: 120,
    totalKg: 680,
    availableKg: 680,
    minOrderKg: 2,
    operatorName: "Rahim Uddin",
    operatorEmail: "sonar-bangla@example.test",
    farmName: "Sonar Bangla Growers",
    description: "Sun-ripened, fibreless Himsagar picked at just the right moment.",
  },
  {
    seedCropName: "Gopalbhog Mango",
    cropName: "Gopalbhog Mango",
    title: "Rajshahi Gopalbhog Mango from family orchards",
    category: "Fruit",
    image: cropImages.gopalbhog,
    district: "Rajshahi",
    harvestDate: relativeDate(143),
    pricePerKg: 95,
    totalKg: 420,
    availableKg: 420,
    minOrderKg: 2,
    operatorName: "Nasima Begum",
    operatorEmail: "padma-orchard@example.test",
    farmName: "Padma Orchard Collective",
    description: "A fragrant early-season mango from family-run orchards.",
  },
  {
    seedCropName: "Bombai Lychee",
    cropName: "Bombai Lychee",
    title: "Dinajpur Bombai Lychee, picked fresh",
    category: "Fruit",
    image: cropImages.lychee,
    district: "Dinajpur",
    harvestDate: relativeDate(160),
    pricePerKg: 180,
    totalKg: 350,
    availableKg: 350,
    minOrderKg: 1,
    operatorName: "Rahim Uddin",
    operatorEmail: "sonar-bangla@example.test",
    farmName: "Dinajpur Fruit Farmers",
    description: "Juicy, rosy lychees grown in the orchards of Dinajpur.",
  },
  {
    seedCropName: "Chinigura Aromatic Rice",
    cropName: "Chinigura Aromatic Rice",
    title: "Naogaon Chinigura aromatic rice harvest",
    category: "Rice & Grain",
    image: cropImages.rice,
    district: "Naogaon",
    harvestDate: relativeDate(26),
    pricePerKg: 110,
    totalKg: 900,
    availableKg: 900,
    minOrderKg: 5,
    operatorName: "Nasima Begum",
    operatorEmail: "padma-orchard@example.test",
    farmName: "Uttam Krishi Samity",
    description: "Small-grain aromatic rice, harvested and naturally sun-dried.",
  },
  {
    seedCropName: "Sundarbans Wildflower Honey",
    cropName: "Sundarbans Wildflower Honey",
    title: "Satkhira Sundarbans wildflower honey",
    category: "Honey & Dairy",
    image: cropImages.honey,
    district: "Satkhira",
    harvestDate: relativeDate(44),
    pricePerKg: 650,
    totalKg: 160,
    availableKg: 160,
    minOrderKg: 1,
    operatorName: "Rahim Uddin",
    operatorEmail: "sonar-bangla@example.test",
    farmName: "Moubon Beekeepers",
    description: "Raw, floral honey gathered by a local beekeeping cooperative.",
  },
  {
    seedCropName: "Rupchanda River Fish",
    cropName: "Rupchanda River Fish",
    title: "Fresh Rupchanda from the Meghna River",
    category: "Fish",
    image: cropImages.fish,
    district: "Chandpur",
    harvestDate: relativeDate(32),
    pricePerKg: 420,
    totalKg: 75,
    availableKg: 75,
    minOrderKg: 1,
    operatorName: "Nasima Begum",
    operatorEmail: "padma-orchard@example.test",
    farmName: "Meghna Fisher Cooperative",
    description: "Responsibly caught from the Meghna, delivered fresh to order.",
  },
  {
    seedCropName: "Green Papaya",
    cropName: "Green Papaya",
    title: "Bogura green papaya, sold out for this harvest",
    category: "Vegetable",
    image: cropImages.papaya,
    district: "Bogura",
    harvestDate: relativeDate(18),
    pricePerKg: 55,
    totalKg: 120,
    availableKg: 0,
    minOrderKg: 2,
    operatorName: "Rahim Uddin",
    operatorEmail: "sonar-bangla@example.test",
    farmName: "Sonar Bangla Growers",
    description: "Fresh green papaya from a carefully tended smallholder plot.",
  },
  {
    seedCropName: "Deshi Turmeric",
    cropName: "Deshi Turmeric",
    title: "Bogura deshi turmeric, delivered to the depot",
    category: "Spice",
    image: cropImages.turmeric,
    district: "Bogura",
    harvestDate: relativeDate(-10),
    pricePerKg: 140,
    totalKg: 90,
    availableKg: 70,
    minOrderKg: 2,
    deliveryCharge: 80,
    status: "dispatched",
    operatorName: "Nasima Begum",
    operatorEmail: "padma-orchard@example.test",
    farmName: "Padma Orchard Collective",
    description: "Sun-cured turmeric from the winter harvest, packed for local delivery.",
  },
  {
    seedCropName: "Green Papaya",
    cropName: "Green Papaya",
    title: "Rajshahi green papaya, harvest complete",
    category: "Vegetable",
    image: cropImages.papaya,
    district: "Rajshahi",
    harvestDate: relativeDate(-5),
    pricePerKg: 50,
    totalKg: 60,
    availableKg: 50,
    minOrderKg: 2,
    deliveryCharge: 50,
    status: "delivered",
    operatorName: "Rahim Uddin",
    operatorEmail: "sonar-bangla@example.test",
    farmName: "Sonar Bangla Growers",
    description: "A completed papaya harvest delivered to homes in Rajshahi.",
  },
  {
    seedCropName: "Deshi Turmeric",
    cropName: "Deshi Turmeric",
    title: "Naogaon deshi turmeric, pre-order open",
    category: "Spice",
    image: cropImages.turmeric,
    district: "Naogaon",
    harvestDate: relativeDate(35),
    pricePerKg: 150,
    totalKg: 100,
    availableKg: 88,
    minOrderKg: 2,
    deliveryCharge: 60,
    operatorName: "Nasima Begum",
    operatorEmail: "padma-orchard@example.test",
    farmName: "Padma Orchard Collective",
    description: "A fragrant winter turmeric harvest, freshly planted by the cooperative.",
  },
];

export const samplePaidOrders = [
  {
    batchTitle: "Bogura deshi turmeric, delivered to the depot",
    tranId: "kh-seed-turmeric-001",
    buyerName: "Ayesha Rahman",
    buyerEmail: "ayesha.rahman@example.test",
    buyerPhone: "01700000001",
    deliveryDistrict: "Dhaka",
    deliveryAddress: "Dhanmondi, Dhaka",
    quantityKg: 20,
    status: "dispatched" as const,
  },
  {
    batchTitle: "Rajshahi green papaya, harvest complete",
    tranId: "kh-seed-papaya-002",
    buyerName: "Farhan Ahmed",
    buyerEmail: "farhan.ahmed@example.test",
    buyerPhone: "01700000002",
    deliveryDistrict: "Rajshahi",
    deliveryAddress: "Boalia, Rajshahi",
    quantityKg: 10,
    status: "delivered" as const,
  },
  {
    batchTitle: "Bogura green papaya, sold out for this harvest",
    tranId: "kh-seed-papaya-soldout-004",
    buyerName: "Nusrat Jahan",
    buyerEmail: "nusrat.jahan@example.test",
    buyerPhone: "01700000003",
    deliveryDistrict: "Dhaka",
    deliveryAddress: "Uttara, Dhaka",
    quantityKg: 120,
    status: "confirmed" as const,
  },
  {
    batchTitle: "Naogaon deshi turmeric, pre-order open",
    tranId: "kh-seed-turmeric-003",
    buyerName: "Nusrat Jahan",
    buyerEmail: "nusrat.jahan@example.test",
    buyerPhone: "01700000003",
    deliveryDistrict: "Dhaka",
    deliveryAddress: "Uttara, Dhaka",
    quantityKg: 12,
    status: "confirmed" as const,
  },
];

export async function seedMarketplaceData(database: Db) {
  await Promise.all(sampleCrops.map((crop) =>
    Crop.updateOne({ name: crop.name }, { $set: crop }, { upsert: true }),
  ));

  const now = new Date();
  const users = database.collection("user");
  await Promise.all(sampleOperators.map((operator) =>
    users.updateOne(
      { email: operator.email },
      {
        $set: {
          name: operator.name,
          emailVerified: true,
          role: "operator",
          farmName: operator.farmName,
          district: operator.district,
          isVerified: true,
          updatedAt: now,
        },
        $setOnInsert: { image: "", createdAt: now },
      },
      { upsert: true },
    ),
  ));

  for (const { seedCropName, ...batch } of sampleBatches) {
    const crop = await Crop.findOne({ name: seedCropName }).select("_id").lean();
    if (!crop) throw new Error(`Could not find seed crop "${seedCropName}".`);
    const { operatorName, operatorEmail, farmName, deliveryCharge, image, ...batchDetails } = batch;
    await Batch.findOneAndUpdate(
      { title: batch.title },
      {
        $set: {
          operatorName,
          operatorEmail,
          farmName,
          image,
          deliveryCharge: deliveryCharge ?? 80,
        },
        $setOnInsert: { ...batchDetails, cropId: crop._id },
      },
      { upsert: true, new: true },
    );
  }

  for (const seedOrder of samplePaidOrders) {
    const batch = await Batch.findOne({ title: seedOrder.batchTitle });
    if (!batch) throw new Error(`Could not find seed batch "${seedOrder.batchTitle}".`);
    const deliveryCharge = batch.deliveryCharge ?? 0;
    const totalAmount = Math.round((seedOrder.quantityKg * batch.pricePerKg + deliveryCharge) * 100) / 100;
    const order = await Order.findOneAndUpdate(
      { tranId: seedOrder.tranId },
      {
        $setOnInsert: {
          batchId: batch._id,
          batchTitle: batch.title,
          cropName: batch.cropName,
          image: batch.image,
          harvestDate: batch.harvestDate,
          operatorEmail: batch.operatorEmail,
          farmName: batch.farmName,
          buyerName: seedOrder.buyerName,
          buyerEmail: seedOrder.buyerEmail,
          buyerPhone: seedOrder.buyerPhone,
          deliveryDistrict: seedOrder.deliveryDistrict,
          deliveryAddress: seedOrder.deliveryAddress,
          quantityKg: seedOrder.quantityKg,
          pricePerKg: batch.pricePerKg,
          deliveryCharge,
          totalAmount,
          status: seedOrder.status,
          paymentStatus: "paid",
          tranId: seedOrder.tranId,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    if (!order) throw new Error(`Could not create seed order "${seedOrder.tranId}".`);
    await Payment.updateOne(
      { tranId: seedOrder.tranId },
      {
        $setOnInsert: {
          orderId: order._id,
          batchId: batch._id,
          tranId: seedOrder.tranId,
          valId: `seed-validation-${seedOrder.tranId}`,
          amount: totalAmount,
          currency: "BDT",
          status: "VALID",
          buyerEmail: seedOrder.buyerEmail,
          operatorEmail: batch.operatorEmail,
          cropName: batch.cropName,
        },
      },
      { upsert: true },
    );
  }
}
