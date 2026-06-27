// scripts/bal.js — fresh read of USDT + PICKX balance for the deployer
const { ethers } = require("hardhat");

const ERC20_ABI = ["function balanceOf(address) view returns (uint256)"];

async function main() {
  const [me] = await ethers.getSigners();
  const USDT = process.env.NEW_USDT || "0xBeFDcbea567ba10f9bC39D74A73a1753b4D731F6";
  const PICKX = process.env.PICKX_ADDRESS || "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";

  const usdt = new ethers.Contract(USDT, ERC20_ABI, ethers.provider);
  const pickx = new ethers.Contract(PICKX, ERC20_ABI, ethers.provider);

  console.log("Wallet:", me.address);
  console.log("USDT  :", ethers.formatEther(await usdt.balanceOf(me.address)));
  console.log("PICKX :", ethers.formatEther(await pickx.balanceOf(me.address)));
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
