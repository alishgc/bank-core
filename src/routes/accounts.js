import express from "express";
import { randomInt } from "node:crypto";
import pool from "../db.js";
import { z } from "zod";

import authenticate from "../middleware/authenticate.js";
const router = express.Router();

router.post("/", authenticate, async (req, res) => {
  const accountNumber = String(randomInt(100000000000, 1000000000000));

  try {
    const result = await pool.query(
      `INSERT INTO accounts (user_id, account_number)
       VALUES ($1, $2)
       RETURNING id, account_number, currency, balance, status, created_at`,
      [req.user.id, accountNumber],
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
      [req.user.id],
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


router.post("/:id/deposit", authenticate, async (req, res) => {
  const idSchema = z.coerce
    .number()
    .int()
    .positive()
    .safeParse(req.params.id);

  if (!idSchema.success || !Number.isSafeInteger(idSchema.data)) {
    return res.status(400).json({
      error: "Invalid account ID",
    });
  }

  const amountSchema = z
    .string()
    .regex(
      /^(?:0|[1-9]\d{0,16})(?:\.\d{1,2})?$/,
      "Amount must be a positive decimal with at most two decimal places"
    )
    .refine((amount) => {
      const [whole, fraction = ""] = amount.split(".");
      const cents =
        BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));

      return cents > 0n;
    });

  const amountResult = amountSchema.safeParse(req.body?.amount);

  if (!amountResult.success) {
    return res.status(400).json({
      error: "Invalid amount. Provide a positive amount with up to two decimal places as a string.",
    });
  }

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    // Lock this account row while we process the deposit.
    const accountResult = await client.query(
      `SELECT id, status
       FROM accounts
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [idSchema.data, req.user.id]
    );

    if (accountResult.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        error: "Account not found",
      });
    }

    if (accountResult.rows[0].status !== "active") {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(409).json({
        error: "Account is not active",
      });
    }

    // PostgreSQL performs the addition using exact numeric arithmetic.
    const balanceResult = await client.query(
      `UPDATE accounts
       SET balance = balance + $1::numeric,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING id, account_number, currency, balance, status`,
      [amountResult.data, idSchema.data]
    );

    // Record the deposit in the same database transaction.
    const transactionResult = await client.query(
      `INSERT INTO account_transactions
         (account_id, type, amount, description)
       VALUES ($1, 'deposit', $2::numeric, $3)
       RETURNING id, account_id, type, amount, description, created_at`,
      [
        idSchema.data,
        amountResult.data,
        "Account deposit",
      ]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      message: "Deposit successful",
      account: balanceResult.rows[0],
      transaction: transactionResult.rows[0],
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Deposit rollback failed:", rollbackError);
      }
    }

    console.error("Deposit failed:", error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  } finally {
    client?.release();
  }
});

function parseDecimalToCents(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  const normalized = String(value).trim();
  const match = normalized.match(/^(?:0|[1-9]\d{0,16})(?:\.(\d{1,2}))?$/);

  if (!match) {
    return null;
  }

  const whole = match[0].split(".")[0];
  const fraction = (match[1] ?? "").padEnd(2, "0");

  return BigInt(whole) * 100n + BigInt(fraction);
}

router.post("/:id/withdraw", authenticate, async (req, res) => {
  const idSchema = z.coerce
    .number()
    .int()
    .positive()
    .safeParse(req.params.id);

  if (!idSchema.success || !Number.isSafeInteger(idSchema.data)) {
    return res.status(400).json({
      error: "Invalid account ID",
    });
  }

  const amountSchema = z
    .string()
    .regex(
      /^(?:0|[1-9]\d{0,16})(?:\.\d{1,2})?$/,
      "Amount must be a positive decimal with at most two decimal places"
    )
    .refine((amount) => {
      const [whole, fraction = ""] = amount.split(".");
      const cents =
        BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));

      return cents > 0n;
    });

  const amountResult = amountSchema.safeParse(req.body?.amount);

  if (!amountResult.success) {
    return res.status(400).json({
      error: "Invalid amount. Provide a positive amount with up to two decimal places as a string.",
    });
  }

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    const accountResult = await client.query(
      `SELECT id, status, balance
      FROM accounts
      WHERE id = $1 AND user_id = $2
      FOR UPDATE`,
      [idSchema.data, req.user.id]
    );

    if (accountResult.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        error: "Account not found",
      });
    }

    if (accountResult.rows[0].status !== "active") {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(409).json({
        error: "Account is not active",
      });
    }


    const currentBalance = parseDecimalToCents(accountResult.rows[0].balance);

    const requestedAmount = parseDecimalToCents(amountResult.data);

    if (currentBalance === null || requestedAmount > currentBalance) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(422).json({
        error: "Insufficient balance"
      });
    }

    const balanceResult = await client.query(
      `UPDATE accounts
       SET balance = balance - $1::numeric,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND balance >= $1::numeric
       RETURNING id, account_number, currency, balance, status`,
      [amountResult.data, idSchema.data]
    );

    if (balanceResult.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(422).json({
        error: "Insufficient balance",
      });
    }

    const transactionResult = await client.query(
      `INSERT INTO account_transactions
         (account_id, type, amount, description)
       VALUES ($1, 'withdrawal', $2::numeric, $3)
       RETURNING id, account_id, type, amount, description, created_at`,
      [idSchema.data, amountResult.data, "Account withdrawal"]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      message: "Withdrawal successful",
      account: balanceResult.rows[0],
      transaction: transactionResult.rows[0],
    });

  

  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Withdrawal rollback failed:", rollbackError);
      }
    }

    console.error("Withdrawal failed:", error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  } finally {
    client?.release();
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
      [req.params.id, req.user.id],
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
