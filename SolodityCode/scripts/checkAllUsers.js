// scripts/checkAllUsers.js

const { ethers } = require("hardhat");

async function main() {
  const UM = "0x52935DF7174c88f4FB6c688399f6647C1e98efC6";
  const userManagement = await ethers.getContractAt("UserManagement", UM);

  // Total users किती आहेत
  const totalUsers = await userManagement.totalUsers();
  console.log("Total Users on Blockchain:", totalUsers.toString());

  if (totalUsers == 0n) {
    console.log("❌ कोणताही user blockchain वर register झाला नाही");
    return;
  }

  // प्रत्येक user ची माहिती बघ
  for (let i = 1; i <= totalUsers; i++) {
    const address = await userManagement.id(i);
    const user    = await userManagement.users(address);
    console.log(`\nUser ${i}:`);
    console.log("  Address  :", address);
    console.log("  UserId   :", user.userId.toString());
    console.log("  Referrer :", user.referrer);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });