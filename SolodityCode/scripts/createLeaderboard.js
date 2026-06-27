// scripts/createLeaderboard.js
//
// Creates a leaderboard via factory.createLeaderboards() with a 10,000 FanPoints prize pool,
// then verifies that 10,000 FanPoints were minted to the new leaderboard address.
//
// Optional env:
//   PICKX_ADDRESS -> used to derive the factory (pickx.factory())
//   PRIZE         -> prize pool in FanPoints (default "10000")
//
// Usage:
//   npx hardhat run scripts/createLeaderboard.js --network bscTestnet

const { ethers } = require("hardhat");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const pickxAddr = process.env.PICKX_ADDRESS || "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";
  const pickx = await ethers.getContractAt("PickX", pickxAddr);
  const factoryAddr = await pickx.factory();
  const factory = await ethers.getContractAt("Factory", factoryAddr);
  const fanPointsAddr = await factory.fanPoints();
  const fanPoints = await ethers.getContractAt("FanPoints", fanPointsAddr);

  const [owner] = await ethers.getSigners();
  console.log("Owner     :", owner.address);
  console.log("Factory   :", factoryAddr);
  console.log("FanPoints :", fanPointsAddr);

  const prize = ethers.parseEther(process.env.PRIZE || "10000");

  // Leaderboard window: now .. now + 30 days (based on chain time).
  const block = await ethers.provider.getBlock("latest");
  const start = BigInt(block.timestamp);
  const end = start + 30n * 24n * 60n * 60n;

  const fpSupplyBefore = await fanPoints.totalSupply();
  console.log("\nFanPoints totalSupply before:", ethers.formatEther(fpSupplyBefore));
  console.log(`Creating leaderboard: prize=${ethers.formatEther(prize)} FP, start=${start}, end=${end} ...`);

  const tx = await factory.createLeaderboards([start], [end], [prize]);
  const receipt = await tx.wait(2);

  // Find the new leaderboard address from the LeaderboardCreated event.
  let lbAddr;
  for (const log of receipt.logs) {
    try {
      const parsed = factory.interface.parseLog(log);
      if (parsed && parsed.name === "LeaderboardCreated") {
        lbAddr = parsed.args.leaderboard;
        break;
      }
    } catch {}
  }
  if (!lbAddr) throw new Error("Could not find LeaderboardCreated event in tx logs.");
  console.log("New leaderboard:", lbAddr);

  // Verify FanPoints minted to the leaderboard (retry through RPC lag).
  let lbBal = 0n;
  for (let i = 1; i <= 6; i++) {
    lbBal = await fanPoints.balanceOf(lbAddr);
    if (lbBal >= prize) break;
    console.log(`  (balance not synced yet, retry ${i}/6...)`);
    await sleep(3000);
  }
  const fpSupplyAfter = await fanPoints.totalSupply();

  console.log("\n========== RESULT ==========");
  console.log("Leaderboard FanPoints balance:", ethers.formatEther(lbBal));
  console.log("FanPoints totalSupply after  :", ethers.formatEther(fpSupplyAfter));
  console.log("============================");

  if (lbBal !== prize) {
    throw new Error(`Expected ${ethers.formatEther(prize)} FanPoints minted to leaderboard, got ${ethers.formatEther(lbBal)}.`);
  }
  console.log(`\n✅ ${ethers.formatEther(prize)} FanPoints were minted to the leaderboard.`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
