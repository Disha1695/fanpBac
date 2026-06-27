import { getQueryData_user } from "../config/db.js";
import { keys } from "../constants/keys.js";

// ---------------------------------------------------------------------------
// 17) getMyProfile — return the user's profile data
//     Identify by privyUserId (preferred) or numeric userId.
// ---------------------------------------------------------------------------
export const getMyProfile = async (req, res) => {
  try {
    const { privyUserId, userId } = req.query;
    if (!privyUserId && !userId) {
      return res.status(400).json({ success: false, message: "privyUserId or userId required" });
    }

    const field = privyUserId ? "privy_id" : "id";
    const value = privyUserId || userId;

    const rows = await getQueryData_user(
      `SELECT id, usercode, label, photo, name, bio, email, location, twitter,
              watchlist, privy_id, system_account, isBlocked, createdAt
       FROM tbl_users WHERE ${field} = ? LIMIT 1`,
      [value]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: "User not found" });

    const user = rows[0];
    if (typeof user.watchlist === "string") {
      try {
        user.watchlist = JSON.parse(user.watchlist);
      } catch {
        user.watchlist = [];
      }
    }
    user.watchlist = user.watchlist || [];

    return res.json({ success: true, data: user, fees: keys.FEES_AMOUNT });
  } catch (err) {
    console.error("getMyProfile error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 18) editProfile — update editable profile fields
// ---------------------------------------------------------------------------
export const editProfile = async (req, res) => {
  try {
    const { privyUserId, userId } = req.body;
    if (!privyUserId && !userId) {
      return res.status(400).json({ success: false, message: "privyUserId or userId required" });
    }

    const editable = ["photo", "name", "bio", "email", "location", "twitter", "label"];
    const sets = [];
    const params = [];
    for (const f of editable) {
      if (req.body[f] !== undefined) {
        sets.push(`${f} = ?`);
        params.push(req.body[f]);
      }
    }
    if (!sets.length) {
      return res.status(400).json({ success: false, message: "No editable fields provided" });
    }

    const field = privyUserId ? "privy_id" : "id";
    params.push(privyUserId || userId);

    const result = await getQueryData_user(
      `UPDATE tbl_users SET ${sets.join(", ")} WHERE ${field} = ?`,
      params
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const rows = await getQueryData_user(
      `SELECT id, usercode, label, photo, name, bio, email, location, twitter,
              watchlist, privy_id, system_account, createdAt
       FROM tbl_users WHERE ${field} = ? LIMIT 1`,
      [privyUserId || userId]
    );

    return res.json({ success: true, message: "Profile updated", data: rows[0] });
  } catch (err) {
    console.error("editProfile error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
