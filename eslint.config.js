const expoConfig = require("eslint-config-expo/flat");
const globals = require("globals");

module.exports = [
  ...expoConfig,
  {
    files: ["App.tsx"],
    rules: {
      // State resets tied to changing content belong in effects in this app.
      "react-hooks/set-state-in-effect": "off",
      // Expo VideoPlayer is a mutable native control object by design.
      "react-hooks/immutability": "off"
    }
  },
  {
    files: ["backend/**/*.js"],
    languageOptions: { globals: globals.node },
    rules: { "expo/no-dynamic-env-var": "off" }
  },
  {
    ignores: ["graphify-out/**", "dist/**", "node_modules/**"]
  }
];
