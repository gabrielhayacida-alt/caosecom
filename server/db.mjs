import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

const envPath = path.resolve(process.cwd(), ".env");

if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL nao configurada. Copie .env.example para .env e coloque a URL do Postgres.");
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes("localhost")
    ? false
    : { rejectUnauthorized: false },
});

pool.on("error", (error) => {
  console.warn(`PostgreSQL indisponivel: ${error.message}`);
});

export async function query(text, params = []) {
  const result = await pool.query(text, params);
  return result;
}
