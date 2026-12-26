import type { Db } from "mongodb";
import type { AuthInstance } from "../auth/auth.ts";

export const demoAccounts = [
  {
    name: "KrishiHaat Admin",
    email: "admin@krishihaat.com",
    password: "KrishiHaatAdmin1",
    role: "admin" as const,
    phone: "01700000000",
    district: "Dhaka",
    address: "Farmgate, Dhaka",
  },
  {
    name: "Rahim Uddin",
    email: "sonar-bangla@example.test",
    password: "OperatorHarvest1",
    role: "operator" as const,
    farmName: "Sonar Bangla Growers",
    phone: "01711111111",
    district: "Chapainawabganj",
    address: "Shibganj, Chapainawabganj",
    isVerified: true,
  },
  {
    name: "Nasima Begum",
    email: "padma-orchard@example.test",
    password: "OperatorHarvest1",
    role: "operator" as const,
    farmName: "Padma Orchard Collective",
    phone: "01722222222",
    district: "Rajshahi",
    address: "Paba, Rajshahi",
    isVerified: true,
  },
  {
    name: "Ayesha Rahman",
    email: "ayesha.rahman@example.test",
    password: "BuyerHarvest1",
    role: "user" as const,
    phone: "01700000001",
    district: "Dhaka",
    address: "Dhanmondi, Dhaka",
  },
];

async function hasPasswordAccount(database: Db, userId: unknown) {
  const accounts = database.collection("account");
  return Boolean(await accounts.findOne({
    $or: [
      { userId },
      { userId: String(userId) },
    ],
    providerId: "credential",
  }));
}

export async function seedDemoAccounts(auth: AuthInstance, database: Db) {
  const users = database.collection("user");

  for (const account of demoAccounts) {
    const email = account.email.toLowerCase();
    let user = await users.findOne({ email });
    const userId = user?.id ?? user?._id;
    const canSignIn = userId ? await hasPasswordAccount(database, userId) : false;

    if (user && !canSignIn) {
      await database.collection("account").deleteMany({
        $or: [{ userId }, { userId: String(userId) }],
      });
      await users.deleteOne({ _id: user._id });
      user = null;
    }

    if (!user) {
      await auth.api.signUpEmail({
        body: {
          email,
          password: account.password,
          name: account.name,
          role: account.role === "admin" ? "user" : account.role,
          phone: account.phone,
          district: account.district,
          address: account.address,
          ...(account.farmName ? { farmName: account.farmName } : {}),
        },
      });
    }

    await users.updateOne(
      { email },
      {
        $set: {
          name: account.name,
          role: account.role,
          phone: account.phone,
          district: account.district,
          address: account.address,
          emailVerified: true,
          isVerified: account.role === "operator" ? account.isVerified === true : false,
          ...(account.farmName ? { farmName: account.farmName } : {}),
        },
      },
    );
  }
}
