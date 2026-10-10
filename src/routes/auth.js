import express from "express";
import argon2 from "argon2";
import { toLowerCase, z } from "zod";
import pool from "../db.js";

import jwt from "jsonwebtoken";
import { config } from "../config.js";

const router = express.Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

router.post("/register", async (req, res) => {
  try {
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: "Invalid request",
        details: result.error.issues,
      });
    }

    const email = result.data.email.trim().toLowerCase();
    const password = result.data.password;

    const passwordHash = await argon2.hash(password);

    const query = `
      INSERT INTO users (email, password_hash)
      VALUES ($1, $2)
      RETURNING id, email, created_at
    `;

    const { rows } = await pool.query(query, [
      email,
      passwordHash,
    ]);

    return res.status(201).json({
      user: rows[0],
    });
  } catch (error) {

    if(error.code === "23505"){
      return res.status(409).json({
        error: "Email is already registered",
      })
    }
    console.error("Registration error: ", error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  }
});

router.post("/login", async (req, res) => {

  try {
    
    const loginSchema = z.object({
        email: z.string().email(),
        password: z.string().min(1),
    });
  
    const result = loginSchema.safeParse(req.body);
  
    if(!result.success){
      return res.status(400).json({
        error: "Invalid request",
        detail: result.error.issues,
      })
    }
  
    const email = result.data.email.trim().toLocaleLowerCase();
    const password = result.data.password;

    const query = `SELECT id, email, password_hash, created_at
     FROM users
     WHERE email = $1`;

    const {rows} = await pool.query(query, [email]);

    const user = rows[0];

    if(!user){
      return res.status(401).json({
        error: "Invalid email or password",
      });
    }

    const passwordIsValid = await argon2.verify(
      user.password_hash, password
    );

    if(!passwordIsValid){
      return res.status(401).json({
        error: "Invalid email or password",
      });
    }

    const token = jwt.sign(
      { sub: String(user.id) },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );
    
    return res.status(200).json({
      message: "Login successful",
      accessToken: token,
      tokenType: "Bearer",
      expiresIn: config.jwtExpiresIn,
      user: {
        id: user.id,
        email: user.email,
        created_at: user.created_at,
      },
    });

  } catch (error) {
    console.error("Login error: ", error);
    
    return res.status(500).json({
      error: "Something went wrong",
    });
    
  }

});

export default router;