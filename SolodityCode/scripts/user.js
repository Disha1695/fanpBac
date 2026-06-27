// scripts/user.js — list registered users from UserManagement.
// Usage: npx hardhat run scripts/user.js --network bscTestnet

const { ethers } = require("hardhat");

// UserManagement proxy (NOT the factory).
const USER_MANAGEMENT = "0x52935DF7174c88f4FB6c688399f6647C1e98efC6";

async function main() {
  const [caller] = await ethers.getSigners();
  console.log("Using:", caller.address);

  const um = await ethers.getContractAt("UserManagement", USER_MANAGEMENT);

  const total = await um.totalUsers();
  console.log("totalUsers:", total.toString());

  // getUsers(offset, limit) — offset 0 starts at userId 1.
  const users = await um.getUsers(0, 30);
  console.log(`Fetched ${users.length} user(s):\n`);

  for (const u of users) {
    console.log({
      userId: u.userId.toString(),
      account: u.account,
      referrer: u.referrer,
      startTime: u.startTime.toString(),
      directTeam: u.directTeam.toString(),
      referralReward: ethers.formatEther(u.referralReward),
      totalReward: ethers.formatEther(u.totalReward),
      claimableReward: ethers.formatEther(u.claimableReward),
      fanPoints: u.fanPoints.toString(),
    });
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
