// scripts/createPlayers.js — create ONE player token (+ seed its liquidity pool)
const { ethers } = require("hardhat");

const FACTORY = "0x5AE05311B879b47A48403A73a3FF551b4860D47D";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Using wallet:", deployer.address);

  const factory = await ethers.getContractAt("Factory", FACTORY);

  // tokenSeed = 1,900,000 tokens, pickxSeed = 500 PICKX => basePrice = 500/1,900,000
  const basePrice = (ethers.parseEther("500") * BigInt(1e18)) / ethers.parseEther("1900000");
  console.log("BasePrice:", basePrice.toString());

  console.log("Creating Player...");
  const tx = await factory.createPlayers(
    ["Virat Kohli"],            // names
    [1],                        // playerIds
    ["VK18"],                   // symbols
    [basePrice],                // basePrices
    [2],                        // maxMultipliers
    [ethers.parseEther("10")],  // referenceShares
    [0],                        // ipoStarts
    [0],                        // ipoEnds
    [0],                        // ipoCaps
    [2],                        // roles (2 = forward)
  );
  const receipt = await tx.wait(2);

  // Pull the new player token address from the PlayerCreated event.
  let token;
  for (const log of receipt.logs) {
    try {
      const p = factory.interface.parseLog(log);
      if (p && p.name === "PlayerCreated") { token = p.args.token; break; }
    } catch {}
  }
  console.log("Player Created ✅");
  console.log("Virat Token Address:", token);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
