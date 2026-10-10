import express from "express";
import { randomInt } from "node:crypto";
import pool from "../db.js";
import { z } from "zod";

import authenticate from "../middleware/authenticate.js";
const router = express.Router();

router.post("/", authenticate, async (req, res) => {
  const accountNumber = String(
    randomInt(100000000000, 1000000000000)
  );

  try {
    const result = await pool.query(
      `INSERT INTO accounts (user_id, account_number)
       VALUES ($1, $2)
       RETURNING id, account_number, currency, balance, status, created_at`,
      [req.user.id, accountNumber]
    );

    return res.status(201).json({
      message: "Account created successfully",
      account: result.rows[0],
    });
  } catch (error) {
    console.error("Account creation failed:", error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  }
});

router.get("/", authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, account_number, currency, balance, status, created_at
       FROM accounts
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    return res.status(200).json({
      accounts: result.rows,
    });
  } catch (error) {
    console.error("Fetching accounts failed:", error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  }
});

router.get("/:id", authenticate, async (req, res) => {
  const idSchema = z.coerce.number().int().positive().safeParse(req.params.id);

  if (!idSchema.success || !Number.isSafeInteger(idSchema.data)) {
    return res.status(400).json({
      error: "Invalid account ID",
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, account_number, currency, balance, status, created_at
       FROM accounts
       WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Account not found",
      });
    }

    return res.status(200).json({
      account: result.rows[0],
    });
  } catch (error) {
    console.error("Fetching account failed:", error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  }
});

export default router;