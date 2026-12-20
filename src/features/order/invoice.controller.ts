import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { getAuthenticatedUser } from "../../auth/roles.ts";
import { createPaidOrderInvoice } from "./invoice.service.ts";

export const getBuyerInvoice = asyncRoute(async (request, response) => {
  const orderId = request.params.id;
  if (typeof orderId !== "string") throw new HttpError(404, "Paid order not found.");
  const user = getAuthenticatedUser(request);
  const invoice = await createPaidOrderInvoice(orderId, user.email);
  response
    .status(200)
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="krishihaat-invoice-${orderId}.pdf"`,
      "Cache-Control": "private, no-store",
    })
    .send(invoice);
});
