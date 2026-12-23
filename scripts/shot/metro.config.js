// Metro config of the screenshot build. It runs in build/shot, a copy of the app without node_modules.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const repo = path.resolve(__dirname, "../..");
const config = getDefaultConfig(__dirname);
config.watchFolders = [path.join(repo, "node_modules")];
config.resolver.nodeModulesPaths = [path.join(repo, "node_modules")];
config.resolver.assetExts.push("wasm"); // expo-sqlite's web build
config.maxWorkers = 2;

// Modules with no browser version.
const shims = {
    "expo-secure-store": path.join(__dirname, "scripts/shot/secure-store.js"),
    "expo-notifications": path.join(__dirname, "scripts/shot/notifications.js"),
};
config.resolver.resolveRequest = (context, name, platform) =>
    shims[name] ? { type: "sourceFile", filePath: shims[name] } : context.resolveRequest(context, name, platform);

module.exports = config;
