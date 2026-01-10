import express from "express";
import prisma from "./lib/prisma";
import cors from "cors";
import vessifyRoutes from "./routes/vessifyRoute";

import dotenv from "dotenv";
dotenv.config();

const app = express();

app.use(express.json());
app.use(cors());

app.get("/", (req, res) => {
  res.json({
    message: "running server",
  });
});

app.get("/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      database: "connected",
      server: "live",
    });
  } catch (error) {
    res.json({
      database: "not connected",
    });
  }
});

app.use("/api", vessifyRoutes);

app.listen(5000, () => {
  console.log("server is running");
});
