import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

/**
 * ArcPerpX full deployment script.
 *
 * Deployment order:
 *   1. MockUSDC          — testnet USDC faucet token
 *   2. VaultManager      — USDC collateral vault
 *   3. PerpEngine        — perpetual trading engine
 *   4. StrategyRegistry  — on-chain strategy storage
 *   5. PointsSystem      — points, badges, leaderboard
 *
 * Post-deployment wiring:
 *   - vaultManager.setPerpEngine(perpEngine.address)
 *   - pointsSystem.setVolumeReporter(perpEngine.address, true)
 *
 * Saves all addresses to ../frontend/.env.local
 */
async function main() {
  const [deployer] = await ethers.getSigners();

  console.log("=================================================");
  console.log("ArcPerpX Deployment");
  console.log("=================================================");
  console.log(`Deployer : ${deployer.address}`);
  console.log(
    `Balance  : ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH`
  );
  console.log("=================================================\n");

  // -------------------------------------------------------------------------
  // 1. MockUSDC
  // -------------------------------------------------------------------------
  console.log("1. Deploying MockUSDC...");
  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const mockUSDC = await MockUSDC.deploy();
  await mockUSDC.waitForDeployment();
  const usdcAddress = await mockUSDC.getAddress();
  console.log(`   MockUSDC deployed at: ${usdcAddress}`);

  // -------------------------------------------------------------------------
  // 2. VaultManager
  // -------------------------------------------------------------------------
  console.log("2. Deploying VaultManager...");
  const VaultManager = await ethers.getContractFactory("VaultManager");
  const vaultManager = await VaultManager.deploy(usdcAddress);
  await vaultManager.waitForDeployment();
  const vaultManagerAddress = await vaultManager.getAddress();
  console.log(`   VaultManager deployed at: ${vaultManagerAddress}`);

  // -------------------------------------------------------------------------
  // 3. PerpEngine
  // -------------------------------------------------------------------------
  console.log("3. Deploying PerpEngine...");
  const PerpEngine = await ethers.getContractFactory("PerpEngine");
  const perpEngine = await PerpEngine.deploy(vaultManagerAddress);
  await perpEngine.waitForDeployment();
  const perpEngineAddress = await perpEngine.getAddress();
  console.log(`   PerpEngine deployed at: ${perpEngineAddress}`);

  // -------------------------------------------------------------------------
  // 4. StrategyRegistry
  // -------------------------------------------------------------------------
  console.log("4. Deploying StrategyRegistry...");
  const StrategyRegistry = await ethers.getContractFactory("StrategyRegistry");
  const strategyRegistry = await StrategyRegistry.deploy();
  await strategyRegistry.waitForDeployment();
  const strategyRegistryAddress = await strategyRegistry.getAddress();
  console.log(`   StrategyRegistry deployed at: ${strategyRegistryAddress}`);

  // -------------------------------------------------------------------------
  // 5. PointsSystem
  // -------------------------------------------------------------------------
  console.log("5. Deploying PointsSystem...");
  const PointsSystem = await ethers.getContractFactory("PointsSystem");
  const pointsSystem = await PointsSystem.deploy();
  await pointsSystem.waitForDeployment();
  const pointsSystemAddress = await pointsSystem.getAddress();
  console.log(`   PointsSystem deployed at: ${pointsSystemAddress}`);

  // -------------------------------------------------------------------------
  // Post-deployment wiring
  // -------------------------------------------------------------------------
  console.log("\nWiring contracts...");

  // Wire VaultManager → PerpEngine
  console.log("   Setting PerpEngine on VaultManager...");
  const setEngineTx = await vaultManager.setPerpEngine(perpEngineAddress);
  await setEngineTx.wait();
  console.log("   Done.");

  // Wire PointsSystem → PerpEngine as volume reporter
  console.log("   Whitelisting PerpEngine as volume reporter in PointsSystem...");
  const setReporterTx = await pointsSystem.setVolumeReporter(perpEngineAddress, true);
  await setReporterTx.wait();
  console.log("   Done.");

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------
  console.log("\n=================================================");
  console.log("Deployment complete. Contract addresses:");
  console.log("=================================================");
  console.log(`MOCK_USDC_ADDRESS          = ${usdcAddress}`);
  console.log(`VAULT_MANAGER_ADDRESS      = ${vaultManagerAddress}`);
  console.log(`PERP_ENGINE_ADDRESS        = ${perpEngineAddress}`);
  console.log(`STRATEGY_REGISTRY_ADDRESS  = ${strategyRegistryAddress}`);
  console.log(`POINTS_SYSTEM_ADDRESS      = ${pointsSystemAddress}`);
  console.log("=================================================\n");

  // -------------------------------------------------------------------------
  // Save to ../frontend/.env.local
  // -------------------------------------------------------------------------
  const envPath = path.resolve(__dirname, "../../frontend/.env.local");
  const envDir = path.dirname(envPath);

  const envContent = [
    `# Auto-generated by deploy.ts — ${new Date().toISOString()}`,
    `NEXT_PUBLIC_MOCK_USDC_ADDRESS=${usdcAddress}`,
    `NEXT_PUBLIC_VAULT_MANAGER_ADDRESS=${vaultManagerAddress}`,
    `NEXT_PUBLIC_PERP_ENGINE_ADDRESS=${perpEngineAddress}`,
    `NEXT_PUBLIC_STRATEGY_REGISTRY_ADDRESS=${strategyRegistryAddress}`,
    `NEXT_PUBLIC_POINTS_SYSTEM_ADDRESS=${pointsSystemAddress}`,
    "",
  ].join("\n");

  try {
    if (!fs.existsSync(envDir)) {
      fs.mkdirSync(envDir, { recursive: true });
      console.log(`Created directory: ${envDir}`);
    }

    // Merge with existing .env.local to avoid overwriting unrelated vars
    let existing = "";
    if (fs.existsSync(envPath)) {
      existing = fs.readFileSync(envPath, "utf-8");
    }

    // Remove old auto-generated block if present
    const AUTO_START = "# Auto-generated by deploy.ts";
    const lines = existing.split("\n").filter((l) => !l.startsWith(AUTO_START));

    // Keys we're writing
    const newKeys = [
      "NEXT_PUBLIC_MOCK_USDC_ADDRESS",
      "NEXT_PUBLIC_VAULT_MANAGER_ADDRESS",
      "NEXT_PUBLIC_PERP_ENGINE_ADDRESS",
      "NEXT_PUBLIC_STRATEGY_REGISTRY_ADDRESS",
      "NEXT_PUBLIC_POINTS_SYSTEM_ADDRESS",
    ];

    // Remove stale entries for our keys
    const filtered = lines.filter(
      (l) => !newKeys.some((k) => l.startsWith(k + "="))
    );

    const merged = filtered.join("\n").trimEnd() + "\n\n" + envContent;
    fs.writeFileSync(envPath, merged, "utf-8");
    console.log(`Contract addresses saved to: ${envPath}`);
  } catch (err) {
    console.warn(`Warning: Could not write to ${envPath}:`, err);
    console.log("Addresses printed above — add them manually to your .env.local.");
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Deployment failed:", err);
    process.exit(1);
  });
