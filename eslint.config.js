const expoConfig = require("eslint-config-expo/flat");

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
    ignores: ["graphify-out/**", "dist/**", "node_modules/**"]
  }
];
