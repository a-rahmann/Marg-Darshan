const fs = require('fs');
const path = require('path');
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

const rootOutputsPath = path.join(__dirname, 'amplify_outputs.json');
const placeholderOutputsPath = path.join(
  __dirname,
  'src',
  'services',
  'aws',
  'amplifyOutputsPlaceholder.json'
);

const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    moduleName.endsWith('amplify_outputs.json') &&
    !fs.existsSync(rootOutputsPath)
  ) {
    return {
      filePath: placeholderOutputsPath,
      type: 'sourceFile',
    };
  }
  if (upstreamResolveRequest) {
    return upstreamResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
