import mysql from "mysql2/promise";
import "dotenv/config";

const base = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: "+00:00",
};                               

// Auth DB — holds tbl_users (Privy users + system wallets).
export const db = mysql.createPool({              
  ...base,              
  database: process.env.DB_NAME || "fanpick_user",       
});    

// Main game DB — tbl_players, tbl_player_trades, tbl_leaderboards,
// tbl_pack_purchases, tbl_wallet_transactions, tbl_match_*, etc.
export const mainDb = mysql.createPool({       
  ...base,
  database: process.env.DB_MAIN_NAME || "fanpick_football",
});  

// Show what we actually resolved. If this prints host=localhost but your .env says
// something else, then .env wasn't loaded (you're running node from the wrong folder).
console.log(
  `[db] host=${base.host} port=${base.port} user=${base.user} ` +
    `userDB=${process.env.DB_NAME || "fanpick_user"} mainDB=${process.env.DB_MAIN_NAME || "fanpick_football"}`,
); 

async function ping(pool, label) {
  try {
    const conn = await pool.getConnection();
    const [[row]] = await conn.query("SELECT DATABASE() AS db");
    console.log(`✅ MySQL connected (${label}): ${row.db}`);
    conn.release();
  } catch (err) {
    console.error(`❌ MySQL connection failed (${label}):`, err.message);
    process.exit(1);
  }
}

export async function testConnection() {
  await ping(db, "user");
  await ping(mainDb, "football");
}
