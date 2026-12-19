const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

const defaultBlockList = Array.isArray(config.resolver.blockList)
  ? config.resolver.blockList
  : config.resolver.blockList
    ? [config.resolver.blockList]
    : [];

// Exclude backend-only Amplify/CDK packages from Metro's file map.
// Inside OneDrive on Windows, these directories can carry ReparsePoint flags
// that cause Metro's file crawler to throw EINVAL on readlink and crash.
config.resolver.blockList = [
  ...defaultBlockList,
  /node_modules[\\/]aws-cdk-lib[\\/].*/,
  /node_modules[\\/]@aws-cdk[\\/].*/,
  /node_modules[\\/]@aws-amplify[\\/]backend(?:-cli)?[\\/].*/,
  /node_modules[\\/]@aws-amplify[\\/]form-generator[\\/].*/,
  /node_modules[\\/]@aws-sdk[\\/].*/,
  /\.amplify[\\/].*/,
];

module.exports = config;
