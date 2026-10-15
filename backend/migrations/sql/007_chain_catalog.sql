-- Up Migration
--
-- P1.T8.S1: the reviewed chain and asset catalog (GD-10, confirmed by the
-- operator 2026-10-15; docs/ASSET_CATALOG.md has each row's issuer source).
-- GENERATED from packages/config/src/catalog.ts by `pnpm --filter
-- @gateway/migrations run gen:catalog`; src/check/catalog.spec.ts requires
-- this file to equal the rendering, so edit the catalog, never this file.
-- Data only: no DDL. chain_policy: dust floors ~ $0.01 (operator ruling
-- 2026-10-15), 02-lld §6.4 min-sweep and 10 % fee gate, the §4.1 $50k tier
-- on chain-wide rows only (GD-81 vii); every token has its own row (GD-81 i).
INSERT INTO chains (id, chain_family, numeric_chain_id, display_name, is_testnet, testnet_of, explorer_tx_url) VALUES
  ('ethereum', 'evm', 1, 'Ethereum', false, NULL, 'https://etherscan.io/tx/{txid}'),
  ('bsc', 'evm', 56, 'BNB Smart Chain', false, NULL, 'https://bscscan.com/tx/{txid}'),
  ('polygon', 'evm', 137, 'Polygon PoS', false, NULL, 'https://polygonscan.com/tx/{txid}'),
  ('arbitrum', 'evm', 42161, 'Arbitrum One', false, NULL, 'https://arbiscan.io/tx/{txid}'),
  ('optimism', 'evm', 10, 'OP Mainnet', false, NULL, 'https://optimistic.etherscan.io/tx/{txid}'),
  ('base', 'evm', 8453, 'Base', false, NULL, 'https://basescan.org/tx/{txid}'),
  ('tron', 'tron', 728126428, 'TRON', false, NULL, 'https://tronscan.org/#/transaction/{txid}'),
  ('ethereum-sepolia', 'evm', 11155111, 'Ethereum Sepolia', true, 'ethereum', 'https://sepolia.etherscan.io/tx/{txid}'),
  ('bsc-testnet', 'evm', 97, 'BNB Smart Chain Testnet', true, 'bsc', 'https://testnet.bscscan.com/tx/{txid}'),
  ('polygon-amoy', 'evm', 80002, 'Polygon Amoy', true, 'polygon', 'https://amoy.polygonscan.com/tx/{txid}'),
  ('arbitrum-sepolia', 'evm', 421614, 'Arbitrum Sepolia', true, 'arbitrum', 'https://sepolia.arbiscan.io/tx/{txid}'),
  ('optimism-sepolia', 'evm', 11155420, 'OP Sepolia', true, 'optimism', 'https://sepolia-optimism.etherscan.io/tx/{txid}'),
  ('base-sepolia', 'evm', 84532, 'Base Sepolia', true, 'base', 'https://sepolia.basescan.org/tx/{txid}'),
  ('tron-nile', 'tron', 3448148188, 'TRON Nile', true, 'tron', 'https://nile.tronscan.org/#/transaction/{txid}');

INSERT INTO assets (id, chain_id, symbol, kind, contract_address, decimals, is_stablecoin) VALUES
  ('asset_eth_ethereum', 'ethereum', 'ETH', 'native', NULL, 18, false),
  ('asset_bnb_bsc', 'bsc', 'BNB', 'native', NULL, 18, false),
  ('asset_pol_polygon', 'polygon', 'POL', 'native', NULL, 18, false),
  ('asset_eth_arbitrum', 'arbitrum', 'ETH', 'native', NULL, 18, false),
  ('asset_eth_optimism', 'optimism', 'ETH', 'native', NULL, 18, false),
  ('asset_eth_base', 'base', 'ETH', 'native', NULL, 18, false),
  ('asset_trx_tron', 'tron', 'TRX', 'native', NULL, 6, false),
  ('asset_eth_ethereum_sepolia', 'ethereum-sepolia', 'ETH', 'native', NULL, 18, false),
  ('asset_bnb_bsc_testnet', 'bsc-testnet', 'BNB', 'native', NULL, 18, false),
  ('asset_pol_polygon_amoy', 'polygon-amoy', 'POL', 'native', NULL, 18, false),
  ('asset_eth_arbitrum_sepolia', 'arbitrum-sepolia', 'ETH', 'native', NULL, 18, false),
  ('asset_eth_optimism_sepolia', 'optimism-sepolia', 'ETH', 'native', NULL, 18, false),
  ('asset_eth_base_sepolia', 'base-sepolia', 'ETH', 'native', NULL, 18, false),
  ('asset_trx_tron_nile', 'tron-nile', 'TRX', 'native', NULL, 6, false),
  ('asset_usdt_ethereum', 'ethereum', 'USDT', 'erc20', '0xdac17f958d2ee523a2206206994597c13d831ec7', 6, true),
  ('asset_usdc_ethereum', 'ethereum', 'USDC', 'erc20', '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', 6, true),
  ('asset_usdt_bsc', 'bsc', 'USDT', 'erc20', '0x55d398326f99059ff775485246999027b3197955', 18, true),
  ('asset_usdc_bsc', 'bsc', 'USDC', 'erc20', '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', 18, true),
  ('asset_usdt_polygon', 'polygon', 'USDT', 'erc20', '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', 6, true),
  ('asset_usdc_polygon', 'polygon', 'USDC', 'erc20', '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359', 6, true),
  ('asset_usdt_arbitrum', 'arbitrum', 'USDT', 'erc20', '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', 6, true),
  ('asset_usdc_arbitrum', 'arbitrum', 'USDC', 'erc20', '0xaf88d065e77c8cc2239327c5edb3a432268e5831', 6, true),
  ('asset_usdt_optimism', 'optimism', 'USDT', 'erc20', '0x01bff41798a0bcf287b996046ca68b395dbc1071', 6, true),
  ('asset_usdc_optimism', 'optimism', 'USDC', 'erc20', '0x0b2c639c533813f4aa9d7837caf62653d097ff85', 6, true),
  ('asset_usdc_base', 'base', 'USDC', 'erc20', '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', 6, true),
  ('asset_usdt_tron', 'tron', 'USDT', 'trc20', 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', 6, true),
  ('asset_usdc_ethereum_sepolia', 'ethereum-sepolia', 'USDC', 'erc20', '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238', 6, true),
  ('asset_usdc_polygon_amoy', 'polygon-amoy', 'USDC', 'erc20', '0x41e94eb019c0762f9bfcf9fb1e58725bfb0e7582', 6, true),
  ('asset_usdc_arbitrum_sepolia', 'arbitrum-sepolia', 'USDC', 'erc20', '0x75faf114eafb1bdbe2f0316df893fd58ce46aa4d', 6, true),
  ('asset_usdc_optimism_sepolia', 'optimism-sepolia', 'USDC', 'erc20', '0x5fd84259d66cd46123540766be93dfe6d43130d7', 6, true),
  ('asset_usdc_base_sepolia', 'base-sepolia', 'USDC', 'erc20', '0x036cbd53842c5426634e7929541ec2318f3dcf7e', 6, true),
  ('asset_usdt_tron_nile', 'tron-nile', 'USDT', 'trc20', 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf', 6, true);

INSERT INTO chain_policy (chain_id, asset_id, dust_floor_base_units, min_sweep_usd_minor, fee_cap_ratio_bps, high_value_tier_usd_minor) VALUES
  ('ethereum', NULL, 1000000000000, 2500, 1000, 5000000),
  ('bsc', NULL, 10000000000000, 100, 1000, 5000000),
  ('polygon', NULL, 100000000000000000, 100, 1000, 5000000),
  ('arbitrum', NULL, 1000000000000, 100, 1000, 5000000),
  ('optimism', NULL, 1000000000000, 100, 1000, 5000000),
  ('base', NULL, 1000000000000, 100, 1000, 5000000),
  ('tron', NULL, 10000, 200, 1000, 5000000),
  ('ethereum-sepolia', NULL, 1000000000000, 2500, 1000, 5000000),
  ('bsc-testnet', NULL, 10000000000000, 100, 1000, 5000000),
  ('polygon-amoy', NULL, 100000000000000000, 100, 1000, 5000000),
  ('arbitrum-sepolia', NULL, 1000000000000, 100, 1000, 5000000),
  ('optimism-sepolia', NULL, 1000000000000, 100, 1000, 5000000),
  ('base-sepolia', NULL, 1000000000000, 100, 1000, 5000000),
  ('tron-nile', NULL, 10000, 200, 1000, 5000000),
  ('ethereum', 'asset_usdt_ethereum', 10000, 2500, 1000, NULL),
  ('ethereum', 'asset_usdc_ethereum', 10000, 2500, 1000, NULL),
  ('bsc', 'asset_usdt_bsc', 10000000000000000, 100, 1000, NULL),
  ('bsc', 'asset_usdc_bsc', 10000000000000000, 100, 1000, NULL),
  ('polygon', 'asset_usdt_polygon', 10000, 100, 1000, NULL),
  ('polygon', 'asset_usdc_polygon', 10000, 100, 1000, NULL),
  ('arbitrum', 'asset_usdt_arbitrum', 10000, 100, 1000, NULL),
  ('arbitrum', 'asset_usdc_arbitrum', 10000, 100, 1000, NULL),
  ('optimism', 'asset_usdt_optimism', 10000, 100, 1000, NULL),
  ('optimism', 'asset_usdc_optimism', 10000, 100, 1000, NULL),
  ('base', 'asset_usdc_base', 10000, 100, 1000, NULL),
  ('tron', 'asset_usdt_tron', 10000, 200, 1000, NULL),
  ('ethereum-sepolia', 'asset_usdc_ethereum_sepolia', 10000, 2500, 1000, NULL),
  ('polygon-amoy', 'asset_usdc_polygon_amoy', 10000, 100, 1000, NULL),
  ('arbitrum-sepolia', 'asset_usdc_arbitrum_sepolia', 10000, 100, 1000, NULL),
  ('optimism-sepolia', 'asset_usdc_optimism_sepolia', 10000, 100, 1000, NULL),
  ('base-sepolia', 'asset_usdc_base_sepolia', 10000, 100, 1000, NULL),
  ('tron-nile', 'asset_usdt_tron_nile', 10000, 200, 1000, NULL);

-- Down Migration
-- Whatever client runs this section, it refuses unless the database carries
-- the owner-set disposable marker (src/runner.ts DISPOSABLE_DATABASE_MARKER):
-- reverting is for local and CI databases only (04-lld §7.4).
DO $guard$
BEGIN
  -- Catalogs qualified: an unqualified name resolves pg_temp first, so a temp
  -- table called pg_database could otherwise fake the marker.
  IF coalesce(pg_catalog.shobj_description(
       (SELECT d.oid FROM pg_catalog.pg_database d WHERE d.datname = pg_catalog.current_database()),
       'pg_database'), '')
     <> 'gateway-disposable' THEN
    RAISE EXCEPTION 'refusing to revert: database % is not marked disposable', pg_catalog.current_database();
  END IF;
END
$guard$;
DELETE FROM chain_policy WHERE chain_id IN ('ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'base', 'tron', 'ethereum-sepolia', 'bsc-testnet', 'polygon-amoy', 'arbitrum-sepolia', 'optimism-sepolia', 'base-sepolia', 'tron-nile');
DELETE FROM assets WHERE id IN ('asset_eth_ethereum', 'asset_bnb_bsc', 'asset_pol_polygon', 'asset_eth_arbitrum', 'asset_eth_optimism', 'asset_eth_base', 'asset_trx_tron', 'asset_eth_ethereum_sepolia', 'asset_bnb_bsc_testnet', 'asset_pol_polygon_amoy', 'asset_eth_arbitrum_sepolia', 'asset_eth_optimism_sepolia', 'asset_eth_base_sepolia', 'asset_trx_tron_nile', 'asset_usdt_ethereum', 'asset_usdc_ethereum', 'asset_usdt_bsc', 'asset_usdc_bsc', 'asset_usdt_polygon', 'asset_usdc_polygon', 'asset_usdt_arbitrum', 'asset_usdc_arbitrum', 'asset_usdt_optimism', 'asset_usdc_optimism', 'asset_usdc_base', 'asset_usdt_tron', 'asset_usdc_ethereum_sepolia', 'asset_usdc_polygon_amoy', 'asset_usdc_arbitrum_sepolia', 'asset_usdc_optimism_sepolia', 'asset_usdc_base_sepolia', 'asset_usdt_tron_nile');
DELETE FROM chains WHERE id IN ('ethereum-sepolia', 'bsc-testnet', 'polygon-amoy', 'arbitrum-sepolia', 'optimism-sepolia', 'base-sepolia', 'tron-nile');
DELETE FROM chains WHERE id IN ('ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'base', 'tron');
