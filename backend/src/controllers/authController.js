import { getUserByPrivyDid } from "../services/userServices.js";

export async function me(req, res) {
  try {
    const user = await getUserByPrivyDid(req.privyUser.user_id);

    if (!user) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    return res.status(200).json({
      id: user.id,
      privy_id: user.privy_id,
      usercode: user.usercode,
      label: user.label,
      system_account: user.system_account,
      smart_account: user.smart_account,
      isBlocked: user.isBlocked,
      createdAt: user.createdAt,
    });
  } catch (err) {
    console.error("[authController.me]", err.message);
    return res.status(500).json({
      error: "Failed to fetch user",
    });
  }
}

export async function logout(req, res) {
  try {
    console.log(`[auth] User logged out: ${req.privyUser.user_id}`);
    return res.status(200).json({ success: true, message: "Logged out" });
  } catch (err) {
    console.error("[authController.logout]", err.message);
    return res.status(500).json({ error: "Logout failed" });
  }
}
