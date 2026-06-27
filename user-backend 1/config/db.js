import mysql from "mysql2";
import "dotenv/config";

// DigitalOcean managed MySQL requires SSL. Credentials come from env with a
// fallback to the previously hard-coded values so existing setups keep working.
const host = process.env.DB_HOST || "botx-global-db-mysql-do-user-18510054-0.m.db.ondigitalocean.com";
const port = Number(process.env.DB_PORT) || 25060;
const password = process.env.DB_PASSWORD;
const user = process.env.DB_USER || "doadmin";

const FOOTBALL_DB = process.env.DB_FOOTBALL || "fanpick_football";
const USER_DB = process.env.DB_USER_DB || "fanpick_user";

const baseConfig = {
  host,
  port,
  password,
  user,
  multipleStatements: true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  ssl: { rejectUnauthorized: false },
};

const fanpick_football_connection = mysql.createPool({ ...baseConfig, database: FOOTBALL_DB });
const fanpick_user_connection = mysql.createPool({ ...baseConfig, database: USER_DB });

fanpick_football_connection.getConnection((err, connection) => {
  if (err) {
    console.error(`❌ ${new Date().toLocaleString()} ${FOOTBALL_DB} connection failed:`, err.message);
  } else {
    console.log(`✅ ${new Date().toLocaleString()} Connected to ${FOOTBALL_DB}`);
    connection.release();
  }
});

fanpick_user_connection.getConnection((err, connection) => {
  if (err) {
    console.error(`❌ ${new Date().toLocaleString()} ${USER_DB} connection failed:`, err.message);
  } else {
    console.log(`✅ ${new Date().toLocaleString()} Connected to ${USER_DB}`);
    connection.release();
  }
});

const query = (connection, sql, params) => {
  return new Promise((resolve, reject) => {
    connection.query(sql, params, (error, results) => {
      if (error) {
        console.error(`❌ ${new Date().toLocaleString()} Query error:`, error.message);
        reject(error);
      } else {
        resolve(results);
      }
    });
  });
};

export const getQueryData_football = (sql, params) => query(fanpick_football_connection, sql, params);
export const getQueryData_user = (sql, params) => query(fanpick_user_connection, sql, params);

export default {
  getQueryData_football,
  getQueryData_user,
};
