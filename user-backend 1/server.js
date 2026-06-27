import app from "./api.js";
import { keys } from "./constants/keys.js";
import dotenv from "dotenv";

dotenv.config();

const API_PORT = keys.API_PORT;

app.listen(API_PORT, () => {
  console.log(`🚀${new Date().toLocaleString()} Server running on port ${API_PORT}`);
});