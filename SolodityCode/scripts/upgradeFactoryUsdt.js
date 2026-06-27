// scripts/upgradeFactoryUsdt.js
//
// Upgrades the Factory proxy (adds setUsdt) and repoints Factory.usdt to the real USDT,
// so it matches PickX.usdt. Run by the proxy owner.
//
// Optional env:
//   FACTORY_ADDRESS -> factory proxy (default read from PickX.factory())
//   PICKX_ADDRESS   -> PickX proxy (to derive factory + the correct USDT)
//   NEW_USDT        -> USDT to set (default: PickX.usdt())

const { ethers, upgrades } = require("hardhat");

async function main() {
  const pickxAddr = process.env.PICKX_ADDRESS || "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";
  const pickx = await ethers.getContractAt("PickX", pickxAddr);

  const factoryAddr = process.env.FACTORY_ADDRESS || (await pickx.factory());
  const newUsdt = process.env.NEW_USDT || (await pickx.usdt());

  const [owner] = await ethers.getSigners();
  console.log("Owner       :", owner.address);
  console.log("Factory     :", factoryAddr);
  console.log("Target USDT :", newUsdt);

  const before = await ethers.getContractAt("Factory", factoryAddr);
  console.log("Factory.usdt (before):", await before.usdt());

  console.log("\nUpgrading Factory implementation...");
  const Factory = await ethers.getContractFactory("Factory");
  const factory = await upgrades.upgradeProxy(factoryAddr, Factory);
  await factory.waitForDeployment();
  console.log("Upgraded. Proxy still at:", await factory.getAddress());

  console.log("\nSetting Factory.usdt ->", newUsdt);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let set = false;
  for (let i = 1; i <= 6; i++) {
    try {
      const tx = await factory.setUsdt(newUsdt);
      await tx.wait(2);
      set = true;
      break;
    } catch (e) {
      console.log(`  (setUsdt attempt ${i}/6 failed: ${e.shortMessage || e.message}; retry...)`);
      await sleep(5000);
    }
  }
  if (!set) throw new Error("setUsdt failed after retries.");

  console.log("Factory.usdt (after) :", await factory.usdt());
  console.log("\n✅ Factory now uses the real USDT (matches PickX).");
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
