import { Request, Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import prisma from "../lib/prisma";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { loginTypes, registerTypes, transactionTypes } from "../types/types";

const route = Router();

interface requestExtended extends Request {
  userId: string;
  orgId: string;
}

// auth-routes

route.post("/auth/register", async (req, res) => {
  const inputs = registerTypes.safeParse(req.body);
  try {
    if (!inputs.success) {
      return res.status(400).json({
        message: "invalid inputs pls enter valid creentials",
      });
    }

    const { email, password, username } = inputs.data;

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: { email, password: hashedPassword },
    });

    const org = await prisma.organization.create({
      data: { name: `${username}-org`, userId: user.id },
    });

    const token = jwt.sign(
      { userId: user.id, orgId: org.id },
      process.env.JWT_SECRET as string,
      { expiresIn: "7d" }
    );

    res.status(201).json({
      message: "user registered",
      token: token,
      user_id: user.id,
    });
  } catch (error) {
    console.log("error in user registration", error);
    res.status(500).json({
      message: "server error",
    });
  }
});

route.post("/auth/login", async (req, res) => {
  const inputs = loginTypes.safeParse(req.body);
  try {
    if (!inputs.success) {
      return res.status(400).json({
        message: "invalid inputs",
      });
    }

    const { email, password } = inputs.data;

    const findUser = await prisma.user.findFirst({ where: { email } });

    if (!findUser) {
      return res.status(404).json({
        messgae: "pls register user first",
      });
    }

    const checkPassword = await bcrypt.compare(password, findUser.password);

    if (!checkPassword) {
      return res.status(401).json({
        message: "invalid credentials",
      });
    }

    const findOrg = await prisma.organization.findFirst({
      where: { userId: findUser.id },
    });

    const token = jwt.sign(
      { userId: findUser.id, orgId: findOrg?.id },
      process.env.JWT_SECRET as string,
      { expiresIn: "7d" }
    );

    res.status(200).json({
      message: "signin successful",
      token: token,
    });
  } catch (error) {
    console.log("error in user login ", error);
    res.status(500).json({
      message: "server error",
    });
  }
});

// transaction routes
route.post("/transactions/extract", authMiddleware as any, async (req, res) => {
  try {
    const { userId, orgId } = req as requestExtended;

    // 1️⃣ Validate input
    if (!req.body || typeof req.body.text !== "string") {
      return res.status(400).json({ message: "text is required" });
    }

    const rawText = req.body.text.trim();

    // Normalize ONCE (for detection only)
    const normalized = rawText
      .toLowerCase()
      .replace(/\r?\n/g, " ")
      .replace(/→/g, " ")
      .replace(/,/g, "")
      .replace(/\s+/g, " ")
      .trim();

    /* =========================
       2️⃣ AMOUNT (MANDATORY)
       ========================= */

    const labeledAmount = rawText.match(/amount[:\s]*(-?\d+(\.\d{1,2})?)/i);
    const rupeeAmount = rawText.match(/₹\s?(\d+(\.\d{1,2})?)/i);

    const amountStr = labeledAmount?.[1] ?? rupeeAmount?.[1];

    if (!amountStr) {
      return res.status(400).json({ message: "amount not found" });
    }

    let amount = parseFloat(amountStr);

    // Debit / Credit detection
    if (/-|\bdr\b|\bdebited\b|\bcredited\b/i.test(normalized)) {
      amount = -Math.abs(amount);
    } else {
      amount = Math.abs(amount);
    }

    /* =========================
       3️⃣ DATE (OPTIONAL)
       ========================= */

    let date: Date | null = null;

    const isoDate = rawText.match(/\d{4}-\d{2}-\d{2}/);
    const slashDate = rawText.match(/\d{2}\/\d{2}\/\d{4}/);
    const wordDate = rawText.match(/\d{1,2}\s[a-zA-Z]{3}\s\d{4}/);

    if (isoDate) {
      date = new Date(isoDate[0]);
    } else if (slashDate) {
      const [d, m, y] = slashDate[0].split("/");
      date = new Date(`${y}-${m}-${d}`);
    } else if (wordDate) {
      date = new Date(wordDate[0]);
    }

    /* =========================
       4️⃣ DESCRIPTION (SAFE)
       ========================= */

    let description = "unknown transaction";

    const descLine = rawText.match(/description[:\s]*(.+)/i);

    if (descLine) {
      // Sample 1
      description = descLine[1].trim();
    } else {
      // Sample 2 & 3
      description = rawText
        // remove dates
        .replace(/\d{4}-\d{2}-\d{2}/g, "")
        .replace(/\d{2}\/\d{2}\/\d{4}/g, "")
        .replace(/\d{1,2}\s[a-zA-Z]{3}\s\d{4}/g, "")

        // remove amount
        .replace(/₹\s?\d+(\.\d{1,2})?/gi, "")

        // remove debit/credit words
        .replace(/\bdr\b|\bdebited\b|\bcredited\b/gi, "")

        // remove balance noise
        .replace(/\bbal\b|\bbalance\b|\bavailable\b/gi, "")

        // remove txn prefix only
        .replace(/\btxn\d+\b/gi, "")

        // clean spacing
        .replace(/\s+/g, " ")
        .trim();
    }

    /* =========================
       5️⃣ CURRENCY
       ========================= */

    const currency = rawText.includes("₹") ? "INR" : "INR";

    /* =========================
       6️⃣ CONFIDENCE
       ========================= */

    let confidence = 0.4; // amount always exists
    if (date) confidence += 0.25;
    if (description && description !== "unknown transaction")
      confidence += 0.25;
    if (/\bdr\b|\bcr\b|\bdebited\b|\bcredited\b/i.test(normalized))
      confidence += 0.1;

    confidence = Math.min(confidence, 1);

    /* =========================
       7️⃣ SAVE
       ========================= */

    const transaction = await prisma.transaction.create({
      data: {
        userId,
        organizationId: orgId,
        date: date ?? new Date(),
        amount,
        currency,
        description,
        confidence,
        rawText,
      },
    });

    res.status(201).json({
      message: "transaction saved",
      transaction,
    });
  } catch (error) {
    console.error("error in transaction extract", error);
    res.status(500).json({
      message: "error in saving transaction",
    });
  }
});

route.get("/transactions", authMiddleware as any, async (req, res) => {
  try {
    const { orgId } = req as requestExtended;

    if (!orgId) {
      return res.status(401).json({ message: "unauthorized" });
    }

    const limit = Number(req.query.limit) || 10;
    const cursor = req.query.cursor as string | undefined;

    const transactions = await prisma.transaction.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor && {
        cursor: { id: cursor },
        skip: 1,
      }),
    });

    let nextCursor: string | null = null;

    if (transactions.length > limit) {
      const nextItem = transactions.pop();
      nextCursor = nextItem!.id;
    }

    res.status(200).json({
      transactions,
      nextCursor,
    });
  } catch (error) {
    console.log("error getting transactions", error);
    res.status(500).json({
      message: "error getting the transactions",
    });
  }
});

export default route;
