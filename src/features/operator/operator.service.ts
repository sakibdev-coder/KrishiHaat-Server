import { HttpError } from "../../common/errors.ts";
import { OperatorApplication } from "./operator-application.model.ts";

type ApplicationInput = {
  userId: string;
  email: string;
  cooperativeName: string;
  district: string;
  phone: string;
  note: string;
};

export async function createOperatorApplication(input: ApplicationInput) {
  const existing = await OperatorApplication.findOne({ userId: input.userId });
  if (existing) {
    if (existing.status === "pending") throw new HttpError(409, "Your operator application is already under review.");
    if (existing.status === "verified") throw new HttpError(409, "This account is already a verified operator.");
    const updated = await OperatorApplication.findOneAndUpdate(
      { _id: existing._id, status: "rejected" },
      { $set: { ...input, status: "pending" } },
      { new: true, runValidators: true },
    );
    if (!updated) throw new HttpError(409, "Your operator application changed while it was being submitted.");
    return updated;
  }
  return OperatorApplication.create(input);
}

export async function listPendingOperatorApplications() {
  return OperatorApplication.find({ status: "pending" }).sort({ createdAt: 1 }).lean();
}
