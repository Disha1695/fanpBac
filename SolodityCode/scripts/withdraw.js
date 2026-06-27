// scripts/withdraw.js — withdraw PICKX -> USDT via factory.swap()
// (PickX.redeem is onlyFactory; users go through factory.swap.)
//
// Optional env:
//   TARGET -> account to withdraw from (default: first loaded signer holding PICKX)
//   AMOUNT -> PICKX to withdraw (default "10")

const { ethers } = require("hardhat");

const PICKX = "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const signers = await ethers.getSigners();
  const pickX = await ethers.getContractAt("PickX", PICKX);
  const FACTORY = await pickX.factory();
  const factory = await ethers.getContractAt("Factory", FACTORY);
  const usdtAddr = await pickX.usdt();
  const usdt = new ethers.Contract(usdtAddr, ["function balanceOf(address) view returns (uint256)"], ethers.provider);

  const amount = ethers.parseEther(process.env.AMOUNT || "10");

  // Pick the wallet: TARGET, else the first loaded account holding >= amount PICKX.
  let user;
  if (process.env.TARGET) {
    user = signers.find((s) => s.address.toLowerCase() === process.env.TARGET.toLowerCase());
    if (!user) throw new Error(`Key for ${process.env.TARGET} not loaded.`);
  } else {
    for (const s of signers) if ((await pickX.balanceOf(s.address)) >= amount) { user = s; break; }
    if (!user) user = signers[0];
  }

  console.log("Wallet :", user.address, "| Factory:", FACTORY);
  const pickxBefore = await pickX.balanceOf(user.address);
  const usdtBefore = await usdt.balanceOf(user.address);
  console.log("PickX before:", ethers.formatEther(pickxBefore), "| USDT before:", ethers.formatEther(usdtBefore));
  if (pickxBefore < amount) throw new Error(`Not enough PICKX (have ${ethers.formatEther(pickxBefore)}, need ${ethers.formatEther(amount)}).`);

  console.log("Approving PICKX to factory...");
  await (await pickX.connect(user).approve(FACTORY, amount)).wait(1);
  console.log("Withdrawing (factory.swap)...");
  await (await factory.connect(user).swap(amount)).wait(2);

  // Verify (retry through RPC lag).
  let usdtAfter = usdtBefore, pickxAfter = pickxBefore;
  for (let i = 1; i <= 6; i++) {
    usdtAfter = await usdt.balanceOf(user.address);
    pickxAfter = await pickX.balanceOf(user.address);
    if (usdtAfter > usdtBefore) break;
    await sleep(3000);
  }
  console.log("\n===== After =====");
  console.log("PickX :", ethers.formatEther(pickxAfter));
  console.log("USDT  :", ethers.formatEther(usdtAfter));
  console.log(usdtAfter > usdtBefore ? "✅ Withdrawn" : "⚠️ USDT not increased yet (check again shortly)");
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
