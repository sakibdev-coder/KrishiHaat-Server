import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import mongoose from "mongoose";
import { HttpError } from "../../common/errors.ts";
import { Order } from "./order.model.ts";

function pdfText(value: string) {
  return value.normalize("NFKD").replace(/[^\x20-\x7E]/g, "?");
}

export async function createPaidOrderInvoice(orderId: string, buyerEmail: string) {
  if (!mongoose.isValidObjectId(orderId)) throw new HttpError(404, "Paid order not found.");
  const order = await Order.findOne({
    _id: orderId,
    buyerEmail: buyerEmail.toLowerCase(),
    paymentStatus: "paid",
  }).lean();
  if (!order?.tranId) throw new HttpError(404, "Paid order not found.");

  const document = await PDFDocument.create();
  document.setTitle(`KrishiHaat invoice ${order.tranId}`);
  document.setAuthor("KrishiHaat");
  const page = document.addPage([595.28, 841.89]);
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const green = rgb(0.13, 0.28, 0.2);
  const ink = rgb(0.2, 0.23, 0.19);
  const muted = rgb(0.43, 0.48, 0.42);

  page.drawText("KRISHIHAAT", { x: 52, y: 775, size: 21, font: bold, color: green });
  page.drawText("PAID ORDER INVOICE", { x: 52, y: 746, size: 10, font: bold, color: muted });
  page.drawText(`Transaction: ${pdfText(order.tranId)}`, { x: 52, y: 709, size: 10, font: regular, color: ink });
  page.drawText(`Order: ${pdfText(String(order._id))}`, { x: 52, y: 691, size: 10, font: regular, color: ink });
  page.drawText(`Date: ${order.createdAt.toISOString().slice(0, 10)}`, { x: 52, y: 673, size: 10, font: regular, color: ink });

  page.drawLine({ start: { x: 52, y: 650 }, end: { x: 543, y: 650 }, thickness: 1, color: rgb(0.84, 0.87, 0.82) });
  const details = [
    ["Buyer", order.buyerName],
    ["Email", order.buyerEmail],
    ["Harvest", order.batchTitle],
    ["Crop", order.cropName],
    ["Farm", order.farmName],
    ["Delivery district", order.deliveryDistrict],
    ["Quantity", `${order.quantityKg} kg`],
    ["Price per kg", `BDT ${order.pricePerKg.toFixed(2)}`],
    ["Delivery charge", `BDT ${order.deliveryCharge.toFixed(2)}`],
  ];
  details.forEach(([label, value], index) => {
    const y = 620 - index * 29;
    page.drawText(label, { x: 52, y, size: 10, font: regular, color: muted });
    page.drawText(pdfText(value), { x: 210, y, size: 10, font: regular, color: ink, maxWidth: 330 });
  });
  page.drawLine({ start: { x: 52, y: 344 }, end: { x: 543, y: 344 }, thickness: 1, color: rgb(0.84, 0.87, 0.82) });
  page.drawText("TOTAL PAID", { x: 52, y: 315, size: 10, font: bold, color: green });
  page.drawText(`BDT ${order.totalAmount.toFixed(2)}`, { x: 400, y: 312, size: 15, font: bold, color: green });
  page.drawText("Thank you for supporting Bangladesh's farming communities.", {
    x: 52, y: 260, size: 10, font: regular, color: muted,
  });

  return Buffer.from(await document.save());
}
