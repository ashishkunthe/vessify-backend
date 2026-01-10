import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

interface requestExtended extends Request {
  userId: string;
  orgId: string;
}

export function authMiddleware(
  req: requestExtended,
  res: Response,
  next: NextFunction
) {
  try {
    const token = req.headers.authorization;

    if (!token) {
      return res.status(401).json({
        message: "token not found! try to login again",
      });
    }

    const decode = jwt.verify(token, process.env.JWT_SECRET as string) as {
      userId: string;
      orgId: string;
    };

    if (!decode) {
      return res.status(401).json({
        message: "invalid credentials",
      });
    }

    req.userId = decode.userId;
    req.orgId = decode.orgId;
    next();
  } catch (error) {
    console.log("error in auth middleware comparision");
    res.status(401).json({
      message: "token expired",
    });
  }
}
