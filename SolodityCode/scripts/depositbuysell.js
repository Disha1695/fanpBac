// scripts/depositBuySell.js — All in One: Deposit → Buy → Sell
// Wallet: 0x95A79854b3fA19E9Aa455684cf8ba768a3e6BCD1
//
// Optional env:
//   DEPOSIT_AMOUNT  — USDT to deposit (default 10)
//   BUY_AMOUNT      — PICKX to spend on buy (default 5)

const { ethers } = require("hardhat");

const USDT        = "0xBeFDcbea567ba10f9bC39D74A73a1753b4D731F6";
const PICKX       = "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";
const VIRAT_TOKEN = "0x45cc1aFfFc367756c8f35c61399498ce415e6283";
const FACTORY     = "0x5AE05311B879b47A48403A73a3FF551b4860D47D";
const TARGET      = "0x326c4E43e57446e18F36EFde318a3E22CD74F984";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt   = (val) => ethers.formatEther(val);

// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  // ── 1. Resolve Signer ─────────────────────────────────────────────────────
  const signers = await ethers.getSigners();
  const user    = signers.find(
    (s) => s.address.toLowerCase() === TARGET.toLowerCase()
  );
  if (!user) throw new Error(`Key for ${TARGET} not loaded in hardhat.config`);

  // ── 2. Contracts ──────────────────────────────────────────────────────────
  const usdt        = await ethers.getContractAt("IERC20",      USDT,        user);
  const pickX       = await ethers.getContractAt("PickX",       PICKX,       user);
  const viratToken  = await ethers.getContractAt("PlayerToken", VIRAT_TOKEN, user);
  const factory     = await ethers.getContractAt("Factory",     FACTORY,     user);
  const LP          = await factory.liquidityPool();

  const depositAmt  = ethers.parseEther(process.env.DEPOSIT_AMOUNT || "10");
  const buyAmt      = ethers.parseEther(process.env.BUY_AMOUNT     || "5");

  console.log("=========================================");
  console.log("  DEPOSIT → BUY → SELL (All in One)");
  console.log("=========================================");
  console.log("Wallet        :", user.address);
  console.log("LiquidityPool :", LP);
  console.log("Deposit Amount:", fmt(depositAmt), "USDT");
  console.log("Buy Amount    :", fmt(buyAmt), "PICKX");

  // ── 3. Initial Balances ───────────────────────────────────────────────────
  const usdtInit  = await usdt.balanceOf(user.address);
  const pickxInit = await pickX.balanceOf(user.address);
  const viratInit = await viratToken.balanceOf(user.address);

  console.log("\n===== Initial Balances =====");
  console.log("USDT  :", fmt(usdtInit));
  console.log("PICKX :", fmt(pickxInit));
  console.log("VK18  :", fmt(viratInit));

  // ═════════════════════════════════════════════════════════════════════════
  // STEP 1 — DEPOSIT USDT → MINT PICKX
  // ═════════════════════════════════════════════════════════════════════════
  console.log("\n========== STEP 1: DEPOSIT ==========");

  if (usdtInit < depositAmt) {
    throw new Error(
      `Not enough USDT!\n` +
      `  Have: ${fmt(usdtInit)} USDT\n` +
      `  Need: ${fmt(depositAmt)} USDT`
    );
  }

  console.log(`Approving ${fmt(depositAmt)} USDT...`);
  await (await usdt.connect(user).approve(PICKX, depositAmt)).wait(1);
  console.log("Approved ✅");

  console.log(`Depositing ${fmt(depositAmt)} USDT to mint PICKX...`);
  await (await pickX.connect(user).deposit(depositAmt)).wait(2);
  console.log("Deposited ✅");

  // Wait for balance update
  let pickxAfterDeposit = pickxInit;
  for (let i = 1; i <= 6; i++) {
    pickxAfterDeposit = await pickX.balanceOf(user.address);
    if (pickxAfterDeposit > pickxInit) break;
    console.log(`Waiting for PICKX... (${i}/6)`);
    await sleep(3000);
  }

  console.log("\n--- After Deposit ---");
  console.log("USDT  :", fmt(await usdt.balanceOf(user.address)));
  console.log("PICKX :", fmt(pickxAfterDeposit));

  // ═════════════════════════════════════════════════════════════════════════
  // STEP 2 — BUY VK18 WITH PICKX
  // ═════════════════════════════════════════════════════════════════════════
  console.log("\n========== STEP 2: BUY ==========");

  if (pickxAfterDeposit < buyAmt) {
    throw new Error(
      `Not enough PICKX to buy!\n` +
      `  Have: ${fmt(pickxAfterDeposit)} PICKX\n` +
      `  Need: ${fmt(buyAmt)} PICKX`
    );
  }

  console.log(`Approving ${fmt(buyAmt)} PICKX to LP...`);
  await (await pickX.connect(user).approve(LP, ethers.MaxUint256)).wait(1);
  console.log("Approved ✅");

  const viratBefore = await viratToken.balanceOf(user.address);

  console.log(`Buying VK18 with ${fmt(buyAmt)} PICKX...`);
  await (await viratToken.connect(user).buyTokens(buyAmt, 0n, 1)).wait(2);
  console.log("Bought ✅");

  // Wait for balance update
  let viratAfterBuy = viratBefore;
  for (let i = 1; i <= 6; i++) {
    viratAfterBuy = await viratToken.balanceOf(user.address);
    if (viratAfterBuy > viratBefore) break;
    console.log(`Waiting for VK18... (${i}/6)`);
    await sleep(3000);
  }

  const pickxAfterBuy = await pickX.balanceOf(user.address);
  console.log("\n--- After Buy ---");
  console.log("PICKX :", fmt(pickxAfterBuy));
  console.log("VK18  :", fmt(viratAfterBuy));
  console.log("VK18 received:", fmt(viratAfterBuy - viratBefore), "🎉");

  // ═════════════════════════════════════════════════════════════════════════
  // STEP 3 — SELL VK18 → GET PICKX BACK
  // ═════════════════════════════════════════════════════════════════════════
  console.log("\n========== STEP 3: SELL ==========");

  if (viratAfterBuy === 0n) {
    throw new Error("VK18 Balance 0 आहे — Buy failed असेल ❌");
  }

  console.log(`Approving ${fmt(viratAfterBuy)} VK18 to LP...`);
  await (await viratToken.connect(user).approve(LP, ethers.MaxUint256)).wait(1);
  console.log("Approved ✅");

  console.log(`Selling ${fmt(viratAfterBuy)} VK18...`);
  await (await viratToken.connect(user).sellTokens(viratAfterBuy, 0n)).wait(2);
  console.log("Sold ✅");

  // Wait for balance update
  let pickxAfterSell = pickxAfterBuy;
  for (let i = 1; i <= 6; i++) {
    pickxAfterSell = await pickX.balanceOf(user.address);
    if (pickxAfterSell > pickxAfterBuy) break;
    console.log(`Waiting for PICKX... (${i}/6)`);
    await sleep(3000);
  }

  const viratAfterSell = await viratToken.balanceOf(user.address);

  console.log("\n--- After Sell ---");
  console.log("PICKX :", fmt(pickxAfterSell));
  console.log("VK18  :", fmt(viratAfterSell));
  console.log("PICKX received:", fmt(pickxAfterSell - pickxAfterBuy), "🎉");

  // ═════════════════════════════════════════════════════════════════════════
  // FINAL SUMMARY
  // ═════════════════════════════════════════════════════════════════════════
  const usdtFinal  = await usdt.balanceOf(user.address);
  const pickxFinal = await pickX.balanceOf(user.address);

  console.log("\n========== FINAL SUMMARY ==========");
  console.log("USDT spent    :", fmt(usdtInit  - usdtFinal));
  console.log("PICKX balance :", fmt(pickxFinal));
  console.log("VK18 balance  :", fmt(viratAfterSell));
  console.log("=========================================");
  console.log("✅ Deposit → Buy → Sell Complete!");
  console.log("=========================================");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ Error:", error.message || error);
    process.exit(1);
  });